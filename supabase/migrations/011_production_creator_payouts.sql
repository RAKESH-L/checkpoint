-- Forward-only Phase 3. Apply only after separate target-specific authorization.
begin;
alter table public.creator_beneficiaries drop constraint creator_beneficiaries_environment_check;
alter table public.creator_beneficiaries add constraint creator_beneficiaries_environment_check check(environment in ('sandbox','production'));
alter table public.creator_payouts drop constraint creator_payouts_environment_check;
alter table public.creator_payouts add constraint creator_payouts_environment_check check(environment in ('sandbox','production'));

-- Owner-managed binding. NULL is deliberately not permission to send money.
create table public.creator_payout_runtime (
 id integer primary key check(id=1), environment text check(environment in ('sandbox','production'))
);
insert into public.creator_payout_runtime(id) values(1);
alter table public.creator_payout_runtime enable row level security;
revoke all on public.creator_payout_runtime from public,anon,authenticated,service_role;
create function public.creator_payout_environment() returns text language sql stable security definer set search_path='' as $$
 select environment from public.creator_payout_runtime where id=1
$$;
revoke all on function public.creator_payout_environment() from public,anon,authenticated,service_role;
create or replace function public.begin_creator_beneficiary(p_creator uuid,p_last_four text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare b public.creator_beneficiaries; env text:=public.creator_payout_environment(); begin
 if env is null then raise exception 'Database payout environment is not configured'; end if;
 perform 1 from public.creator_payout_profiles where creator_id=p_creator and payout_method='pg_payouts' for update;
 if not found or not exists(select 1 from public.creator_profiles where user_id=p_creator and status='approved') or not exists(select 1 from public.creator_payout_terms where creator_id=p_creator and payout_method='pg_payouts' and terms_version='2026-09-28-v1') then raise exception 'Onboarding unavailable'; end if;
 if exists(select 1 from public.creator_payouts where creator_id=p_creator and status in ('reserved','submitting','processing','unknown','reconciliation_required')) then raise exception 'Reconcile active payout first'; end if;
 if exists(select 1 from public.creator_beneficiaries where creator_id=p_creator and provider_status in ('NOT_SUBMITTED','UNKNOWN','INITIATED')) then raise exception 'Reconcile existing beneficiary first'; end if;
 insert into public.creator_beneficiaries(creator_id,environment,provider_id,masked_destination) values(p_creator,env,'cpb_'||replace(gen_random_uuid()::text,'-',''),'XXXX'||p_last_four) returning * into b;
 return to_jsonb(b);
end $$;

create or replace function public.record_creator_beneficiary(p_id uuid,p_status text) returns void
language plpgsql security definer set search_path='' as $$
declare b public.creator_beneficiaries; begin
 select * into b from public.creator_beneficiaries where id=p_id;
 perform 1 from public.creator_payout_profiles where creator_id=b.creator_id for update;
 select * into b from public.creator_beneficiaries where id=p_id for update;
 if b.id is null or p_status is null or p_status not in ('VERIFIED','INVALID','INITIATED','CANCELLED','FAILED','DELETED','UNKNOWN') then raise exception 'Invalid beneficiary status'; end if;
 if b.provider_status='VERIFIED' and p_status in ('UNKNOWN','INITIATED') then return; end if;
 if p_status='VERIFIED' and not exists(select 1 from public.creator_beneficiaries where creator_id=b.creator_id and environment=b.environment and created_at>b.created_at) then
 update public.creator_beneficiaries set current_destination=false where creator_id=b.creator_id and environment=b.environment and current_destination and id<>b.id;
 end if;
 update public.creator_beneficiaries set provider_status=p_status,current_destination=(p_status='VERIFIED' and not exists(select 1 from public.creator_beneficiaries newer where newer.creator_id=b.creator_id and environment=b.environment and newer.created_at>b.created_at)),updated_at=now() where id=b.id;
 insert into public.creator_financial_events(creator_id,event_key,kind,details) values(b.creator_id,gen_random_uuid()::text,'beneficiary_status',jsonb_build_object('beneficiary_id',b.id,'status',p_status));
end $$;

create or replace function public.creator_payout_block_reason(p_earning uuid) returns text
language plpgsql stable security definer set search_path='' as $$
declare e public.creator_earnings; o public.orders; s public.site_settings; m text; begin
 select * into e from public.creator_earnings where id=p_earning;
 select * into o from public.orders where id=e.order_id;
 select * into s from public.site_settings where id=1;
 select payout_method into m from public.creator_payout_profiles where creator_id=e.creator_id;
 return case
 when e.id is null then 'earning_missing'
 when e.environment is distinct from public.creator_payout_environment() then case when e.environment='production' then 'production_disabled' else 'database_environment_mismatch' end
 when e.manual_hold then 'manual_hold'
 when e.status='reconciliation_required' then 'review_required'
 when exists(select 1 from public.creator_payouts debt where debt.creator_id=e.creator_id and debt.reconciliation_required) then 'creator_reconciliation_required'
 when o.status<>'paid' then 'payment_not_valid'
 when e.creator_minor is null then 'commission_missing'
 when not exists(select 1 from public.creator_profiles where user_id=e.creator_id and status='approved') then 'creator_suspended'
 when m='easy_split' then 'easy_split_pending'
 when m is distinct from 'pg_payouts' then 'method_missing'
 when not exists(select 1 from public.creator_payout_terms where creator_id=e.creator_id and payout_method=m and terms_version='2026-09-28-v1') then 'terms_required'
 when s.creator_hold_seconds is null then 'hold_policy_missing'
 when o.paid_at+make_interval(secs=>s.creator_hold_seconds)>now() then 'hold_period'
 when not exists(select 1 from public.creator_beneficiaries where creator_id=e.creator_id and current_destination and environment=e.environment and provider_status='VERIFIED') then 'beneficiary_required'
 when public.creator_net_minor(e.id)<100 then 'below_provider_minimum'
 when exists(select 1 from public.creator_payouts where earning_id=e.id) then 'already_reserved' end;
end $$;

create or replace function public.reserve_creator_payout(p_earning uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare e public.creator_earnings; o public.orders; b public.creator_beneficiaries; s public.site_settings; m text; reason text; amount bigint; p public.creator_payouts; begin
 select * into e from public.creator_earnings where id=p_earning;
 select * into o from public.orders where id=e.order_id for update;
 select * into e from public.creator_earnings where id=p_earning for update;
 if e.id is null then raise exception 'Earning not found'; end if;
 select * into p from public.creator_payouts where earning_id=e.id;
 if found then return null; end if;
 select payout_method into m from public.creator_payout_profiles where creator_id=e.creator_id for update;
 select * into s from public.site_settings where id=1;
 select * into b from public.creator_beneficiaries where creator_id=e.creator_id and current_destination and environment=e.environment and provider_status='VERIFIED';
 amount:=public.creator_net_minor(e.id);
 reason:=public.creator_payout_block_reason(e.id);
 if reason is not null then
 update public.creator_earnings set status=case when creator_minor is null then 'calculation_pending' when status='reconciliation_required' then status else 'held' end,hold_reason=reason where id=e.id;
 return null;
 end if;
 insert into public.creator_payouts(earning_id,creator_id,beneficiary_id,beneficiary_reference,payout_method,environment,amount_minor,transfer_reference)
 values(e.id,e.creator_id,b.id,b.provider_id,'pg_payouts',e.environment,amount,'cpp_'||replace(e.id::text,'-','')) returning * into p;
 update public.creator_earnings set status='reserved',hold_reason='' where id=e.id;
 insert into public.creator_financial_events(creator_id,earning_id,payout_id,event_key,kind,details) values(e.creator_id,e.id,p.id,'reserve:'||p.id,'payout_reserved',jsonb_build_object('amount_minor',amount,'beneficiary_id',b.id,'method','pg_payouts','hold_seconds',s.creator_hold_seconds));
 return to_jsonb(p);
end $$;

create or replace function public.claim_creator_payout(p_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare p public.creator_payouts; e public.creator_earnings; begin
 select * into p from public.creator_payouts where id=p_id;
 select * into e from public.creator_earnings where id=p.earning_id;
 perform 1 from public.orders where id=e.order_id for update;
 select * into e from public.creator_earnings where id=p.earning_id for update;
 perform 1 from public.creator_payout_profiles where creator_id=e.creator_id for update;
 select * into p from public.creator_payouts where id=p_id for update;
 if p.status is distinct from 'reserved' or p.reconciliation_required then return null; end if;
 if p.environment is distinct from public.creator_payout_environment() or p.environment is distinct from e.environment or not exists(select 1 from public.creator_beneficiaries where id=p.beneficiary_id and environment=p.environment) then return null; end if;
 if e.manual_hold or p.amount_minor is distinct from public.creator_net_minor(p.earning_id) or not exists(select 1 from public.orders where id=e.order_id and status='paid') or not exists(select 1 from public.creator_profiles where user_id=p.creator_id and status='approved') or exists(select 1 from public.creator_payouts debt where debt.creator_id=p.creator_id and debt.reconciliation_required) or not exists(select 1 from public.site_settings where id=1 and creator_hold_seconds is not null) then
 update public.creator_payouts set status='reconciliation_required',reconciliation_required=true where id=p.id;
 return null;
 end if;
 update public.creator_payouts set status='submitting',updated_at=now() where id=p.id returning * into p;
 return to_jsonb(p);
end $$;
-- Bind the server's validated environment before any financial transition.
create function public.begin_creator_beneficiary_v2(p_creator uuid,p_last_four text,p_environment text) returns jsonb
language plpgsql security definer set search_path='' as $$ begin
 if p_environment is null or p_environment is distinct from public.creator_payout_environment() then raise exception 'Database environment mismatch'; end if;
 return public.begin_creator_beneficiary(p_creator,p_last_four);
end $$;
create function public.reserve_creator_payout_v2(p_earning uuid,p_environment text) returns jsonb
language plpgsql security definer set search_path='' as $$ begin
 if p_environment is null or p_environment is distinct from public.creator_payout_environment()
 or not exists(select 1 from public.creator_earnings where id=p_earning and environment=p_environment) then raise exception 'Database environment mismatch'; end if;
 return public.reserve_creator_payout(p_earning);
end $$;
create function public.claim_creator_payout_v2(p_id uuid,p_environment text) returns jsonb
language plpgsql security definer set search_path='' as $$ begin
 if p_environment is null or p_environment is distinct from public.creator_payout_environment()
 or not exists(select 1 from public.creator_payouts where id=p_id and environment=p_environment) then raise exception 'Database environment mismatch'; end if;
 return public.claim_creator_payout(p_id);
end $$;
revoke all on function public.begin_creator_beneficiary_v2(uuid,text,text),public.reserve_creator_payout_v2(uuid,text),public.claim_creator_payout_v2(uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.begin_creator_beneficiary_v2(uuid,text,text),public.reserve_creator_payout_v2(uuid,text),public.claim_creator_payout_v2(uuid,text) to service_role;
notify pgrst, 'reload schema';
commit;
