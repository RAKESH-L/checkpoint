# Phase 3: Production payout implementation, not activation

Baseline main: `67f0ed4ddc7b3798e7fb4703569adec3f8996b2b`. Work is isolated on
`feature/production-creator-payouts` in `New-stories/production-creator-payouts`.
No live keys, remote SQL, provider API calls, environment changes or Production deployment.

## Audit and safety design

The pre-implementation audit found Sandbox-only config/URLs, Vercel Production
rejection, Preview-only database identity, Sandbox query filters in service/admin/
beneficiary refresh/webhook/refund paths, Sandbox UI wording, and SQL environment
constraints plus eligibility/reservation functions that reject Production. Applied
009 and 010 remain byte-for-byte unchanged. PG checkout code is unchanged.

Runtime environment comes from trusted deployment configuration, never browser input.
Production requires all of: `VERCEL_ENV=production`, `CASHFREE_ENV=production`,
`CASHFREE_PAYOUTS_ENV=production`, `CHECKPOINT_PRODUCTION_SUPABASE_REF=tixeijvnvsmqsctecuac`,
and an exact HTTPS Supabase URL for that approved reference. Preview/development/local
accepts Sandbox only, with `CHECKPOINT_PREVIEW_SUPABASE_REF=xxmuayqfqnxewvkulsya` and its
matching HTTPS URL. Unknown deployment modes, custom hosts, userinfo, URL queries,
fragments and mismatched references fail closed. References are deliberately pinned;
a future database move requires reviewed code/config changes.

`CASHFREE_PAYOUTS_ENABLED` must equal `true` to submit a transfer. Missing/false blocks
submission; no default activation exists. Onboarding, status reads and signed callbacks
use independent configured-environment checks. PG's existing Production gate is not
changed to control creator payouts. Admin finance actions validate environment identity
even when they need no payout credentials. Creator screens expose no environment keys.

## Credentials and routing

Sandbox variables (never live credentials):

- `CASHFREE_PAYOUTS_CLIENT_ID`
- `CASHFREE_PAYOUTS_CLIENT_SECRET`
- Optional `CASHFREE_PAYOUTS_PUBLIC_KEY`

Production-only variables, with no Sandbox fallback:

- `CASHFREE_PAYOUTS_PRODUCTION_CLIENT_ID`
- `CASHFREE_PAYOUTS_PRODUCTION_CLIENT_SECRET`
- Optional `CASHFREE_PAYOUTS_PRODUCTION_PUBLIC_KEY`

Both use `CASHFREE_PAYOUTS_ENV`, `CASHFREE_PAYOUTS_ENABLED`, the matching database-ref
variable, `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and existing PG
configuration for authoritative payment/refund reads. Only the public Supabase URL/key
belong in browser configuration. Preview never reads the Production credential slots.
Opaque secret contents cannot be classified offline: an operator must never put a live
secret in the generic Sandbox slot. Vercel target scoping and allowlisted hosts are
independent safeguards; the code cannot authenticate the provenance of arbitrary text.

Provider hosts are fixed in code: `https://sandbox.cashfree.com/payout` and
`https://api.cashfree.com/payout`. Creation/status of beneficiaries and transfers all
use the validated environment. Transfer records must match it. Environment-bound v2
RPC wrappers check the database binding before financial transitions, not after claiming.
Stored references, bank masking, authorization, terms and unknown-response handling remain.

Cashfree V2 uses the same payload/signature mechanism for both environments; use the
respective account's oldest active client secret for timestamp+raw-body HMAC. Webhooks
filter the stored transfer by environment and verify amount/destination/provider ID.
Duplicate and terminal-state protections remain. Refund evidence uses the matching PG
environment and original earning payment ID. No independent webhook secret is introduced.

Official sources reviewed:

