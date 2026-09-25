# Migration 006: final payment-schema hardening

Migration 006 remains local and unapplied. No commit, push, deployment, Cashfree credential change, or production configuration change was performed.

## Exact changes

1. **Minimum amount is INR 1.00.** Named CHECK constraints enforce orders.amount >= 1.00 and payments.amount >= 1.00. The reservation RPC rejects a database discounted_price below 1.00. The shared payment amount validator requires at least 100 paise, and create-order explicitly validates the reserved server amount before any provider call. Boundary tests reject 0.01/0.99 and accept 1.00. Browser prices remain untrusted.
2. **Environment mismatches are database-blocked.** orders has UNIQUE(id, environment). payments and payment_events each have a composite (order_id, environment) foreign key to that unique key. Both directions—sandbox child/production order and production child/sandbox order—are rejected by PostgreSQL.
3. **Event uniqueness is environment-aware.** payment_events stores a non-null sandbox/production environment and uses UNIQUE(environment, event_key). The same key is permitted once in each environment but cannot be repeated within either environment. Fulfillment inserts the authoritative order environment and uses the corresponding composite conflict target. The application no longer adds a redundant environment prefix to webhook event keys.
4. **Quota is environment-specific.** The ten-new-orders/hour query filters both user_id and environment. Tests fill sandbox quota without blocking production, then fill production quota without affecting another user's allowance. The existing per-user advisory lock and order reuse/idempotency remain intact.
5. **Explicit matching expiry.** The database still sets expires_at to now() + interval '30 minutes'. The Create Order payload explicitly sends this persisted value as order_expiry_time. It passes the original timestamp without JavaScript precision truncation or reliance on a provider default. Tests verify the database deadline is 1,800 seconds after creation and the outgoing payload preserves the exact timestamp, including fractional seconds.
6. **Signed webhook reconciliation bypasses polling cooldown.** claim_payment_check is used only by the browser status endpoint. It was removed from create-order; order reservation and Cashfree's idempotency key still protect repeated checkout attempts. The webhook never invokes the cooldown. It verifies the raw-body signature and independently fetches authoritative order/payment data before atomic fulfillment.
7. **Event validation.** event_key is NOT NULL and must contain a non-whitespace character. The RPC validates it before any mutation. Event status is constrained to created, pending, paid, failed, cancelled, refunded. Raw webhook payloads remain unstored.

## New and changed constraints

| Constraint                            | Enforcement                                                                                       |
| ------------------------------------- | ------------------------------------------------------------------------------------------------- |
| orders_amount_minimum                 | CHECK(amount >= 1.00)                                                                             |
| payments_amount_minimum               | CHECK(amount >= 1.00)                                                                             |
| orders_id_environment_key             | UNIQUE(id, environment)                                                                           |
| payments_order_environment_fkey       | FOREIGN KEY(order_id, environment) REFERENCES orders(id, environment), ON DELETE RESTRICT         |
| payment_events_order_environment_fkey | FOREIGN KEY(order_id, environment) REFERENCES orders(id, environment), ON DELETE RESTRICT         |
| payment_events_environment_key        | UNIQUE(environment, event_key)                                                                    |
| payment_events_key_nonempty           | CHECK(event_key ~ '[^[:space:]]'), alongside NOT NULL                                             |
| payment_events_status_valid           | CHECK(status IN ('created','pending','paid','failed','cancelled','refunded')), alongside NOT NULL |
| payment_events environment            | NOT NULL, CHECK(environment IN ('sandbox','production'))                                          |

The old single-column order foreign keys on payments/payment_events and globally unique event_key have been replaced by the composite constraints above. Existing purchase uniqueness and composite ownership binding remain unchanged.

## Preserved security and test evidence

Service-role-only mutations, table RLS, authenticated owner/admin read boundaries, admin verification, SECURITY DEFINER empty search_path, database pricing, HMAC signature verification, authoritative provider reads, atomic fulfillment and private Storage protections remain in place. Paid and refunded states cannot be downgraded by stale events.

The cooldown regression runs the actual status route, webhook route, signature verifier, reconciliation/provider-validation code, and fulfillment RPC against isolated PGlite PostgreSQL. Only Supabase transport/auth and external Cashfree HTTP are substituted by local fixtures. It:

1. Reserves a pending order.
2. Performs an authenticated status check and confirms another polling claim is denied.
3. Immediately delivers a correctly signed successful webhook.
4. Replays that webhook twice.
5. Confirms only one polling claim occurred, the authoritative fetch happened for every webhook, the order is paid, and there is exactly one purchase, payment and paid event.

No real provider payment or remote Supabase mutation was needed.

## Files changed for this hardening

