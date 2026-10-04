# Creator earnings and PG + Payouts: Phase 2

## Baseline and scope

The isolated workspace is `New-stories/creator-payouts-pg`, branch
`feature/creator-payouts-pg`. Remote main was freshly verified before cloning at
`95ccc2fc8654b2a892b235d6da1652ebdb388dbb`; the branch started at exactly that SHA.
The stable `checkpoint` workspace was not used as the baseline or modified.

Fresh main's highest migration was `008_creator_marketplace.sql`. It contains
creator applications/profiles, immutable note ownership, creator dashboard,
admin creator and note moderation. Existing PG reconciliation is in
`src/lib/payments/service.ts`, provider/config/webhook modules in
`src/lib/payments`, and callbacks under `src/app/api/payments`. Migration 006's
`record_verified_payment` locks and verifies the order, records payment,
marks it paid, and creates its purchase. Existing entitlement and private-PDF
code is unchanged. Migration 009 adds an AFTER paid-order trigger to that
transaction; it does not replace payment verification.

## Data and financial rules

`009_creator_payouts_pg.sql` adds:

- `creator_payout_profiles`: current method preference.
- `creator_payout_terms`: immutable acceptance per method and terms version.
- `creator_beneficiaries`: versioned Sandbox references and masked destinations.
- `creator_earnings`: unique order obligation, original successful payment ID,
  original gross/creator/platform minor units, commission/version/timestamp snapshot.
- `creator_payouts`: one reservation per earning, deterministic transfer reference,
  immutable method/destination/amount snapshots and reconciliation flag.
- `creator_financial_adjustments`: append-only, idempotent gross refund/reversal events.
- `creator_financial_events`: policy, reconciliation, destination and transfer audit.

Migration 010 extends site settings and earning snapshots with fixed/percentage mode
and fixed commission in integer paise. Admin enters rupees or normal percentages;
the server converts percentages to basis points. See [migration 010 review](migration-010-review.md)
before applying it to Preview. Settings also hold a generated policy version and
nullable hold seconds. There are **no commission or hold defaults**.
Unconfigured verified sales become `calculation_pending`; customer purchases remain
valid. Historical verified creator sales are imported pending explicit policy review.
An admin must supply a reason to calculate a previously uncalculated obligation.
Calculated history is never recomputed when policy changes.

Percentage platform minor units are floor(gross × commission basis points / 10000).
Fixed platform minor units are min(gross, snapshotted fixed commission); the creator
receives the remainder. Refunds retain original sale values. Remaining shares use
the original commission and cumulative refunded gross, making rounding independent
of event arrival order. A refund for another payment attempt does not reduce this
sale. Adjustments cannot exceed original gross. Completed transfers retain their
amount and destination; subsequent refunds create a reconciliation obligation and
block further payouts for that creator. Negative transfers are never created.

Easy Split requires its own current terms acceptance, records earnings, and remains
held with no provider integration or fallback. Suspension also retains obligations.
Terms acceptance is recorded by the creator's authenticated identity, never a form
creator ID. Product terms require legal/business review before any future launch.

## States, reservation and uncertainty

Earnings use `calculation_pending`, `held`, `reserved`, `paid`, `cancelled`, and
`reconciliation_required`. Availability is derived by an eligibility RPC rather
than trusting a stale stored flag. It checks Sandbox environment, current method
and terms, creator approval, beneficiary verification, hold policy/time, refunds,
manual holds, existing reservation and creator reconciliation obligations.

Payouts use `reserved → submitting → processing → succeeded`, with `failed`,
`unknown`, `reversed`, and `reconciliation_required` branches. PostgreSQL locks the
order, earning, and creator payout profile before reservation. Unique earning and
transfer-reference constraints prevent duplicates. A separate atomic claim allows
only one worker to make the transfer request. Method changes affect unreserved
work; reserved transfers keep their snapshot. Destination changes are blocked while
an active or uncertain payout exists. Historical beneficiary rows remain intact.

