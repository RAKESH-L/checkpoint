-- Additive Phase 2. Apply only to checkpoint-preview during this story.
begin;
alter table public.site_settings
 add column creator_commission_bps integer check(creator_commission_bps between 0 and 10000),
 add column creator_policy_version uuid,
 add column creator_hold_seconds integer check(creator_hold_seconds between 0 and 31536000);

create table public.creator_payout_profiles (
 creator_id uuid primary key references public.creator_profiles(user_id) on delete restrict,
 payout_method text check(payout_method in ('easy_split','pg_payouts')),
 updated_at timestamptz not null default now()
);
create table public.creator_payout_terms (
 creator_id uuid not null references public.creator_profiles(user_id),
 payout_method text not null check(payout_method in ('easy_split','pg_payouts')),
 terms_version text not null,
 accepted boolean not null check(accepted), accepted_at timestamptz not null default now(),
 primary key(creator_id,payout_method,terms_version)
);
create table public.creator_beneficiaries (
 id uuid primary key default gen_random_uuid(), creator_id uuid not null references public.creator_profiles(user_id),
 environment text not null check(environment='sandbox'),
 provider_id text not null unique, masked_destination text not null check(masked_destination ~ '^XXXX[A-Za-z0-9]{4}$'),
 provider_status text not null default 'NOT_SUBMITTED', current_destination boolean not null default false,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(id,creator_id)
);
create unique index creator_beneficiary_current on public.creator_beneficiaries(creator_id,environment) where current_destination;
create unique index creator_beneficiary_pending on public.creator_beneficiaries(creator_id,environment) where provider_status in ('NOT_SUBMITTED','UNKNOWN','INITIATED');
create table public.creator_earnings (
 id uuid primary key default gen_random_uuid(), order_id uuid not null unique references public.orders(id),
 creator_id uuid not null references public.creator_profiles(user_id), note_slug text not null,
 environment text not null check(environment in ('sandbox','production')),
 gross_minor bigint not null check(gross_minor>0), cashfree_payment_id text not null, creator_minor bigint, platform_minor bigint,
 commission_bps integer check(commission_bps between 0 and 10000), policy_version uuid, calculated_at timestamptz,
 method_at_sale text, status text not null default 'calculation_pending'
 check(status in ('calculation_pending','held','available','reserved','paid','cancelled','reconciliation_required')),
 hold_reason text not null default 'commission_missing', manual_hold boolean not null default false,
 created_at timestamptz not null default now(),
 constraint earning_calculation_complete check (
 (creator_minor is null and platform_minor is null and commission_bps is null and policy_version is null and calculated_at is null)
 or (creator_minor is not null and platform_minor is not null and commission_bps is not null and policy_version is not null and calculated_at is not null
 and creator_minor>=0 and platform_minor>=0 and creator_minor+platform_minor=gross_minor)),
 unique(id,creator_id)
);
create table public.creator_payouts (
 id uuid primary key default gen_random_uuid(), earning_id uuid not null unique,
 creator_id uuid not null, beneficiary_id uuid not null, beneficiary_reference text not null,
 payout_method text not null check(payout_method='pg_payouts'), environment text not null check(environment='sandbox'),
 amount_minor bigint not null check(amount_minor>=100), transfer_reference text not null unique,
 provider_transfer_id text unique, provider_status text, provider_code text,
 status text not null default 'reserved' check(status in ('reserved','submitting','processing','succeeded','failed','unknown','reversed','reconciliation_required')),
 reconciliation_required boolean not null default false,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), completed_at timestamptz,
 foreign key(earning_id,creator_id) references public.creator_earnings(id,creator_id),
 foreign key(beneficiary_id,creator_id) references public.creator_beneficiaries(id,creator_id)
);
-- Refunds may precede verification/earning creation. Order exists before checkout.
create table public.creator_financial_adjustments (
 id uuid primary key default gen_random_uuid(), order_id uuid not null references public.orders(id),
 environment text not null check(environment in ('sandbox','production')),
 provider_reference text not null check(length(provider_reference) between 1 and 100),
 kind text not null check(kind in ('refund','payment_reversal')),
 gross_minor bigint not null check(gross_minor>0),
 created_at timestamptz not null default now(), unique(environment,provider_reference)
);
create table public.creator_financial_events (
 id bigint generated always as identity primary key,
 creator_id uuid references public.creator_profiles(user_id), earning_id uuid references public.creator_earnings(id),
 payout_id uuid references public.creator_payouts(id), event_key text not null unique,
 kind text not null, actor uuid references auth.users(id), details jsonb not null default '{}',
 created_at timestamptz not null default now()
);
do $$ declare t text; begin
 foreach t in array array['creator_payout_profiles','creator_payout_terms','creator_beneficiaries','creator_earnings','creator_payouts','creator_financial_events'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated,service_role',t);
 execute format('grant select on public.%I to authenticated,service_role',t);
 execute format('create policy own_finances on public.%I for select to authenticated using(creator_id=(select auth.uid()) or (select public.is_admin()))',t);
 end loop;
end $$;
alter table public.creator_financial_adjustments enable row level security;
revoke all on public.creator_financial_adjustments from public,anon,authenticated,service_role;
grant select on public.creator_financial_adjustments to authenticated,service_role;
create policy own_adjustments on public.creator_financial_adjustments for select to authenticated using(
 (select public.is_admin()) or exists(select 1 from public.creator_earnings e where e.order_id=creator_financial_adjustments.order_id and e.creator_id=(select auth.uid())));

create function public.save_payout_method(p_method text,p_version text,p_accept boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not public.is_creator() or p_method is null or p_method not in ('easy_split','pg_payouts') or p_version is distinct from '2026-09-28-v1' or p_accept is distinct from true then raise exception 'Current terms and approved creator required' using errcode='42501'; end if;
 insert into public.creator_payout_profiles(creator_id) values(auth.uid()) on conflict do nothing;
 perform 1 from public.creator_payout_profiles where creator_id=auth.uid() for update;
 insert into public.creator_payout_terms(creator_id,payout_method,terms_version,accepted) values(auth.uid(),p_method,p_version,true) on conflict do nothing;
 update public.creator_payout_profiles set payout_method=p_method,updated_at=now() where creator_id=auth.uid();
 insert into public.creator_financial_events(creator_id,event_key,kind,actor,details) values(auth.uid(),gen_random_uuid()::text,'method_selected',auth.uid(),jsonb_build_object('method',p_method,'terms_version',p_version));
end $$;

create function public.set_creator_payout_policy(p_commission integer,p_hold integer) returns void
language plpgsql security definer set search_path='' as $$
declare v uuid:=gen_random_uuid(); begin
 if not public.is_admin() then raise exception 'Admin required' using errcode='42501'; end if;
 update public.site_settings set creator_commission_bps=p_commission,creator_hold_seconds=p_hold,creator_policy_version=v,updated_at=now(),updated_by=auth.uid() where id=1;
 insert into public.creator_financial_events(event_key,kind,actor,details) values(v::text,'policy_changed',auth.uid(),jsonb_build_object('commission_bps',p_commission,'hold_seconds',p_hold,'version',v));
end $$;

-- Called in the verified order transaction; missing policy never prevents fulfillment.
create function public.capture_creator_earning() returns trigger language plpgsql security definer set search_path='' as $$
declare c uuid; s public.site_settings; m text; payment_id text; begin
 if new.status<>'paid' then return new; end if;
 select creator_id into c from public.notes where slug=new.note_slug;
 if c is null then return new; end if;
 select cashfree_payment_id into payment_id from public.payments where order_id=new.id and environment=new.environment and status='SUCCESS' order by created_at,id limit 1;
 if payment_id is null then return new; end if;
 select * into s from public.site_settings where id=1;
 select payout_method into m from public.creator_payout_profiles where creator_id=c;
 insert into public.creator_earnings(order_id,creator_id,note_slug,environment,gross_minor,cashfree_payment_id,creator_minor,platform_minor,commission_bps,policy_version,calculated_at,method_at_sale,status,hold_reason)
 values(new.id,c,new.note_slug,new.environment,(new.amount*100)::bigint,payment_id,
 case when s.creator_commission_bps is not null and s.creator_policy_version is not null then (new.amount*100)::bigint-((new.amount*100)::bigint*s.creator_commission_bps/10000) end,
 case when s.creator_commission_bps is not null and s.creator_policy_version is not null then (new.amount*100)::bigint*s.creator_commission_bps/10000 end,
 case when s.creator_policy_version is not null then s.creator_commission_bps end,
 case when s.creator_commission_bps is not null then s.creator_policy_version end,
 case when s.creator_commission_bps is not null and s.creator_policy_version is not null then now() end,m,
 case when s.creator_commission_bps is null or s.creator_policy_version is null then 'calculation_pending' else 'held' end,
 case when s.creator_commission_bps is null or s.creator_policy_version is null then 'commission_missing' else 'eligibility_review' end)
 on conflict(order_id) do nothing;
 return new;
end $$;
create trigger capture_creator_earning after insert or update of status on public.orders for each row execute function public.capture_creator_earning();

-- Pre-feature verified sales have no historical commission contract snapshot.
-- Preserve their obligation for explicit review; never apply today's policy silently.
insert into public.creator_earnings(order_id,creator_id,note_slug,environment,gross_minor,cashfree_payment_id,hold_reason)
select distinct on (o.id) o.id,n.creator_id,o.note_slug,o.environment,(o.amount*100)::bigint,p.cashfree_payment_id,'historical_policy_review'
from public.orders o join public.notes n on n.slug=o.note_slug
join public.payments p on p.order_id=o.id and p.environment=o.environment and p.status='SUCCESS'
where o.status in ('paid','refunded') and n.creator_id is not null
order by o.id,p.created_at,p.id;
insert into public.creator_financial_events(creator_id,earning_id,event_key,kind)
select creator_id,id,'historical:'||id,'historical_obligation_recorded' from public.creator_earnings;

-- Cumulative integer calculation makes partial-refund rounding independent of event order.
create function public.creator_net_minor(p_earning uuid) returns bigint language sql stable security definer set search_path='' as $$
 select case when e.creator_minor is null then null else
 greatest(0,e.gross_minor-coalesce((select sum(a.gross_minor) from public.creator_financial_adjustments a where a.order_id=e.order_id),0))::bigint
 - (greatest(0,e.gross_minor-coalesce((select sum(a.gross_minor) from public.creator_financial_adjustments a where a.order_id=e.order_id),0))::bigint*e.commission_bps/10000) end
 from public.creator_earnings e where e.id=p_earning
$$;

create function public.reconcile_creator_calculation(p_earning uuid,p_reason text) returns void
language plpgsql security definer set search_path='' as $$
declare e public.creator_earnings; s public.site_settings; begin
 if not public.is_admin() or length(trim(coalesce(p_reason,'')))<5 then raise exception 'Admin and reason required' using errcode='42501'; end if;
 select * into e from public.creator_earnings where id=p_earning for update;
 select * into s from public.site_settings where id=1;
 if e.id is null or e.creator_minor is not null or s.creator_commission_bps is null or s.creator_policy_version is null then raise exception 'Calculation cannot be reconciled'; end if;
 update public.creator_earnings set creator_minor=gross_minor-gross_minor*s.creator_commission_bps/10000,platform_minor=gross_minor*s.creator_commission_bps/10000,commission_bps=s.creator_commission_bps,policy_version=s.creator_policy_version,calculated_at=now(),status='held',hold_reason='eligibility_review' where id=e.id;
 insert into public.creator_financial_events(creator_id,earning_id,event_key,kind,actor,details) values(e.creator_id,e.id,'calculate:'||e.id,'calculation_reconciled',auth.uid(),jsonb_build_object('reason',left(p_reason,500),'policy_version',s.creator_policy_version));
end $$;

-- Provider operations are service-only. The caller supplies the verified server identity.
create function public.begin_creator_beneficiary(p_creator uuid,p_last_four text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare b public.creator_beneficiaries; begin
 perform 1 from public.creator_payout_profiles where creator_id=p_creator and payout_method='pg_payouts' for update;
 if not found or not exists(select 1 from public.creator_profiles where user_id=p_creator and status='approved') or not exists(select 1 from public.creator_payout_terms where creator_id=p_creator and payout_method='pg_payouts' and terms_version='2026-09-28-v1') then raise exception 'Onboarding unavailable'; end if;
 if exists(select 1 from public.creator_payouts where creator_id=p_creator and status in ('reserved','submitting','processing','unknown','reconciliation_required')) then raise exception 'Reconcile active payout first'; end if;
 if exists(select 1 from public.creator_beneficiaries where creator_id=p_creator and provider_status in ('NOT_SUBMITTED','UNKNOWN','INITIATED')) then raise exception 'Reconcile existing beneficiary first'; end if;
 insert into public.creator_beneficiaries(creator_id,environment,provider_id,masked_destination) values(p_creator,'sandbox','cpb_'||replace(gen_random_uuid()::text,'-',''),'XXXX'||p_last_four) returning * into b;
 return to_jsonb(b);
end $$;
create function public.record_creator_beneficiary(p_id uuid,p_status text) returns void
language plpgsql security definer set search_path='' as $$
declare b public.creator_beneficiaries; begin
 select * into b from public.creator_beneficiaries where id=p_id;
 perform 1 from public.creator_payout_profiles where creator_id=b.creator_id for update;
 select * into b from public.creator_beneficiaries where id=p_id for update;
 if b.id is null or p_status is null or p_status not in ('VERIFIED','INVALID','INITIATED','CANCELLED','FAILED','DELETED','UNKNOWN') then raise exception 'Invalid beneficiary status'; end if;
 if b.provider_status='VERIFIED' and p_status in ('UNKNOWN','INITIATED') then return; end if;
 if p_status='VERIFIED' and not exists(select 1 from public.creator_beneficiaries where creator_id=b.creator_id and created_at>b.created_at) then
 update public.creator_beneficiaries set current_destination=false where creator_id=b.creator_id and current_destination and id<>b.id;
 end if;
 update public.creator_beneficiaries set provider_status=p_status,current_destination=(p_status='VERIFIED' and not exists(select 1 from public.creator_beneficiaries newer where newer.creator_id=b.creator_id and newer.created_at>b.created_at)),updated_at=now() where id=b.id;
 insert into public.creator_financial_events(creator_id,event_key,kind,details) values(b.creator_id,gen_random_uuid()::text,'beneficiary_status',jsonb_build_object('beneficiary_id',b.id,'status',p_status));
end $$;

create function public.creator_payout_block_reason(p_earning uuid) returns text
language plpgsql stable security definer set search_path='' as $$
declare e public.creator_earnings; o public.orders; s public.site_settings; m text; begin
 select * into e from public.creator_earnings where id=p_earning;
 select * into o from public.orders where id=e.order_id;
 select * into s from public.site_settings where id=1;
 select payout_method into m from public.creator_payout_profiles where creator_id=e.creator_id;
 return case
 when e.id is null then 'earning_missing'
 when e.environment<>'sandbox' then 'production_disabled'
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
 when not exists(select 1 from public.creator_beneficiaries where creator_id=e.creator_id and current_destination and environment='sandbox' and provider_status='VERIFIED') then 'beneficiary_required'
 when public.creator_net_minor(e.id)<100 then 'below_provider_minimum'
 when exists(select 1 from public.creator_payouts where earning_id=e.id) then 'already_reserved' end;
end $$;

create function public.set_creator_earning_hold(p_earning uuid,p_hold boolean,p_reason text) returns void
language plpgsql security definer set search_path='' as $$
declare e public.creator_earnings; begin
 if not public.is_admin() or p_hold is null or length(trim(coalesce(p_reason,'')))<5 then raise exception 'Admin and reason required' using errcode='42501'; end if;
 select * into e from public.creator_earnings where id=p_earning;
 perform 1 from public.orders where id=e.order_id for update;
 perform 1 from public.creator_payout_profiles where creator_id=e.creator_id for update;
 update public.creator_earnings set manual_hold=p_hold where id=e.id;
 if not found then raise exception 'Earning not found'; end if;
 if p_hold then update public.creator_payouts set reconciliation_required=true,status=case when status='reserved' then 'reconciliation_required' else status end where earning_id=e.id; end if;
 insert into public.creator_financial_events(creator_id,earning_id,event_key,kind,actor,details) values(e.creator_id,e.id,gen_random_uuid()::text,'manual_hold',auth.uid(),jsonb_build_object('hold',p_hold,'reason',left(p_reason,500)));
end $$;

create function public.reserve_creator_payout(p_earning uuid) returns jsonb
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
 select * into b from public.creator_beneficiaries where creator_id=e.creator_id and current_destination and environment='sandbox' and provider_status='VERIFIED';
 amount:=public.creator_net_minor(e.id);
 reason:=public.creator_payout_block_reason(e.id);
 if reason is not null then
 update public.creator_earnings set status=case when creator_minor is null then 'calculation_pending' when status='reconciliation_required' then status else 'held' end,hold_reason=reason where id=e.id;
 return null;
 end if;
 insert into public.creator_payouts(earning_id,creator_id,beneficiary_id,beneficiary_reference,payout_method,environment,amount_minor,transfer_reference)
 values(e.id,e.creator_id,b.id,b.provider_id,'pg_payouts','sandbox',amount,'cpp_'||replace(e.id::text,'-','')) returning * into p;
 update public.creator_earnings set status='reserved',hold_reason='' where id=e.id;
 insert into public.creator_financial_events(creator_id,earning_id,payout_id,event_key,kind,details) values(e.creator_id,e.id,p.id,'reserve:'||p.id,'payout_reserved',jsonb_build_object('amount_minor',amount,'beneficiary_id',b.id,'method','pg_payouts','hold_seconds',s.creator_hold_seconds));
 return to_jsonb(p);
end $$;

create function public.claim_creator_payout(p_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare p public.creator_payouts; e public.creator_earnings; begin
 select * into p from public.creator_payouts where id=p_id;
 select * into e from public.creator_earnings where id=p.earning_id;
 perform 1 from public.orders where id=e.order_id for update;
 select * into e from public.creator_earnings where id=p.earning_id for update;
 perform 1 from public.creator_payout_profiles where creator_id=e.creator_id for update;
 select * into p from public.creator_payouts where id=p_id for update;
 if p.status is distinct from 'reserved' or p.reconciliation_required then return null; end if;
 if e.manual_hold or p.amount_minor is distinct from public.creator_net_minor(p.earning_id) or not exists(select 1 from public.orders where id=e.order_id and status='paid') or not exists(select 1 from public.creator_profiles where user_id=p.creator_id and status='approved') or exists(select 1 from public.creator_payouts debt where debt.creator_id=p.creator_id and debt.reconciliation_required) or not exists(select 1 from public.site_settings where id=1 and creator_hold_seconds is not null) then
 update public.creator_payouts set status='reconciliation_required',reconciliation_required=true where id=p.id;
 return null;
 end if;
 update public.creator_payouts set status='submitting',updated_at=now() where id=p.id returning * into p;
 return to_jsonb(p);
end $$;

create function public.record_creator_transfer(p_reference text,p_provider_id text,p_status text,p_code text,p_event text) returns void
language plpgsql security definer set search_path='' as $$
declare p public.creator_payouts; e public.creator_earnings; target text; begin
 select * into p from public.creator_payouts where transfer_reference=p_reference;
 select * into e from public.creator_earnings where id=p.earning_id;
 perform 1 from public.orders where id=e.order_id for update;
 perform 1 from public.creator_payout_profiles where creator_id=e.creator_id for update;
 select * into p from public.creator_payouts where transfer_reference=p_reference for update;
 if p.id is null or nullif(p_event,'') is null or length(p_event)>200 then raise exception 'Transfer not found'; end if;
 if p.provider_transfer_id is not null and p_provider_id is not null and p.provider_transfer_id<>p_provider_id then raise exception 'Transfer mismatch'; end if;
 target:=case when p_status='SUCCESS' and p_code='COMPLETED' then 'succeeded' when p_status='SUCCESS' then 'processing' when p_status='REVERSED' then 'reversed'
 when p_status in ('FAILED','REJECTED','MANUALLY_REJECTED') then 'failed'
 when p_status in ('RECEIVED','PENDING','QUEUED','APPROVAL_PENDING') then 'processing' else 'unknown' end;
 insert into public.creator_financial_events(creator_id,earning_id,payout_id,event_key,kind,details) values(p.creator_id,p.earning_id,p.id,p_event,'provider_transfer',jsonb_build_object('status',left(p_status,80),'code',left(p_code,100))) on conflict do nothing;
 if not found then return; end if;
 -- Reversal is terminal. Preserve success on stale processing/failure notifications.
 if p.status='reversed' or (p.status='succeeded' and target<>'reversed') or (p.status='failed' and target in ('processing','unknown')) then return; end if;
 update public.creator_payouts set status=target,provider_status=left(p_status,80),provider_code=left(p_code,100),provider_transfer_id=coalesce(p.provider_transfer_id,p_provider_id),updated_at=now(),completed_at=case when target='succeeded' then coalesce(completed_at,now()) else completed_at end,reconciliation_required=reconciliation_required or target in ('unknown','reversed') where id=p.id;
 update public.creator_earnings set status=case when target='succeeded' then 'paid' when target in ('unknown','reversed','failed') then 'reconciliation_required' else 'reserved' end,hold_reason=case when target='failed' then 'transfer_failed' when target in ('unknown','reversed') then 'transfer_review' else '' end where id=p.earning_id;
end $$;

create function public.record_creator_adjustment(p_order uuid,p_environment text,p_reference text,p_gross bigint,p_kind text default 'refund') returns void
language plpgsql security definer set search_path='' as $$
declare o public.orders; e public.creator_earnings; a public.creator_financial_adjustments; begin
 select * into o from public.orders where id=p_order for update;
 if o.id is null or o.environment is distinct from p_environment or p_gross is null or p_gross<=0 or p_kind not in ('refund','payment_reversal') then raise exception 'Adjustment mismatch'; end if;
 select * into a from public.creator_financial_adjustments where environment=p_environment and provider_reference=p_reference;
 if found then
 if a.order_id<>p_order or a.gross_minor<>p_gross or a.kind<>p_kind then raise exception 'Adjustment conflict'; end if;
 return;
 end if;
 if coalesce((select sum(gross_minor) from public.creator_financial_adjustments where order_id=p_order),0)+p_gross>(o.amount*100)::bigint then raise exception 'Adjustments exceed sale'; end if;
 insert into public.creator_financial_adjustments(order_id,environment,provider_reference,gross_minor,kind) values(p_order,p_environment,p_reference,p_gross,p_kind);
 select * into e from public.creator_earnings where order_id=p_order for update;
 if e.id is not null then
 perform 1 from public.creator_payout_profiles where creator_id=e.creator_id for update;
 update public.creator_earnings set status=case when status='paid' then status when exists(select 1 from public.creator_payouts where earning_id=e.id) then 'reconciliation_required' when creator_minor is null then 'calculation_pending' when public.creator_net_minor(e.id)=0 then 'cancelled' else 'held' end,hold_reason='financial_adjustment' where id=e.id;
 update public.creator_payouts set reconciliation_required=true,status=case when status='reserved' then 'reconciliation_required' else status end where earning_id=e.id;
 insert into public.creator_financial_events(creator_id,earning_id,event_key,kind,details) values(e.creator_id,e.id,'adjust:'||p_environment||':'||p_reference,'financial_adjustment',jsonb_build_object('gross_minor',p_gross,'net_creator_minor',public.creator_net_minor(e.id),'kind',p_kind));
 end if;
end $$;

-- Aggregation in PostgreSQL avoids REST pagination truncating financial totals.
create function public.creator_financial_summary(p_environment text) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb; begin
 if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
 select jsonb_build_object('gross_minor',coalesce(sum(e.gross_minor),0),'creator_minor',coalesce(sum(e.creator_minor),0),'net_creator_minor',coalesce(sum(public.creator_net_minor(e.id)),0),'uncalculated',count(*) filter(where e.creator_minor is null),'held_minor',coalesce(sum(public.creator_net_minor(e.id)) filter(where e.status in ('held','calculation_pending','reconciliation_required','cancelled')),0),'paid_minor',coalesce((select sum(p.amount_minor) from public.creator_payouts p where p.creator_id=auth.uid() and p.environment=p_environment and p.status='succeeded'),0),'pending_minor',coalesce((select sum(p.amount_minor) from public.creator_payouts p where p.creator_id=auth.uid() and p.environment=p_environment and p.status in ('reserved','submitting','processing','unknown','reconciliation_required')),0)) into result from public.creator_earnings e where e.creator_id=auth.uid() and e.environment=p_environment;
 return result || jsonb_build_object(
 'available_minor',coalesce((select sum(public.creator_net_minor(id)) from public.creator_earnings where creator_id=auth.uid() and environment=p_environment and public.creator_payout_block_reason(id) is null),0),
 'held_minor',coalesce((select sum(public.creator_net_minor(e.id)) from public.creator_earnings e where e.creator_id=auth.uid() and e.environment=p_environment and not exists(select 1 from public.creator_payouts p where p.earning_id=e.id) and public.creator_payout_block_reason(e.id) is not null),0),
 'failed_minor',coalesce((select sum(amount_minor) from public.creator_payouts where creator_id=auth.uid() and environment=p_environment and status='failed'),0));
end $$;

create function public.my_creator_earnings(p_environment text) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(x),'[]'::jsonb) from (
 select e.id,e.note_slug,e.gross_minor,e.creator_minor,e.status,coalesce(public.creator_payout_block_reason(e.id),'eligible') as hold_reason,public.creator_net_minor(e.id) as net_creator_minor
 from public.creator_earnings e where e.creator_id=auth.uid() and e.environment=p_environment order by e.created_at desc limit 50) x
$$;

-- Explicit grants: browser clients cannot mutate money, provider IDs, or readiness.
revoke all on function public.save_payout_method(text,text,boolean),public.set_creator_payout_policy(integer,integer),public.reconcile_creator_calculation(uuid,text),public.creator_financial_summary(text) from public,anon;
grant execute on function public.save_payout_method(text,text,boolean),public.set_creator_payout_policy(integer,integer),public.reconcile_creator_calculation(uuid,text),public.creator_financial_summary(text) to authenticated;
revoke all on function public.capture_creator_earning(),public.creator_net_minor(uuid),public.begin_creator_beneficiary(uuid,text),public.record_creator_beneficiary(uuid,text),public.reserve_creator_payout(uuid),public.claim_creator_payout(uuid),public.record_creator_transfer(text,text,text,text,text),public.record_creator_adjustment(uuid,text,text,bigint,text) from public,anon,authenticated;
grant execute on function public.begin_creator_beneficiary(uuid,text),public.record_creator_beneficiary(uuid,text),public.reserve_creator_payout(uuid),public.claim_creator_payout(uuid),public.record_creator_transfer(text,text,text,text,text),public.record_creator_adjustment(uuid,text,text,bigint,text) to service_role;
revoke all on function public.creator_payout_block_reason(uuid) from public,anon,authenticated;
revoke all on function public.set_creator_earning_hold(uuid,boolean,text),public.my_creator_earnings(text) from public,anon;
grant execute on function public.set_creator_earning_hold(uuid,boolean,text),public.my_creator_earnings(text) to authenticated;
notify pgrst, 'reload schema';
commit;
