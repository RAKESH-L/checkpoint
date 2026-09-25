# Cashfree sandbox implementation — local review

Payment changes have not been committed, pushed, deployed, or applied to Supabase. The existing production branding/legal release remains unchanged.

## Readiness and remaining blockers

The local payment implementation and isolated tests are available for review. This is **not a claim of a completed real customer payment flow**.

- CASHFREE_APP_ID and CASHFREE_SECRET_KEY are configured locally; their values were never printed.
- CASHFREE_ENV is sandbox.
- SUPABASE_SERVICE_ROLE_KEY was absent at the last configuration check. Add it privately to the server environment, never chat or NEXT_PUBLIC variables.
- Review and separately approve migration 006 before applying it to an intended test database. No remote migration has been applied.
- Configure CASHFREE_SITE_URL to an explicitly approved, publicly reachable HTTPS test origin. Bare localhost is deliberately not enabled by this configuration.
- Obtain Cashfree domain approval and register the signed payment webhook for that test origin.
- Use a normal existing Supabase test user for the manual flow. This work does not add public registration.
- Real hosted success/failure, provider-to-application webhook delivery, and production-backed library/admin verification remain manual integration checks after those prerequisites.
- Refund automation is intentionally deferred. The schema reserves refunded status; no refund API/button is enabled.

## Architecture

The note detail page receives safe server-loaded checkout context. Configured sandbox checkout has a TEST PAYMENT label. Logged-out buyers return to the exact note after login through a strict relative-path allowlist. Existing disabled environments retain Coming Soon.

The checkout modal collects only an Indian mobile number. It is validated on both client and server, sent to Cashfree, and not stored in Checkpoint. Authenticated email and optional display name are stored as order snapshots. No card/CVV/OTP/bank credentials are collected by Checkpoint.

POST /api/payments/cashfree/create-order authenticates the user, enforces the configured same origin and JSON/body limits, rejects extra fields such as browser price, checks entitlement and calls a service-only reservation RPC. The transaction reads the published note and discounted_price, rejects missing private PDFs and prices below INR 1.00, and snapshots price/title. An advisory user lock serializes reservation. Existing unexpired provider orders are reused for failed attempts; this avoids simultaneously payable duplicate orders. A new order is available after the fixed 30-minute expiry. Ten new orders per user/environment/hour limit order creation. The five-second cooldown is used only for browser status polling; signed webhooks always reconcile immediately.

The backend uses native fetch, a 12-second provider timeout, no-store requests and redirect rejection. Cashfree Create Order receives a UUID idempotency key. The exact persisted 30-minute expires_at timestamp is explicitly sent as order_expiry_time, without truncating precision. The response contains only merchant order ID, payment_session_id and environment; already-owned/paid cases return a safe navigation instruction. Provider identifiers are stored, but payment_session_id is not retained in the database.

Official Cashfree JS v3 is loaded from https://sdk.cashfree.com/js/v3/cashfree.js using Next Script. Cashfree({mode:'sandbox'}).checkout receives paymentSessionId and redirectTarget:'_self'. Payment secrets remain in server-only modules.

## API version and verification

API version: **2026-01-01**, centralized in src/lib/payments/config.ts. The current API reference advertises this version, although the hosted-checkout guide and optional skills still show 2025-01-01 examples. The actual configured sandbox API accepted 2026-01-01 in the separate smoke test.

Sandbox base URL: https://sandbox.cashfree.com/pg.

