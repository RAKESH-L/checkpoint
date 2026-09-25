# Production release candidate

Base: `4d09783f078dbcf6a02a5fa8cbbb3488779ebbc1`.
Branch: `release/production-cashfree-auth`.
The exact 67 transferred files are listed in `release-transfer-manifest.txt`.
No private environment file or Vercel linkage was copied. Dependencies were copied from the existing installation into an independent local node_modules directory after Turbopack rejected a junction. No dependency or lockfile change was required.

## Legal and launch behavior

Preserve: "Checkpoint is owned and operated by Lokesh Rakesh."
All four legal-owner files originate from Production. Copy edits retain ownership and placement. Public copy describes authentication and conditional checkout. Purchase controls retain Coming Soon while readiness is false.

## Initial Production configuration (future, not applied)

- CASHFREE_ENV=production
- CASHFREE_PRODUCTION_ENABLED=false
- CASHFREE_SITE_URL=https://checkpoint-sigma-three.vercel.app
- NEXT_PUBLIC_SITE_URL=https://checkpoint-sigma-three.vercel.app
- CASHFREE_APP_ID / CASHFREE_SECRET_KEY: Production credentials, server-only
- SUPABASE_SERVICE_ROLE_KEY: target project credential, server-only
- NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: target public configuration
- NEXT_PUBLIC_GOOGLE_AUTH_ENABLED: false unless configured and verified

Keep Preview on sandbox credentials, mode and origin. Build afresh for Production. No secrets belong in source.

## Prerequisites and future sequence

Owner reports 006/007 applied during sandbox testing. Verify target project, schema/RPCs, environment isolation, service-role metadata grant and private PDF signing later; do not blindly rerun migrations. No new auth migration is required.
Verify Production auth callback allowlist, confirmation/recovery delivery and optional Google. Verify Cashfree activation/domain approval and signed webhook configuration. Webhook: https://checkpoint-sigma-three.vercel.app/api/payments/cashfree/webhook . Return: /payment/status?order_id=<merchant-id> . Events: success, failed, user dropped.
Review candidate and validation. Commit/push only when authorized. Verify remote prerequisites. Configure Production-scoped credentials/origins with enable flag false; retain Preview settings. Build/deploy reviewed Production source. Verify legal pages, authentication, protected routes and disabled purchase controls. Complete webhook/domain prerequisites. Only after explicit final authorization set CASHFREE_PRODUCTION_ENABLED=true and redeploy. Verify an authorized live transaction, signed webhook, duplicate-event handling, Production entitlement, private PDF and admin reporting. Disabling the flag also disables reconciliation/webhooks; account for pending payments during rollback.

## Validation on 25 September 2026

- npm run lint: passed. Targeted ESLint also passed after correcting the browser assertion.
- npm run typecheck: passed.
- npm run build: passed; 35 static-generation entries completed. Initial dependency-junction failure was resolved by using independent dependencies.
- npm run test:unit: 39 passed, 0 failed.
- npm run test:db: 30 passed, 0 failed; isolated PGlite only.
- npm run test:previews: 42 passed, 0 failed. Initial run lacked CSS because the first build failed; rerun passed after the build fix.
- Complete desktop/mobile browser suite: 11 passed, 2 failed in the new ownership assertion, 1 intentional duplicate-viewport skip. Both failures were an overly strict exact-paragraph matcher, not missing text. After correction, the affected branding suite passed on desktop/mobile, including wide/narrow coverage (3 passed, 1 intentional skip). Combined final coverage: all 13 applicable browser cases passed.
- git diff --check: passed.
- node scripts/check-payment-secrets.mjs: zero leaks, including 44 client artifacts. Also scanned against all three existing local credential values in scanner memory only; no values printed or copied.

The local build/server used only the existing public Supabase URL/key, the Production site URL, CASHFREE_ENV=production and CASHFREE_PRODUCTION_ENABLED=false in child-process environment. No environment file or remote variable changed. Browser checks read public catalogue data and exercised unauthenticated protections; they did not create customers, payments or remote records. Live email, OAuth, Cashfree Production and paid-object signing remain manual prerequisites.

See release-file-manifest.txt for all 78 changed/new source and documentation files relative to the legal Production baseline. The 67 imported files were byte-checked against the original working tree; only purchase-button copy and the explicit false-flag test differ intentionally. Additional edits reconcile launch copy/documentation and verify legal ownership. src/lib/site-config.ts remains byte-identical to the Production baseline.

No commit, push, deployment, remote migration, Cashfree/dashboard/webhook change or payment enablement was performed.