- supabase/migrations/006_cashfree_payments.sql
- src/lib/payments/validation.ts
- src/lib/payments/provider.ts
- src/lib/payments/service.ts
- src/app/api/payments/cashfree/create-order/route.ts
- src/app/api/payments/cashfree/webhook/route.ts
- tests/payments.test.mjs
- tests/payment-routes.test.mjs
- tests/payments-db.test.mjs
- docs/cashfree-sandbox-review.md (updated explanation and embedded SQL)
- docs/payment-schema-hardening.md (this report)

Historical migrations 001–005 are unchanged. No application package was added.

## Final validation

| Check                                            | Result                                               |
| ------------------------------------------------ | ---------------------------------------------------- |
| npm run lint                                     | Passed; no lint errors or warnings                   |
| npm run typecheck                                | Passed                                               |
| npm run build                                    | Passed                                               |
| npm run test:unit (all payment/unit/route tests) | 20 passed, 0 failed, 0 skipped                       |
| npm run test:db                                  | 28 passed, 0 failed, 0 skipped                       |
| npm run test:previews                            | 30 passed, 0 failed, 0 skipped; 40.2 seconds         |
| git diff --check                                 | Passed                                               |
| Payment secret scan                              | 277 files, including 43 client artifacts; zero leaks |

The secret scan checked configured Cashfree credential values without printing them and checked client artifacts for server-secret variable references. SUPABASE_SERVICE_ROLE_KEY was not configured, so its actual value could not be scanned; the server-only module boundary and client-artifact checks remain in place.

All tests used local fixtures or the isolated database. Migration 006 was not applied remotely. No commit, push, deployment, credential change, or production configuration change was performed. Awaiting review and approval.

## Complete updated migration 006 SQL

This is the full content of supabase/migrations/006_cashfree_payments.sql, for review only:

