# Migration 009 review — historical pre-application report

Current status: the owner subsequently confirmed 009 and 010 applied only to
checkpoint-preview. Do not rerun this migration there. The inventory below records
the original pre-application review; see [current Phase 2 status](creator-payouts-pg.md)
for later manual Sandbox results and the incident procedure. Applied SQL is unchanged.

Review date: 2026-09-30. Only permitted target: `checkpoint-preview`, reference
`xxmuayqfqnxewvkulsya`. No database migration, Production change, merge or payment
was performed. This report is not authorization to run the migration.

## Worktree and ignore rules

Review started clean on `feature/creator-payouts-pg` at
`824e54761520675c7af115cbadbd07fbb91331a1`. The requested
`git diff origin/main...HEAD --stat` showed 31 files, 3,145 insertions, 8 deletions.
`origin/main` remains the verified starting baseline
`95ccc2fc8654b2a892b235d6da1652ebdb388dbb`; no refresh/rebase is part of this review.

There is no committed `.gitignore` difference from main. The earlier removed line
was a redundant `.env*` appended by Vercel linking, after the existing exception.
Removing that duplicate preserved the intentional `.env.example` exception. The
original `.env*` remains at line 36, followed by `!.env.example`.
`git check-ignore` confirms `.env`, `.env.local`, `.env.preview.local`,
`.env.test.local`, `.env.production`, and `.env.production.local` are ignored.
No environment-file contents or secrets were displayed.

## Webhook correction