Timeouts or ambiguous responses do not retry. The payout becomes unknown; process
death after claiming leaves a submitting record that also cannot be reclaimed.
Admin reconciliation queries the deterministic transfer reference. Even a provider
not-found response does not automatically authorize resubmission. Financial review
flags are deliberately sticky: this story does not provide a blind flag-clearing,
debt write-off, retry, or re-payment operation. A separately reviewed settlement
operation is needed to release such obligations after evidence-based resolution.

Refunds lock the same order as reservation. If already reserved, submission is
blocked; if submitted/unknown/paid, immutable history remains and reconciliation is
required. A concurrent external refund after submission cannot unsend a transfer.
Before admin submission, the server refreshes PG payment and refund evidence.
Signed refund notifications reconcile the original verified payment before refunds,
so a refund notification may precede the original payment notification safely.

Provider events are idempotent and cannot regress success to processing/failure.
Reversal is terminal. Only Cashfree `SUCCESS` with `COMPLETED` becomes paid;
`SUCCESS` with `SENT_TO_BENEFICIARY` remains processing. Unknown status values fail
closed into internal review. Internal unknown/reconciliation labels are not claims
about Cashfree's status vocabulary.

## Security and runtime boundaries

All money mutations use restricted SECURITY DEFINER RPCs with an empty search path.
Browser roles can read their own financial records (or admin records), not directly
write ledger, transfer or provider fields. Admin and creator actions recheck auth.
Amounts, recipients, commission and provider statuses are not browser inputs.
Bank details are sent server-to-server during onboarding; only masked last four
characters and provider references are stored locally. Raw provider payloads and
credentials are not logged.

The provider base URL is hard-coded to Cashfree Sandbox. Runtime execution requires
Sandbox PG and Payouts modes, an explicit enabled flag, required credentials,
non-Production Vercel environment, and an exact HTTPS match between the Supabase URL
and the explicit Preview project reference. Production payout requests are unsupported.
The SQL reservation itself also rejects Production earnings. No scheduler sends
held balances automatically; Sandbox initiation is an explicit admin action.

`CASHFREE_PAYOUTS_ENABLED` controls outgoing transfer execution only. Beneficiary onboarding and verification do not require that flag. Signed webhooks and read-only transfer status reconciliation remain
functional when it is false, provided the independent environment, credentials,
Preview isolation and authorization checks pass. Disabling execution does not relax
signature verification or financial state-transition rules.

## Configuration names

New names: `CHECKPOINT_PREVIEW_SUPABASE_REF`, `CASHFREE_PAYOUTS_ENV`,
`CASHFREE_PAYOUTS_ENABLED`, `CASHFREE_PAYOUTS_CLIENT_ID`,
`CASHFREE_PAYOUTS_CLIENT_SECRET`, and optional
`CASHFREE_PAYOUTS_PUBLIC_KEY` for dynamic-IP RSA request signing.

Existing dependencies: `NEXT_PUBLIC_SUPABASE_URL`,
`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`,
`CASHFREE_ENV`, `CASHFREE_APP_ID`, `CASHFREE_SECRET_KEY`, `CASHFREE_SITE_URL`,
`CASHFREE_PRODUCTION_ENABLED`, and Vercel's `VERCEL_ENV`.

Payout client credentials are separate from PG credentials. Webhook verification
uses the oldest active Payouts client secret. Configure the oldest active Sandbox
credential pair as the Payouts client ID/secret; no independent webhook secret is required.
Never put secrets in NEXT_PUBLIC variables, commits, screenshots or reports.
`node scripts/check-payout-config.mjs` reports names/presence and gates only.

## Official documentation reviewed