Sources: [Create Order](https://www.cashfree.com/docs/api-reference/payments/latest/orders/create-order), [Get Order](https://www.cashfree.com/docs/api-reference/payments/latest/orders/get-order), [Get payments](https://www.cashfree.com/docs/api-reference/payments/latest/payments/get-payments-for-an-order), [Hosted web checkout](https://www.cashfree.com/docs/payments/online/web/redirect).

### Checkout price presentation and cart metadata

The Checkpoint Secure checkout modal displays the server-loaded note title, original price when it is greater than the discounted price, the calculated discount, total payable, and the optional percentage saved. Equal-price notes show only Total Payable. These are presentation values; the browser submits only the note slug and phone, and Cashfree `order_amount` remains the database-reserved discounted amount.

The pinned Cashfree Create Order API version `2026-01-01` supports `cart_details`. Checkpoint sends only:

- `cart_details.cart_name`: `Checkpoint`
- `cart_details.cart_items[].item_id`: the server-snapshotted note slug
- `cart_details.cart_items[].item_name`: the server-snapshotted note title
- `cart_details.cart_items[].item_discounted_unit_price`: the server-reserved discounted amount
- `cart_details.cart_items[].item_currency`: `INR`
- `cart_details.cart_items[].item_quantity`: `1`

The cart item price and quantity multiply to the same value as `order_amount`. No trusted original-price snapshot exists on the payment order, so `item_original_unit_price` is intentionally omitted. No private PDF path, payment secret, browser price, customer-sensitive metadata, or unsupported discount fields are sent. Cashfree Hosted Checkout does not provide a documented guarantee that it will render Checkpoint's custom original-price/discount breakdown from this metadata; the custom breakdown is therefore shown in Checkpoint's modal, while Cashfree continues to display its own payable amount.

Cashfree branding is configured manually in Merchant Dashboard under **Visual Customisation / Header**:

- Brand name: `Checkpoint`
- Logo: Checkpoint official logo

Cashfree may require approval for the branding change. No branding is hardcoded into the payment payload, uploaded remotely, or changed by this project.

Return URL is CASHFREE_SITE_URL/payment/status?order_id=<server-created-merchant-ID>. No client success flag is trusted. The authenticated status endpoint checks order ownership (or admin), reads Cashfree order/payment status, validates merchant/provider/customer IDs, amount in exact minor units and INR, then invokes the atomic fulfillment RPC. A provider PAID state without a matching successful payment does not unlock content.

POST /api/payments/cashfree/webhook reads bounded raw bytes before parsing. It verifies:

`Base64(HMAC-SHA256(CASHFREE_SECRET_KEY, x-webhook-timestamp + raw-body))`

Signature comparison is timing-safe. Missing/malformed signatures are rejected. Legitimate delayed retries are permitted; replay safety is enforced in the database. Signed payloads trigger an independent authoritative provider fetch. Raw payloads and payment instruments are not persisted or logged.

The endpoint acknowledges only after durable reconciliation. Transient provider/database failures return an error so Cashfree can retry. Only payment success/failure/user-dropped event types are handled. Test payloads without a matching Checkpoint order cannot grant access.

Sources: [signature verification](https://www.cashfree.com/docs/payments/online/webhooks/signature-verification), [webhook overview](https://www.cashfree.com/docs/payments/online/webhooks/overview).

## Database and security review

Migration: **supabase/migrations/006_cashfree_payments.sql**. Historical migrations 001–005 are unchanged. Full SQL is included below.

| Table          | Purpose / constraints                                                                                                                                                                   |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| orders         | UUID primary key; unique merchant ID and environment/provider ID; auth.users FK; notes.slug FK; historical INR amount >= 1.00; constrained lifecycle status; email/name/title snapshots |
| payments       | Unique environment/provider payment ID, order FK, constrained provider status, safe amount/currency only                                                                                |
| purchases      | Unique user/note/environment entitlement and unique order; composite order FK prevents mismatched user/note/environment                                                                 |
| payment_events | Unique (environment, event_key), composite order/environment FK, nonblank key, constrained internal status and timestamp; no raw payload                                                |

Indexes cover customer/environment order history, reporting status/time and payment-to-order lookup. Payment history prevents deleting a referenced note/account. Unpublish a sold note instead of deleting it. Slug edits cascade through orders and purchases. Library access remains valid after unpublishing.

All four tables have RLS. Authenticated customers can SELECT their own orders/payments/purchases; admins can read all. Payment events are admin-readable only. Neither customers nor admins using the browser Supabase client can directly insert/update/delete payment records or invoke privileged payment-write RPCs.

RPCs:

- reserve_payment_order: service-role only; authoritative price/publication/PDF checks, lock, rate cap and idempotent order reservation. Returns a JSON object.
- record_verified_payment: service-role only; locks the order, verifies bindings/amount/currency, upserts payment, updates monotonic order status, and inserts entitlement/event atomically. Duplicate callbacks cannot duplicate entitlement or paid revenue. Paid/refunded orders cannot be downgraded by stale failures.
- claim_payment_check: service-role only; durable per-order cooldown.
- my_payment_library: authenticated; filters by auth.uid and environment, returns safe owned metadata without pdf_path.
- payment_admin_report / payment_customers: authenticated EXECUTE, but explicit is_admin() verification inside each function.

All SECURITY DEFINER functions pin search_path to an empty value and qualify application/auth objects. Default PUBLIC execution is revoked. New tables do not add permissions to public.notes or storage.objects. notes-pdfs remains private. Service-role credentials are used only in server-only code for payment writes and authorized URL signing.

Sandbox/production rows, entitlements and reports are separated by environment. Test purchases do not grant production ownership. API configuration fails closed if missing or invalid. Production additionally requires CASHFREE_PRODUCTION_ENABLED=true.

## Library and admin

My Library requires authentication and queries purchase entitlements, not public note prices. It shows cover, historical title, price paid, purchase date and Open/Download links.

GET /api/library/[note]/download authenticates the caller, checks an owned purchase whose order is paid in the current environment (or existing admin access), privately resolves the PDF path, and redirects to a 180-second signed Storage URL. Responses are private/no-store with no-referrer. No permanent signed URL is stored. Authorized signed URLs necessarily contain a short-lived capability; keep them private until expiry.

Orders is admin-only with status filter, search by merchant/provider-order reference, email or note, and pagination. It displays payment references and created/paid dates. Customers aggregates paid orders, first/last purchase, count and total spend, with paginated results. Analytics uses PostgreSQL aggregates rather than a truncated REST rowset: revenue, paid/pending/failed counts, paying customers, products sold, average order value, top 50 notes and daily revenue for the last 90 days (IST). The dashboard shows compact real metrics. Sandbox screens clearly label TEST DATA; empty results never invent sales.

## Packages

No application dependency was added. Existing Next, Supabase, Node crypto/fetch, PGlite and Playwright are used. The optional official @cashfreepayments/agent-skills CLI was downloaded through npx into an isolated ignored .cashfree-reference folder. Its outdated examples were checked against current official docs. No credential submission or telemetry was performed.

## Environment variable names

Existing: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, NEXT_PUBLIC_SITE_URL; optional existing NEXT_PUBLIC_CONTACT_EMAIL remains unchanged.

Server-only: CASHFREE_APP_ID, CASHFREE_SECRET_KEY, CASHFREE_ENV, CASHFREE_SITE_URL, SUPABASE_SERVICE_ROLE_KEY, CASHFREE_PRODUCTION_ENABLED.

.env.example contains placeholders only. .env.local remains ignored. No Vercel variables were changed.

## Cashfree Test dashboard setup

1. Switch the Merchant Dashboard to Test.
2. For domain whitelisting, follow [Cashfree's domain guide](https://www.cashfree.com/docs/payments/online/go-live/whitelist) for the exact HTTPS test domain. Do not assume approval of the production domain covers another preview/tunnel origin.
3. In Payment Gateway > Developers, choose Add Webhook Endpoint. Enter https://<approved-test-origin>/api/payments/cashfree/webhook.
4. Choose webhook version 2025-01-01 (the documented webhook version; independent of REST API 2026-01-01).
5. Test the endpoint and subscribe to Success Payment, Failed Payment and User Dropped Payment. Use signed events for an actual Checkpoint-created sandbox order to verify fulfillment. Never disable signature verification to accept a dashboard test payload.
6. The backend supplies return_url and notify_url when it creates each order; use the same configured HTTPS origin.

Source: [Configure webhook endpoints](https://www.cashfree.com/docs/payments/online/webhooks/configure).

For local development, use a separately approved HTTPS preview deployment or tunnel forwarding to the local server. Browse that HTTPS origin too, because the create-order Origin check deliberately matches CASHFREE_SITE_URL. Configure Supabase Auth URLs appropriately for the test origin if the auth flow requires it. A tunnel exposes the application endpoint, not environment files; do not forward a debug/file server. No tunnel or preview was deployed in this task.

## Manual sandbox test plan

After the prerequisites above, sign in as an existing normal test user, open a published note with a private PDF, and click Buy Now. Confirm TEST PAYMENT and the database price. Enter a test phone number, continue to hosted Cashfree, and use only the current [official Sandbox Test Data](https://www.cashfree.com/docs/api-reference/payments/data-to-test-integration).

Where UPI Collect is offered in hosted checkout, Cashfree documents testsuccess@gocash, testfailure@gocash and testuserdropped@gocash. If that method is not offered for the device/account, choose an available test card or TEST Bank using that official page. Do not put test credentials into Checkpoint fields.

After a successful test: return to payment/status, refresh if pending, verify My Library contains exactly one note, and open/download its private PDF. Reload status and resend the signed event through Cashfree logs; entitlement/revenue must remain single. Sign in as a second customer and verify no access. As admin, verify Orders, Customers, Analytics and dashboard totals in sandbox.

Repeat with separate orders/users/notes for failure, cancellation and delayed/pending outcomes. They must not grant access. Never pay again while a successful attempt is pending confirmation. Check duplicate-click behavior. Revisit an owned note and confirm My Library replaces Buy Now.

The separate script `node --env-file=.env.local scripts/check-cashfree-sandbox.mjs` checks account methods and creates one unpaid provider-only test order. It is not an application end-to-end test. The observed run returned ACTIVE, a payment session and a matching server-fetched INR 25 order; no charge occurred.

## Original implementation validation

For the final schema-hardening results, see payment-schema-hardening.md. The following numbers describe the prior baseline run.

- Lint and TypeScript: passed.
- Production build: passed locally.
- Unit tests: 18 passed.
- Isolated database tests: 22 passed, including category permissions and private PDF protections.
- Preview/upload/checkout browser suite: 30 passed, 0 failed/skipped in 31.5 seconds.
- Focused payment/carousel rerun: 8 passed in 8.5 seconds.
- Secret scan: 274 files including 43 browser artifacts; zero matches for configured secret values and no server secret names in client artifacts. The missing service-role value cannot itself be scanned; server-only boundaries and client-name checks cover its intended path.
- git diff --check: passed (Git only emitted normal LF/CRLF notices).
- Full real hosted checkout and signed provider delivery remain blocked by the prerequisites above; they are not claimed as passed.

See preview-suite-diagnosis.md for the interrupted-run investigation.

## Future production launch

Obtain Cashfree activation and review the complete manual sandbox flow first. Review policies/support/refund handling for real sales. Separately approve database application and deployment. Configure actual production credentials, CASHFREE_ENV=production, the approved production HTTPS CASHFREE_SITE_URL and CASHFREE_PRODUCTION_ENABLED=true. Register the production webhook/domain, verify auth URLs, retest access protection, and perform a separately authorized live transaction. Sandbox records remain isolated. Refund/dispute automation and operational reconciliation/alerts remain follow-up work.

## Full migration SQL

The following is the complete unexecuted migration for review:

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

## Exact file inventory

Created:

- `.env.example`
- `docs/cashfree-sandbox-review.md`
- `docs/preview-suite-diagnosis.md`
- `scripts/check-cashfree-sandbox.mjs`
- `scripts/check-payment-secrets.mjs`
- `src/app/admin/analytics/page.tsx`
- `src/app/admin/customers/page.tsx`
- `src/app/admin/orders/page.tsx`
- `src/app/api/library/[note]/download/route.ts`
- `src/app/api/payments/cashfree/create-order/route.ts`
- `src/app/api/payments/cashfree/status/route.ts`
- `src/app/api/payments/cashfree/webhook/route.ts`
- `src/app/payment/status/page.tsx`
- `src/components/admin/payment-metrics.tsx`
- `src/components/payments/checkout-button.tsx`
- `src/components/payments/payment-status.tsx`
- `src/lib/payments/config.ts`
- `src/lib/payments/http.ts`
- `src/lib/payments/provider.ts`
- `src/lib/payments/queries.ts`
- `src/lib/payments/service.ts`
- `src/lib/payments/signature.ts`
- `src/lib/payments/validation.ts`
- `src/utils/supabase/service.ts`
- `supabase/migrations/006_cashfree_payments.sql`
- `tests/browser/payment-protection.spec.ts`
- `tests/payment-routes.test.mjs`
- `tests/payments-db.test.mjs`
- `tests/payments.test.mjs`
- `tests/previews/payments.spec.ts`

Modified:

- `.gitignore`
- `.vercelignore`
- `package.json`
- `src/app/admin/page.tsx`
- `src/app/admin/settings/page.tsx`
- `src/app/library/page.tsx`
- `src/app/login/actions.ts`
- `src/app/login/page.tsx`
- `src/app/notes/[slug]/page.tsx`
- `src/components/admin/sidebar.tsx`
- `src/components/auth/login-form.tsx`
- `src/components/notes/preview-carousel.tsx`
- `src/components/notes/purchase-button.tsx`
- `src/lib/storage.ts`
- `src/proxy.ts`
- `tests/preview-harness/browser.tsx`
- `tests/preview-harness/server.mjs`
- `tests/preview.config.ts`
- `tests/previews/previews.spec.ts`

Final marketplace browser verification: 11 passed, 0 failed, 1 intentional duplicate-viewport skip in 37.1 seconds. These tests exercised the local build, not production payment processing.

Final secret scan: 276 files and 43 browser artifacts; zero leaks.
