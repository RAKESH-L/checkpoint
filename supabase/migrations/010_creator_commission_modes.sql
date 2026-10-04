-- Preview review required before application. Migration 009 remains unchanged.
begin;

alter table public.site_settings
 add column creator_commission_mode text,
 add column creator_commission_fixed_minor bigint;
alter table public.creator_earnings
 add column commission_mode text,
 add column commission_fixed_minor bigint;

-- Label existing percentage snapshots only: never recalculate amounts or versions.
update public.site_settings set creator_commission_mode='percentage'
 where creator_commission_bps is not null;
update public.creator_earnings set commission_mode='percentage'
 where commission_bps is not null and creator_minor is not null;

-- Explicit IS NOT NULL tests prevent SQL CHECK's null/unknown loophole.
alter table public.site_settings add constraint creator_commission_policy_shape check (
 (creator_commission_mode is null and creator_commission_bps is null and creator_commission_fixed_minor is null)
 or (creator_commission_mode is not null and (
   (creator_commission_mode='percentage' and creator_commission_bps is not null and creator_commission_fixed_minor is null)
   or (creator_commission_mode='fixed' and creator_commission_bps is null and creator_commission_fixed_minor is not null
       and creator_commission_fixed_minor between 0 and 9007199254740991))));

alter table public.creator_earnings drop constraint earning_calculation_complete;
alter table public.creator_earnings add constraint earning_calculation_complete check (
 (creator_minor is null and platform_minor is null and commission_bps is null and commission_mode is null
  and commission_fixed_minor is null and policy_version is null and calculated_at is null)
 or (creator_minor is not null and platform_minor is not null and policy_version is not null and calculated_at is not null
  and creator_minor>=0 and platform_minor>=0 and creator_minor+platform_minor=gross_minor
  and commission_mode is not null and (
    (commission_mode='percentage' and commission_bps is not null and commission_fixed_minor is null)
    or (commission_mode='fixed' and commission_bps is null and commission_fixed_minor is not null
        and commission_fixed_minor between 0 and 9007199254740991))));

-- Values are integer paise for fixed mode, integer basis points for percentage.
-- A null mode/value explicitly clears commission without inventing a default.
create function public.set_creator_payout_policy_v2(p_mode text,p_value bigint,p_hold integer) returns void
language plpgsql security definer set search_path='' as $$
declare v uuid:=gen_random_uuid(); begin
 if not public.is_admin() then raise exception 'Admin required' using errcode='42501'; end if;
 if (p_mode is null and p_value is not null)
 or (p_mode is not null and (p_mode not in ('fixed','percentage') or p_value is null or p_value<0
     or p_value>9007199254740991 or (p_mode='percentage' and p_value>10000)))
 or (p_hold is not null and (p_hold<0 or p_hold>31536000)) then raise exception 'Invalid commission policy'; end if;
 update public.site_settings set creator_commission_mode=p_mode,
 creator_commission_bps=case when p_mode='percentage' then p_value::integer end,
 creator_commission_fixed_minor=case when p_mode='fixed' then p_value end,
 creator_hold_seconds=p_hold,creator_policy_version=v,updated_at=now(),updated_by=auth.uid() where id=1;
 if not found then raise exception 'Policy settings missing'; end if;
 insert into public.creator_financial_events(event_key,kind,actor,details)
 values(v::text,'policy_changed',auth.uid(),jsonb_build_object('commission_mode',p_mode,
 'commission_bps',case when p_mode='percentage' then p_value end,
 'commission_fixed_minor',case when p_mode='fixed' then p_value end,'hold_seconds',p_hold,'version',v));
end $$;

-- Preserve the old signature for existing callers; all changes use the audited v2 path.
create or replace function public.set_creator_payout_policy(p_commission integer,p_hold integer) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform public.set_creator_payout_policy_v2(case when p_commission is not null then 'percentage' end,p_commission::bigint,p_hold);
end $$;