- [Create beneficiary V2](https://www.cashfree.com/docs/api-reference/payouts/v2/beneficiary-v2/create-beneficiary-v2)
- [Standard transfer V2](https://www.cashfree.com/docs/api-reference/payouts/v2/transfers-v2/standard-transfer-v2)
- [Webhook V2 signatures](https://www.cashfree.com/docs/api-reference/payouts/v2/webhooks/webhooks-v2)
- [Official SDK](https://github.com/cashfree/cashfree-payout-sdk-nodejs)

## Migration 011 review

Apply only under separate authorization, after 009 and 010, once per target.

- Replaces two environment CHECK constraints to permit Sandbox and Production.
- Adds `creator_payout_runtime(id,environment)` with a singleton row whose environment
  is initially NULL. RLS is enabled and all client/service table privileges revoked.
  Only the database owner may bind the environment after target verification.
- Adds a private environment helper and three service-only wrappers:
  `begin_creator_beneficiary_v2`, `reserve_creator_payout_v2`, `claim_creator_payout_v2`.
  They compare the trusted server environment with the database binding and record.
- Replaces five existing functions: beneficiary begin/status, eligibility, reservation
  and claim. Existing signatures/ACLs remain. Beneficiary selection uses earning
  environment, and status changes do not replace destinations in another environment.
- Unbound/mismatched database prevents onboarding, reservation and claim. Applying
  this migration alone does not activate anything. Existing evidence reconciliation
  remains available, including for previously submitted transfers.
- No financial amounts, commission snapshots, rows or historical references are
  rewritten/deleted. Existing RLS, uniqueness, locks, refund and commission functions
  remain intact. No new trigger, storage/auth changes or destructive down migration.
- All DDL is in one transaction and PostgREST is notified to reload its schema.

## Later manual steps — not executed

1. Review code/011; verify Preview identity, 009/010 baseline and recovery point.
2. Apply 011 to Preview only under separate authorization. After identity verification,
   the database owner binds the singleton with
   `update public.creator_payout_runtime set environment='sandbox' where id=1`.
   Record that operation. Never change a binding casually or clone Sandbox destinations
   into Production.
3. In Vercel Preview, use only Sandbox keys/modes and the Preview reference. Keep the
   execution flag false. Deploy Preview only when authorized and verify onboarding/
   signed callbacks. Any Sandbox transfer test requires separate execution approval.
4. Complete independent two-session PostgreSQL race validation, account controls,
   policy/hold, refund/incident and operational reviews before live activation.
5. For a separately approved Production rollout, verify the Production target and
   backup; apply 011 once and bind the singleton to `production` using the owner role.
   Keep execution false. Do not rerun 009 or 010.
6. In Vercel Production only, configure the Production reference/modes and dedicated
   Production credential names. Keep execution false. Deployment needs separate approval.
7. In the live Cashfree account confirm activation, funding, bank-transfer permissions,
   IP allowlisting or RSA signing, and V2 webhook to the Production
   `/api/payouts/cashfree/webhook` endpoint. Configure PG refund notifications separately.
   Use the oldest active account-specific key pair; validate callbacks and reconciliation.
8. Approve live beneficiary onboarding separately. Do not select a transfer until terms,
   verified destination, immutable commission, hold and reconciliation status are reviewed.
   Setting execution true needs a further explicit owner authorization; this task does
   not grant it.

## Stop/recovery and remaining risks

Disable execution and deploy that configuration to stop new submissions; retain
credentials/configuration for signed reconciliation. A stop cannot unsend an in-flight
request. Preserve financial history and reconcile deterministic references; never blindly
retry unknown transfers. After schema commit prefer forward fixes, not Sandbox-only
constraint/function rollback over Production rows. Database restore must account for
intervening payments. NULL binding is fail-closed but requires a deliberate rollout step.

Independent PostgreSQL two-session races remain NOT YET PROVEN (owner accepted Phase 2
risk); PGlite tests do not establish lock contention. Manual percentage E2E remains
deferred. Easy Split is out of scope. Sticky review flags still need a separately reviewed
settlement operation. Live provider behavior and current account permissions remain
unverified; all new provider tests use mocked fetch with synthetic keys. The pinned
initial dependency audit reported seven existing advisories (six high, one critical).
The subsequent [dependency triage](dependency-security-triage.md) includes a newly
reported Sharp advisory and applies minimal Next, Sharp and source-map-js patches.
The updated audit has zero critical and five high findings, all five in the dev-only
ESLint/braces chain; the runtime-only audit has zero findings. Remaining risks and
reachability assessments are retained in that report.

## Local validation

- Unit: 72 passed, including mocked Sandbox and Production onboarding/transfers/webhooks.
- Database: 86 passed, including 011 history preservation, role restrictions and binding.
- Browser/component fixture suite: 83 passed, one existing skip; all 10 payout cases passed.
- Typecheck, lint, production-mode build, changed-file formatting and diff checks passed.
- Browser/rendered-artifact scan: zero secret leaks, with synthetic Sandbox/Production
  secret and service-role canaries present during the build.
- Provider hosts were checked against the official Cashfree SDK source. No provider API
  request or remote database test was performed. No remote migration was applied.

These results support Preview testing after separately authorized migration 011 and
Sandbox database binding. They do not authorize or validate live activation.