- [Standard transfer V2](https://www.cashfree.com/docs/api-reference/payouts/v2/transfers-v2/standard-transfer-v2)
- [Get transfer status V2](https://www.cashfree.com/docs/api-reference/payouts/v2/transfers-v2/get-transfer-status-v2)
- [Create beneficiary V2](https://www.cashfree.com/docs/api-reference/payouts/v2/beneficiary-v2/create-beneficiary-v2)
- [Payout webhooks](https://www.cashfree.com/docs/api-reference/payouts/v2/webhooks/webhooks-v2)
- [Payout lifecycle](https://www.cashfree.com/docs/payouts/payouts/make-payouts/lifecycle)
- [Request signatures](https://www.cashfree.com/docs/payouts/payouts/integrations/payouts-2fa)
- [PG refunds](https://www.cashfree.com/docs/api-reference/payments/latest/refunds/get-all-refunds-for-an-order)
- [Refund webhooks](https://www.cashfree.com/docs/api-reference/payments/latest/refunds/webhooks)

The client uses V2 API version `2024-01-01`, client headers, banktransfer, and a
minimum INR 1 transfer. References contain only permitted characters and fit length
limits. Webhook signatures authenticate timestamp plus the exact raw request body.
Provider statuses/fields remain subject to real Sandbox contract verification.

## Validation and remaining Preview gates

Local validation on 2026-09-30: full unit suite 66 passed; full database suite 79
passed before adding the historical-backfill regression; the updated payout-only
unit/SQL run passed all 26 tests including that regression. Build, type checking,
lint and diff whitespace checks passed. Component browser suite: 79 passed and one
existing tablet-only case skipped. Protected-route browser checks: 8 passed on
desktop/mobile after building with non-secret public Supabase fixture values.
Secret audit inspected 364 files and 51 client
artifacts with no server-secret variable references; no real credentials were
present in that audit process, so it is not a credential-value scan of remote secrets.

The branch-specific Preview has Sandbox mode, execution disabled, and the supplied
Preview database reference configured. Its Supabase URL exactly matches that
reference. The stable workspace and all Production systems remain untouched.
Migration 009 has **not** been applied remotely: no authenticated Supabase browser
or CLI session was available. Deployment alone does not establish database readiness.
Payout client ID and client secret remain unconfigured. Existing
Vercel secret variables are not downloaded by `env pull`; local absence of the
Supabase service key does not mean it is missing from the remote Preview environment.

The unit suite covers environment gates, authorization, input tampering, provider
request/response mocks, timeout/restart safety, signatures, and authoritative refund
binding. SQL tests execute 001–009, verify RLS, entitlements, historical backfill,
policy snapshots, duplicate payment/reconciliation events, one reservation and one
mock provider call, method/destination changes, suspended creators, partial/full
refunds before/after/while uncertain, reversal, and reordered notifications.
Component browser tests exercise method terms, inactive Easy Split, bank input,
admin controls and responsive layouts. Protected-route tests check authentication
and unsigned callback rejection.

PGlite serializes SQL operations: Promise.all tests establish idempotent behavior
and worker orchestration, **not independent PostgreSQL-session lock contention**.
Real concurrent-session validation remains a required Preview gate. Real Cashfree
Sandbox end-to-end verification is **BLOCKED** until Sandbox account enablement,
Payouts credentials, webhook configuration and provider authorization are available.
No real Payouts request has been made during implementation.

Preview migration 009 must be applied only after checking the exact named
`checkpoint-preview` database and its existing 008 baseline. Do not run the fresh
bootstrap against an occupied database. Do not apply 009 to Production. Validate
two independent sessions reserving the same fixture, a single submission claim,
refund/reservation overlap, and payment/webhook overlap before enabling execution.
Use disposable synthetic fixtures and a mocked provider until Sandbox is authorized.

Remaining limitations: no Easy Split integration, automatic payout scheduler,
automatic debt settlement/retries, dispute or auto-refund feed integration. The
adjustment model supports payment reversal but trusted ingestion for those feeds is
a separate integration. Suspended creators' records remain readable by own-record
RLS and admins, while the Phase 1 creator UI continues to require approved status.
Admin lists show latest 100 rows; creator history latest 50; creator totals aggregate
in PostgreSQL without REST pagination truncation. Production launch requires its own
legal, accounting, policy, provider and operational review.

## Files

New application code is under `src/lib/payouts`, `src/app/creator/payouts`,
`src/app/admin/payouts`, `src/app/api/payouts`, and the two payout form components.
Navigation adds creator earnings and admin payouts links. Test additions are
`tests/payouts*.test.mjs`, `tests/helpers`, and payout browser/component cases.
The bootstrap source comparison normalizes Windows line endings; old migrations
and bootstrap SQL are unchanged. Environment examples and secret/config diagnostics
cover the new server-only names.