create or replace function public.capture_creator_earning() returns trigger
language plpgsql security definer set search_path='' as $$
declare c uuid; s public.site_settings; m text; payment_id text; gross bigint; platform bigint; begin
 if new.status<>'paid' then return new; end if;
 select creator_id into c from public.notes where slug=new.note_slug;
 if c is null then return new; end if;
 select cashfree_payment_id into payment_id from public.payments where order_id=new.id and environment=new.environment and status='SUCCESS' order by created_at,id limit 1;
 if payment_id is null then return new; end if;
 select * into s from public.site_settings where id=1;
 select payout_method into m from public.creator_payout_profiles where creator_id=c;
 gross:=(new.amount*100)::bigint;
 if s.creator_policy_version is not null then
 platform:=case s.creator_commission_mode when 'fixed' then least(gross,s.creator_commission_fixed_minor)
 when 'percentage' then floor(gross::numeric*s.creator_commission_bps/10000)::bigint end;
 end if;
 insert into public.creator_earnings(order_id,creator_id,note_slug,environment,gross_minor,cashfree_payment_id,
 creator_minor,platform_minor,commission_mode,commission_fixed_minor,commission_bps,policy_version,calculated_at,method_at_sale,status,hold_reason)
 values(new.id,c,new.note_slug,new.environment,gross,payment_id,gross-platform,platform,
 case when platform is not null then s.creator_commission_mode end,
 case when platform is not null then s.creator_commission_fixed_minor end,
 case when platform is not null then s.creator_commission_bps end,
 case when platform is not null then s.creator_policy_version end,
 case when platform is not null then now() end,m,
 case when platform is null then 'calculation_pending' else 'held' end,
 case when platform is null then 'commission_missing' else 'eligibility_review' end)
 on conflict(order_id) do nothing;
 return new;
end $$;

-- Only the earning snapshot is used. Numeric multiplication avoids bigint overflow.
create or replace function public.creator_net_minor(p_earning uuid) returns bigint
language sql stable security definer set search_path='' as $$
 select case when x.creator_minor is null then null else x.remaining-
 case x.commission_mode when 'fixed' then least(x.remaining,x.commission_fixed_minor)
 when 'percentage' then floor(x.remaining::numeric*x.commission_bps/10000)::bigint end end
 from (select e.*,greatest(0,e.gross_minor-coalesce((select sum(a.gross_minor)
 from public.creator_financial_adjustments a where a.order_id=e.order_id),0))::bigint as remaining
 from public.creator_earnings e where e.id=p_earning) x
$$;

create or replace function public.reconcile_creator_calculation(p_earning uuid,p_reason text) returns void
language plpgsql security definer set search_path='' as $$
declare e public.creator_earnings; s public.site_settings; platform bigint; begin
 if not public.is_admin() or length(trim(coalesce(p_reason,'')))<5 then raise exception 'Admin and reason required' using errcode='42501'; end if;
 select * into e from public.creator_earnings where id=p_earning for update;
 select * into s from public.site_settings where id=1;
 if e.id is null or e.creator_minor is not null or s.creator_commission_mode is null or s.creator_policy_version is null then raise exception 'Calculation cannot be reconciled'; end if;
 platform:=case s.creator_commission_mode when 'fixed' then least(e.gross_minor,s.creator_commission_fixed_minor)
 when 'percentage' then floor(e.gross_minor::numeric*s.creator_commission_bps/10000)::bigint end;
 update public.creator_earnings set creator_minor=gross_minor-platform,platform_minor=platform,
 commission_mode=s.creator_commission_mode,commission_fixed_minor=s.creator_commission_fixed_minor,
 commission_bps=s.creator_commission_bps,policy_version=s.creator_policy_version,calculated_at=now(),status='held',hold_reason='eligibility_review' where id=e.id;
 insert into public.creator_financial_events(creator_id,earning_id,event_key,kind,actor,details)
 values(e.creator_id,e.id,'calculate:'||e.id,'calculation_reconciled',auth.uid(),jsonb_build_object('reason',left(p_reason,500),'policy_version',s.creator_policy_version));
end $$;

-- Existing functions retain their ACLs through CREATE OR REPLACE. Restrict new RPC.
revoke all on function public.set_creator_payout_policy_v2(text,bigint,integer) from public,anon,authenticated,service_role;
grant execute on function public.set_creator_payout_policy_v2(text,bigint,integer) to authenticated;
notify pgrst, 'reload schema';
commit;