```sql
-- Review before remote execution. No changes to notes grants or Storage policies.
begin;
create table public.orders (
 id uuid primary key default gen_random_uuid(),
 environment text not null check(environment in ('sandbox','production')),
 user_id uuid not null references auth.users(id) on delete restrict,
 note_slug text not null references public.notes(slug) on update cascade on delete restrict,
 note_title text not null, merchant_order_id text not null unique, cashfree_order_id text,
 amount numeric(12,2) not null constraint orders_amount_minimum check(amount>=1.00), currency text not null default 'INR' check(currency='INR'),
 status text not null default 'created' check(status in ('created','pending','paid','failed','cancelled','refunded')),
 customer_email text not null, customer_name text,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '30 minutes', checked_at timestamptz, paid_at timestamptz,
 unique(id,user_id,note_slug,environment), unique(environment,cashfree_order_id),
 constraint orders_id_environment_key unique(id,environment)
);
create index orders_customer on public.orders(user_id,environment,created_at desc);
create index orders_reporting on public.orders(environment,status,created_at desc);
create table public.payments (
 id uuid primary key default gen_random_uuid(),order_id uuid not null,
 environment text not null check(environment in ('sandbox','production')),cashfree_payment_id text not null,
 status text not null check(status in ('SUCCESS','PENDING','FAILED','USER_DROPPED','VOID','CANCELLED','NOT_ATTEMPTED')),
 amount numeric(12,2) not null constraint payments_amount_minimum check(amount>=1.00),currency text not null check(currency='INR'),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),unique(environment,cashfree_payment_id),
 constraint payments_order_environment_fkey foreign key(order_id,environment) references public.orders(id,environment) on delete restrict
);
create index payments_order on public.payments(order_id);
create table public.purchases (
 id uuid primary key default gen_random_uuid(),user_id uuid not null,note_slug text not null,environment text not null,
 order_id uuid not null unique,purchased_at timestamptz not null default now(),unique(user_id,note_slug,environment),
 foreign key(order_id,user_id,note_slug,environment) references public.orders(id,user_id,note_slug,environment) on update cascade on delete restrict
);
create table public.payment_events (
 id uuid primary key default gen_random_uuid(),order_id uuid not null,
 environment text not null check(environment in ('sandbox','production')),
 event_key text not null constraint payment_events_key_nonempty check(event_key ~ '[^[:space:]]'),
 status text not null constraint payment_events_status_valid check(status in ('created','pending','paid','failed','cancelled','refunded')),
 created_at timestamptz not null default now(),
 constraint payment_events_environment_key unique(environment,event_key),
 constraint payment_events_order_environment_fkey foreign key(order_id,environment) references public.orders(id,environment) on delete restrict
);
alter table public.orders enable row level security;
alter table public.payments enable row level security;
alter table public.purchases enable row level security;
alter table public.payment_events enable row level security;
revoke all on public.orders,public.payments,public.purchases,public.payment_events from public,anon,authenticated;
grant select on public.orders,public.payments,public.purchases,public.payment_events to authenticated;
grant all on public.orders,public.payments,public.purchases,public.payment_events to service_role;
create policy orders_read on public.orders for select to authenticated using(user_id=(select auth.uid()) or (select public.is_admin()));
create policy purchases_read on public.purchases for select to authenticated using(user_id=(select auth.uid()) or (select public.is_admin()));
create policy payments_read on public.payments for select to authenticated using(exists(select 1 from public.orders o where o.id=order_id and (o.user_id=(select auth.uid()) or (select public.is_admin()))));
create policy payment_events_admin_read on public.payment_events for select to authenticated using((select public.is_admin()));

-- Service-only reservation: price comes from the locked database row, never the browser.
create function public.reserve_payment_order(p_user uuid,p_slug text,p_environment text,p_email text,p_name text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare n public.notes; o public.orders; new_id uuid:=gen_random_uuid();
begin
 if p_environment not in ('sandbox','production') or p_user is null or nullif(p_email,'') is null then raise exception 'Invalid order'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text,0));
 if exists(select 1 from public.purchases where user_id=p_user and note_slug=p_slug and environment=p_environment) then raise exception 'Already purchased' using errcode='P0002'; end if;
 select * into n from public.notes where slug=p_slug and published=true for share;
 if not found or n.discounted_price is null or n.discounted_price<1.00 or nullif(n.pdf_path,'') is null then raise exception 'Note unavailable' using errcode='P0002'; end if;
 -- Reuse ACTIVE provider orders, including a failed attempt, until their fixed expiry.
 select * into o from public.orders where user_id=p_user and note_slug=p_slug and environment=p_environment and status in ('created','pending','failed','cancelled') and expires_at>now() order by created_at desc limit 1;
 if found then return to_jsonb(o); end if;
 if (select count(*) from public.orders where user_id=p_user and environment=p_environment and created_at>now()-interval '1 hour')>=10 then raise exception 'Too many orders' using errcode='P0003'; end if;
 insert into public.orders(id,environment,user_id,note_slug,note_title,merchant_order_id,amount,customer_email,customer_name)
 values(new_id,p_environment,p_user,n.slug,n.title,'cp_'||left(p_environment,1)||'_'||replace(new_id::text,'-',''),n.discounted_price,p_email,left(p_name,150)) returning * into o;
 return to_jsonb(o);
end $$;

-- Only trusted server verification can call this atomic, monotonic fulfillment RPC.
create function public.record_verified_payment(p_order uuid,p_environment text,p_merchant text,p_provider_order text,p_customer uuid,p_amount numeric,p_currency text,p_provider_status text,p_payment text,p_payment_status text,p_event text)
returns text language plpgsql security definer set search_path='' as $$
declare o public.orders; prior public.payments; target text;
begin
 if p_event is null or p_event !~ '[^[:space:]]' then raise exception 'Invalid payment event key' using errcode='23514'; end if;
 select * into o from public.orders where id=p_order for update;
 if not found or o.environment is distinct from p_environment or o.merchant_order_id is distinct from p_merchant or o.user_id is distinct from p_customer or o.amount is distinct from p_amount or p_currency is distinct from 'INR' or nullif(p_provider_order,'') is null or (o.cashfree_order_id is not null and o.cashfree_order_id<>p_provider_order) then raise exception 'Payment verification mismatch'; end if;
 if p_provider_status is null or p_provider_status not in ('ACTIVE','PAID','EXPIRED','TERMINATED','TERMINATION_REQUESTED') then raise exception 'Invalid provider status'; end if;
 if p_payment_status is not null and p_payment_status not in ('SUCCESS','PENDING','FAILED','USER_DROPPED','VOID','CANCELLED','NOT_ATTEMPTED') then raise exception 'Invalid payment status'; end if;
 if p_payment_status='SUCCESS' and (p_provider_status<>'PAID' or nullif(p_payment,'') is null) then raise exception 'Unconfirmed payment'; end if;
 if nullif(p_payment,'') is not null then
 select * into prior from public.payments where environment=p_environment and cashfree_payment_id=p_payment;
 if found and prior.order_id<>o.id then raise exception 'Payment belongs to another order'; end if;
 insert into public.payments(order_id,environment,cashfree_payment_id,status,amount,currency) values(o.id,o.environment,p_payment,p_payment_status,p_amount,p_currency)
 on conflict(environment,cashfree_payment_id) do update set status=case when public.payments.status='SUCCESS' then 'SUCCESS' else excluded.status end,updated_at=now() where public.payments.order_id=excluded.order_id;
 if not found then raise exception 'Payment belongs to another order'; end if;
 end if;
 target:=case when p_provider_status='PAID' and p_payment_status='SUCCESS' then 'paid' when p_provider_status in ('EXPIRED','TERMINATED') then 'cancelled' when p_payment_status='FAILED' then 'failed' when p_payment_status in ('USER_DROPPED','CANCELLED','VOID') then 'cancelled' else 'pending' end;
 if o.status in ('paid','refunded') then target:=o.status; end if;
 update public.orders set status=target,cashfree_order_id=p_provider_order,updated_at=now(),checked_at=now(),paid_at=case when target='paid' then coalesce(paid_at,now()) else paid_at end where id=o.id;
 if target='paid' then insert into public.purchases(user_id,note_slug,environment,order_id) values(o.user_id,o.note_slug,o.environment,o.id) on conflict(user_id,note_slug,environment) do nothing; end if;
 insert into public.payment_events(order_id,environment,event_key,status) values(o.id,o.environment,p_event,target) on conflict(environment,event_key) do nothing;
 return target;
end $$;

-- Browser status polling only. Signed webhooks always reconcile without this claim.
create function public.claim_payment_check(p_order uuid) returns boolean language sql security definer set search_path='' as $$
 with claimed as (update public.orders set checked_at=now() where id=p_order and (checked_at is null or checked_at<now()-interval '5 seconds') returning id) select exists(select 1 from claimed)
$$;
-- Safe library metadata remains readable if a purchased note is later unpublished.
create function public.my_payment_library(p_environment text)
returns table(note_slug text,title text,cover_path text,amount numeric,purchased_at timestamptz)
language sql stable security definer set search_path='' as $$
 select p.note_slug,o.note_title,n.cover_path,o.amount,p.purchased_at from public.purchases p join public.orders o on o.id=p.order_id join public.notes n on n.slug=p.note_slug
 where p.user_id=(select auth.uid()) and p.environment=p_environment and o.status='paid' order by p.purchased_at desc
$$;
-- Aggregate inside PostgreSQL so REST pagination cannot truncate revenue.
create function public.payment_admin_report(p_environment text) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if not public.is_admin() then raise exception 'Admin required' using errcode='42501'; end if;
 select jsonb_build_object('revenue',coalesce(sum(amount) filter(where status='paid'),0),'paid',count(*) filter(where status='paid'),'pending',count(*) filter(where status in ('created','pending')),'failed',count(*) filter(where status='failed'),'customers',count(distinct user_id) filter(where status='paid'),'average',coalesce(avg(amount) filter(where status='paid'),0),
 'products',(select count(*) from public.purchases p join public.orders po on po.id=p.order_id where p.environment=p_environment and po.status='paid'),
 'notes',coalesce((select jsonb_agg(x) from (select note_slug,max(note_title) title,count(*) quantity,sum(amount) revenue from public.orders where environment=p_environment and status='paid' group by note_slug order by sum(amount) desc limit 50) x),'[]'::jsonb),
 'daily',coalesce((select jsonb_agg(x) from (select (paid_at at time zone 'Asia/Kolkata')::date as day,sum(amount) revenue from public.orders where environment=p_environment and status='paid' and paid_at>now()-interval '90 days' group by 1 order by 1) x),'[]'::jsonb)) into result from public.orders where environment=p_environment;
 return result;
end $$;
create function public.payment_customers(p_environment text,p_offset integer default 0)
returns table(user_id uuid,email text,name text,first_purchase timestamptz,last_purchase timestamptz,purchases bigint,spend numeric)
language plpgsql stable security definer set search_path='' as $$
begin
 if not public.is_admin() then raise exception 'Admin required' using errcode='42501'; end if;
 return query select o.user_id,(array_agg(o.customer_email order by o.paid_at desc))[1],(array_agg(o.customer_name order by o.paid_at desc))[1],min(o.paid_at),max(o.paid_at),count(*),sum(o.amount) from public.orders o where o.environment=p_environment and o.status='paid' group by o.user_id order by max(o.paid_at) desc limit 50 offset greatest(0,p_offset);
end $$;
revoke all on function public.reserve_payment_order(uuid,text,text,text,text),public.record_verified_payment(uuid,text,text,text,uuid,numeric,text,text,text,text,text),public.claim_payment_check(uuid) from public,anon,authenticated;
grant execute on function public.reserve_payment_order(uuid,text,text,text,text),public.record_verified_payment(uuid,text,text,text,uuid,numeric,text,text,text,text,text),public.claim_payment_check(uuid) to service_role;
revoke all on function public.my_payment_library(text),public.payment_admin_report(text),public.payment_customers(text,integer) from public,anon;
grant execute on function public.my_payment_library(text),public.payment_admin_report(text),public.payment_customers(text,integer) to authenticated;
commit;
```