[Current official Payouts V2 documentation](https://www.cashfree.com/docs/api-reference/payouts/v2/webhooks/webhooks-v2)
uses the oldest active Payouts client secret with HMAC-SHA256 over timestamp
concatenated with the unchanged raw body, encoded as Base64. There is no separate
provider-issued webhook secret in this mechanism. The independent
`CASHFREE_PAYOUTS_WEBHOOK_SECRET` configuration requirement has been removed.
Use the oldest active Sandbox Payouts credential pair for the client ID/secret;
rotating only the API credential to a newer active pair would break verification.

The handler reads raw bytes using `limitedBody` before `JSON.parse`, checks
`x-webhook-signature` and `x-webhook-timestamp`, and compares digests in constant
time. Missing/malformed/tampered signatures are rejected. Signed
`LOW_BALANCE_ALERT` setup notifications are acknowledged without a ledger write.
Supported transfer payloads must match stored Sandbox reference, beneficiary,
amount and provider identity. Unsupported events remain rejected.

Raw-body hashes deduplicate deliveries in a unique event key. Row-locked state
transitions also handle semantically duplicate/reformatted events. Success cannot
regress to processing/failed; reversal is terminal. A failed record can accept later
verified completion or reversal evidence; failure is not treated as irrevocable
proof that no money moved. Delayed valid webhook retries are accepted without a
timestamp-age cutoff; database idempotency protects against replay effects.

Required new payout names: `CASHFREE_PAYOUTS_ENV`, `CASHFREE_PAYOUTS_ENABLED`,
`CASHFREE_PAYOUTS_CLIENT_ID`, `CASHFREE_PAYOUTS_CLIENT_SECRET`,
`CHECKPOINT_PREVIEW_SUPABASE_REF`. Optional: `CASHFREE_PAYOUTS_PUBLIC_KEY`.
Existing dependencies: `NEXT_PUBLIC_SUPABASE_URL`,
`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`,
`CASHFREE_ENV`, `CASHFREE_APP_ID`, `CASHFREE_SECRET_KEY`, `CASHFREE_SITE_URL`,
`CASHFREE_PRODUCTION_ENABLED`; Vercel supplies `VERCEL_ENV`.
No commission percentage or hold duration is inferred from environment variables.

## Complete migration object inventory

### A. Existing objects altered

- `public.site_settings`: adds three nullable columns with no populated defaults.
- `public.orders`: attaches one new AFTER trigger; no existing column, policy,
  privilege or row is rewritten.
- Existing functions, purchases, payments, notes and creator profiles are unchanged.

### B–C. Tables and columns

All new tables are in `public`. Every table has RLS enabled.

| Table                              | All columns                                                                                                                                                                                                                                                                                                                                                                                                   |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Existing `site_settings` additions | `creator_commission_bps integer`, `creator_policy_version uuid`, `creator_hold_seconds integer`                                                                                                                                                                                                                                                                                                               |
| `creator_payout_profiles`          | `creator_id uuid`, `payout_method text`, `updated_at timestamptz`                                                                                                                                                                                                                                                                                                                                             |
| `creator_payout_terms`             | `creator_id uuid`, `payout_method text`, `terms_version text`, `accepted boolean`, `accepted_at timestamptz`                                                                                                                                                                                                                                                                                                  |
| `creator_beneficiaries`            | `id uuid`, `creator_id uuid`, `environment text`, `provider_id text`, `masked_destination text`, `provider_status text`, `current_destination boolean`, `created_at timestamptz`, `updated_at timestamptz`                                                                                                                                                                                                    |
| `creator_earnings`                 | `id uuid`, `order_id uuid`, `creator_id uuid`, `note_slug text`, `environment text`, `gross_minor bigint`, `cashfree_payment_id text`, `creator_minor bigint`, `platform_minor bigint`, `commission_bps integer`, `policy_version uuid`, `calculated_at timestamptz`, `method_at_sale text`, `status text`, `hold_reason text`, `manual_hold boolean`, `created_at timestamptz`                               |
| `creator_payouts`                  | `id uuid`, `earning_id uuid`, `creator_id uuid`, `beneficiary_id uuid`, `beneficiary_reference text`, `payout_method text`, `environment text`, `amount_minor bigint`, `transfer_reference text`, `provider_transfer_id text`, `provider_status text`, `provider_code text`, `status text`, `reconciliation_required boolean`, `created_at timestamptz`, `updated_at timestamptz`, `completed_at timestamptz` |
| `creator_financial_adjustments`    | `id uuid`, `order_id uuid`, `environment text`, `provider_reference text`, `kind text`, `gross_minor bigint`, `created_at timestamptz`                                                                                                                                                                                                                                                                        |
| `creator_financial_events`         | `id bigint GENERATED ALWAYS AS IDENTITY`, `creator_id uuid`, `earning_id uuid`, `payout_id uuid`, `event_key text`, `kind text`, `actor uuid`, `details jsonb`, `created_at timestamptz`                                                                                                                                                                                                                      |

The identity column creates its associated sequence. Monetary values are integer
minor units. Null calculation fields represent an unknown share, not zero owed.

### D–E. Indexes and uniqueness

Two explicit partial UNIQUE indexes on beneficiaries:

- `creator_beneficiary_current(creator_id, environment)` WHERE current destination.
- `creator_beneficiary_pending(creator_id, environment)` WHERE status is
  NOT_SUBMITTED, UNKNOWN or INITIATED.

Constraint-backed indexes:

- Seven primary keys: profile `creator_id`; terms `(creator_id,payout_method,terms_version)`;
  each other table `id`.
- Beneficiaries: UNIQUE `provider_id`; UNIQUE `(id,creator_id)`.
- Earnings: UNIQUE `order_id`; UNIQUE `(id,creator_id)`.
- Payouts: UNIQUE `earning_id`, `transfer_reference`, and nullable `provider_transfer_id`.
- Adjustments: UNIQUE `(environment,provider_reference)`.
- Events: UNIQUE `event_key`.

Total: 18 new indexes (7 PK, 9 UNIQUE constraint indexes, 2 partial UNIQUE indexes).
No index is dropped. No additional non-unique lookup indexes are added.

### F. Foreign keys

- Profiles, terms, beneficiaries and earnings: `creator_id → creator_profiles(user_id)`.
- Earnings and adjustments: `order_id → orders(id)`.
- Payouts: `(earning_id,creator_id) → creator_earnings(id,creator_id)`;
  `(beneficiary_id,creator_id) → creator_beneficiaries(id,creator_id)`.
- Events: creator → creator_profiles; earning → creator_earnings; payout →
  creator_payouts; actor → `auth.users(id)`.

There are 12 FKs. Profile deletion is explicitly RESTRICT; other deletion actions
default to NO ACTION. No cascading deletion is introduced. The auth reference does
not alter auth schema, users, policies or triggers. `note_slug`, payment/provider
references and policy versions are snapshots, not additional FKs.

### G. Check constraints

- Settings: commission 0–10000 basis points; hold 0–31536000 seconds; NULL allowed.
- Profiles/terms: supported payout methods only; terms acceptance must be true.
- Beneficiaries: Sandbox only; masked destination `XXXX` plus four alphanumerics.
- Earnings: Sandbox/Production accounting environments; positive gross; commission
  range; enumerated financial states; calculation fields either all absent or all
  present, nonnegative and summing to gross (`earning_calculation_complete`).
- Payouts: PG + Payouts only, Sandbox only, at least 100 minor units; enumerated states.
- Adjustments: known environments, reference length 1–100, refund/payment_reversal
  kind, positive gross. Cumulative cap and duplicate-conflict checks are in the RPC.

Provider status columns are not CHECK-enumerated; trusted functions validate/map
them. Nullability and primary-key constraints apply in addition to these checks.

### H. RLS

Six `own_finances` SELECT policies allow `creator_id=auth.uid()` or `is_admin()`.
Adjustments have `own_adjustments`, allowing admins or the owner of the associated
earning. No INSERT/UPDATE/DELETE client policies exist. RLS is enabled, not forced:
the owner/SECURITY DEFINER functions and service BYPASSRLS are trusted boundaries.

### I. Functions/RPCs

All 15 use SECURITY DEFINER and `search_path=''`:

| Function                                                | Purpose / execution boundary                                           |
| ------------------------------------------------------- | ---------------------------------------------------------------------- |
| `save_payout_method(text,text,boolean)`                 | Authenticated, approved creator; identity from auth.uid; current terms |
| `set_creator_payout_policy(integer,integer)`            | Authenticated admin check; audited settings change                     |
| `reconcile_creator_calculation(uuid,text)`              | Authenticated admin check plus reason; pending calculations only       |
| `set_creator_earning_hold(uuid,boolean,text)`           | Authenticated admin check plus reason                                  |
| `creator_financial_summary(text)`                       | Authenticated; own totals                                              |
| `my_creator_earnings(text)`                             | Authenticated; own latest earnings                                     |
| `begin_creator_beneficiary(uuid,text)`                  | Service-only; eligibility/active-transfer checks                       |
| `record_creator_beneficiary(uuid,text)`                 | Service-only; destination version/status                               |
| `reserve_creator_payout(uuid)`                          | Service-only; atomic reservation                                       |
| `claim_creator_payout(uuid)`                            | Service-only; one submission claim                                     |
| `record_creator_transfer(text,text,text,text,text)`     | Service-only; idempotent provider evidence/state                       |
| `record_creator_adjustment(uuid,text,text,bigint,text)` | Service-only; append-only validated adjustment                         |
| `capture_creator_earning()`                             | Internal trigger function                                              |
| `creator_net_minor(uuid)`                               | Internal calculation helper                                            |
| `creator_payout_block_reason(uuid)`                     | Internal eligibility helper                                            |

### J. Trigger

`capture_creator_earning`: AFTER INSERT OR UPDATE OF status on orders, FOR EACH ROW.
Only a paid creator-owned order with a stored SUCCESS payment creates an earning.
Unique order ID makes repeated notifications harmless. No earning for creator_id NULL.

### K. Grants/revokes and other statements

All privileges on the seven tables are revoked from PUBLIC, anon, authenticated and
service_role, then SELECT is granted to authenticated and service_role. Mutations
are through definer RPCs. Six authenticated functions revoke PUBLIC/anon execution;
six service RPCs revoke PUBLIC/anon/authenticated execution before granting service.
Three internal helpers have PUBLIC/anon/authenticated execution revoked and no new
explicit client grant. Existing target default privileges must still be inspected.

The file wraps its work in BEGIN/COMMIT and sends `NOTIFY pgrst, 'reload schema'`.
Two INSERT...SELECT statements populate new earnings and audit rows for historical
paid/refunded creator orders with SUCCESS payments. They never update source rows.

## Destructive operations and preservation

No DROP TABLE, DROP COLUMN, TRUNCATE, DELETE statement, destructive existing-data
UPDATE, historical payment/purchase rewrite, storage-bucket change, or auth-schema
change occurs. The text `ON DELETE RESTRICT` is a protective FK action, not deletion.
UPDATE statements inside functions operate on new financial tables; the policy RPC
also updates only new settings and existing audit metadata when explicitly called.
Defining those functions does not execute their bodies during migration.

Existing notes, creator profiles, purchases, payments, entitlements, admin-managed
notes and private PDF access are preserved. Phase 1 moderation/auth/access code and
existing PG verification functions are not replaced. Historical earning shares stay
NULL until an explicit audited reconciliation; configuring policy alone never
retroactively calculates them. The new trigger does add work to future payment
transactions: an unexpected trigger error can abort the transaction. Missing policy
is handled safely, but this is not a general guarantee that any database failure
cannot delay entitlement creation.

## Authorization assessment

- Anonymous: no financial table reads or mutation RPCs.
- Ordinary users without creator financial history: zero rows; cannot select a
  creator payout method. Historical own records remain readable if a former/suspended
  creator's role changes; ownership RLS does not require current creator approval.
- Creators: own records only, no direct financial writes, no commission/provider/
  success control. Creator RPC identity comes from auth.uid; beneficiary server
  action derives user ID before calling the service-only RPC.
- Admin: all financial rows readable. App actions requireAdmin; admin RPCs also
  enforce is_admin. **Authenticated admins may call these RPCs directly via Supabase**.
  Strictly requiring all actions to originate in Next.js is not enforced. Such an
  additional boundary would require a separate service-only/admin-identity design.
- Service: SELECT and six explicit financial mutation RPCs; no direct DML on new
  tables. The project service key still has pre-existing broad privileges elsewhere
  and bypasses RLS; it is not a globally least-privileged new role.

## Concurrency

`reserve_creator_payout` locks the order, then earning, then creator payout profile;
rechecks existing payout and eligibility; inserts payout and changes earning state
inside the same transaction. UNIQUE earning_id and deterministic UNIQUE transfer
reference (`cpp_` + earning UUID without dashes) independently prohibit two payouts.

`claim_creator_payout` locks order/earning/profile/payout, re-reads the payout, and
only transitions reserved to submitting once. All later claims return NULL. The
application sends only after that committed claim. A crash/timeout cannot reset or
reclaim the transfer. Refunds acquire the same order lock, preventing stale reservation
amounts; submitted transfers receive review obligations rather than blind retries.

This establishes at-most-one application submission through these RPCs, rather than
an impossible cross-network exactly-once guarantee. PGlite tests cover two worker
calls, duplicate evidence and state ordering, but serialize statements. Independent
PostgreSQL-session contention testing remains pending; no claim of that test passing.

## Target and future application procedure — NOT EXECUTED

Freshly pulled feature-branch Preview configuration matches the expected reference
and URL `https://xxmuayqfqnxewvkulsya.supabase.co`; PG/Payouts modes are Sandbox and
payout execution is false. Only the non-secret project reference is reported.
No remote database session was opened, so remote project name, installed 008,
current catalog/default privileges and absence of 009 are not yet independently
verified. Configuration match alone is not a migration authorization or DB identity check.

After explicit authorization, the proposed action is:

1. Open the authenticated Supabase dashboard at
   `https://supabase.com/dashboard/project/xxmuayqfqnxewvkulsya`.
2. Verify the project is named checkpoint-preview, the full reference is exact,
   and it is the approved non-Production project. Recheck Vercel Preview configuration.
   Stop on any discrepancy; never choose a project by a remembered default link.
3. Verify migration 008's schema/functions exist, 009 objects do not, inspect role
   grants/default privileges and backfill row counts, and obtain a recoverable Preview
   backup. Check any migration history used by this project; do not assume a bootstrap
   deployment populated Supabase CLI migration history.
4. Open this project's SQL Editor and run **only the complete reviewed file**
   `supabase/migrations/009_creator_payouts_pg.sql`, including BEGIN/COMMIT. Do not run
   the fresh bootstrap, a bulk db push, or another pending migration.
5. Verify the catalog, seven RLS flags, privileges, historical obligation counts,
   unchanged payment/purchase counts and existing entitlement/PDF behavior; record
   application provenance. Keep execution disabled. Run independent-session fixture
   tests before considering any provider integration.

Read-only local target check (already executed):

```powershell
node scripts/check-payout-config.mjs .env.preview.local xxmuayqfqnxewvkulsya
```

It prints names/booleans only and now exits unsuccessfully if the explicit expected
reference or URL does not match. The migration SQL itself contains no project-ID
guard: target selection is a required external precondition, not an SQL guarantee.

## Recovery and risks

Validation for this review: 26 payout unit/SQL tests passed; after adding explicit
ordinary-user, seven-table RLS and service direct-DML assertions, all 17 payout SQL
tests passed again. Type checking, targeted ESLint and diff whitespace checks passed.
The explicit expected-reference mismatch check returned failure as intended.
Migration SQL and `.gitignore` have no changes from commit 824e547.

DDL/backfill is transactional: a pre-COMMIT failure rolls back the migration. After
COMMIT, application rollback alone leaves the new trigger and financial data in place.
Prefer a reviewed forward fix; keep payouts disabled, retain all ledger/audit rows,
and reconcile any sales created during an incident. Disabling the trigger requires
an approved repair plan and a later audited backfill. No destructive down migration
is provided. Restoring a database snapshot can lose intervening Preview writes and
must be coordinated, not used casually to erase financial history.

Additional risks: DDL locks and backfill duration on real data; FK restrictions on
deleting financial actors/orders; unknown target default ACLs; no live Sandbox
contract verification; sticky financial review flags require future settlement
operations; unsupported non-transfer webhook subscriptions are rejected; credential
rotation must retain the documented oldest-active-secret behavior. No policies or
credentials should be enabled merely because this review is complete.

Execution-gate correction: `CASHFREE_PAYOUTS_ENABLED` now gates outgoing transfers
only; beneficiary onboarding and verification do not require that flag. Authenticated webhook ingestion and provider status
queries use the separate reconciliation configuration check, retaining Sandbox,
credential, Preview database and non-Production requirements. Turning execution off
does not stop evidence processing for existing payouts. No new variable or migration
change was needed. Regression tests exercise disabled submission, valid/invalid and
duplicate signed events, read-only provider reconciliation, success and reversal
non-regression against the actual SQL RPCs in local PGlite.
