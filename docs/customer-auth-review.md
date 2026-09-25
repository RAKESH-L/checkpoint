# Customer authentication review

Local implementation only. No remote migrations, dashboard settings, environment variables, users, emails, payment records, commits, pushes, or deployments were changed by this task.

## Existing architecture and role safety

Checkpoint already used Supabase Auth with @supabase/ssr browser/server clients, cookie refresh in proxy.ts, server-verified getViewer()/requireAdmin(), and profiles RLS. Migration 001 installs checkpoint_new_user on auth.users. Its SECURITY DEFINER function uses an empty search_path and inserts a fixed role of `user`, ignoring signup metadata, with ON CONFLICT DO NOTHING. Profiles permit self-read only; browser roles have no write grants. `user` is the existing CUSTOMER role; `admin` remains privileged. The one-admin constraint is preserved.

No authentication migration is required. Do not rename roles or add a duplicate trigger. Migrations 006 and the separately pending 007 private PDF server-read fix are unchanged by this authentication implementation. No SQL is required for customer signup.

## Implemented flows

- `/login`: existing password login, inline validation, loading/error states, signup tabs, recovery link, optional Google. Existing admin default `/admin` remains; validated checkout next takes precedence.
- `/signup`: name (2-80 trimmed characters), email, password (12-256 characters), confirmation. Supabase signUp receives only full_name metadata, never a role. Passwords are not trimmed. A sessionless signup shows verification instructions, never pretends to be authenticated.
- `/auth/callback`: exchanges PKCE codes with the installed SDK's sb_flow_id support. Also supports optional signup/recovery token-hash email templates for cross-device verification. No raw provider errors/tokens are logged or shown. Redirect responses are private/no-store and no-referrer.
- `/forgot-password`: Supabase resetPasswordForEmail with the same generic result for known, unknown, and provider-error responses; email syntax is validated locally. Provider availability must be monitored in Supabase since the response deliberately avoids enumeration.
- `/reset-password`: requires an authenticated server-verified user; validates matching passwords before updateUser. Expired/missing sessions show a new-reset-link CTA. Success offers Continue to the original safe destination.
- Google: server action calls signInWithOAuth, using the existing SSR PKCE client; callback exchanges code and establishes cookies. Google appears only when NEXT_PUBLIC_GOOGLE_AUTH_ENABLED=true and its server action also checks that flag.
- Navbar: My Library and Sign Out for authenticated sessions, Sign in for guests. This UI does not authorize anything; server-side admin/library/entitlement checks still do. No admin navigation is added for customers.

The shared allowlist accepts `/`, `/library`, strict note slugs with optional `?checkout=1`, and the existing strict payment-status path. External URLs, protocol-relative URLs, backslashes, encoded redirects, extra query parameters, and `/admin` supplied as next are rejected. The trusted NEXT_PUBLIC_SITE_URL supplies callback origin; untrusted forwarded/Host headers are not used. All form/tab/recovery links preserve validated next. OAuth preserves next in its validated callback URL, while Supabase manages the PKCE verifier cookies.

## Supabase settings observed read-only

The project's public Auth settings endpoint reported: email provider enabled; public signup enabled; email confirmation required; Google provider disabled. The local Google feature flag was disabled/absent. The public endpoint does not establish whether custom SMTP is configured or reveal its rate limits/password policy. No email was sent to test delivery.

Keep Confirm email enabled. Configure a password policy consistent with the application's minimum of 12 characters; existing shorter passwords remain accepted on sign-in. Stronger Supabase policies remain authoritative and may reject a weak/reused password.

## Manual URL configuration

Supabase > Authentication > URL Configuration:

Recommended Site URL (fallback): `https://checkpoint-sigma-three.vercel.app`

Add these redirect patterns, limited to the two exact app hosts and callback path. The `**` suffix covers the validated next/flow query plus SDK sb_flow_id; do not use a wildcard for all Vercel projects:

- `https://checkpoint-sandbox.vercel.app/auth/callback**`
- `https://checkpoint-sigma-three.vercel.app/auth/callback**`

The actual application callback is `/auth/callback?next=<encoded internal destination>`. Password recovery uses the SAME callback with `&flow=recovery`; after verification it redirects internally to `/reset-password?next=...`. A separate provider allowlist entry for `/reset-password` is therefore unnecessary.

For local testing, explicitly add `http://localhost:3000/auth/callback**` (or the actual development port), and set local NEXT_PUBLIC_SITE_URL to exactly that origin before starting Next. Do not use a production/sandbox origin for local PKCE testing.

Default Supabase ConfirmationURL email templates work with PKCE but users must open the link in the browser where they initiated the flow. For reliable cross-device email verification, manually change the appropriate template links in Authentication > Email Templates:

Confirm signup:

```html
<a href="{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=signup"
  >Verify your Checkpoint account</a
>
```

Reset password:

```html
<a href="{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=recovery"
  >Reset your Checkpoint password</a
>
```

Both auth actions always provide RedirectTo with a `?next=` query, so the ampersand is intentional. RedirectTo preserves sandbox vs production and checkout intent. Do not replace it with a hardcoded SiteURL. The callback only permits the expected signup/recovery token type and removes token parameters before redirecting. These templates are for links initiated by this application, not separate admin invite flows.

## Manual Google setup

1. In Google Cloud Console, select/create your project and open Google Auth Platform.
2. Configure Branding (Checkpoint name, support contact, homepage, privacy/terms), Audience (External for a public marketplace; add sandbox test users while in Testing), and Data Access scopes: openid, userinfo.email, userinfo.profile.
3. Under Clients create an OAuth client of type Web application.
4. Add Authorized JavaScript origins: https://checkpoint-sandbox.vercel.app and https://checkpoint-sigma-three.vercel.app. Add your localhost origin only if needed for testing.
5. Copy the EXACT Supabase callback URL from Authentication > Sign In / Providers > Google. Add it as Google's Authorized redirect URI: `https://<your-project-ref>.supabase.co/auth/v1/callback` (use the displayed value if using a custom auth domain). This is NOT Checkpoint's /auth/callback.
6. Copy the Google Client ID and Client Secret into that Supabase Google provider configuration and enable it. Never put the Google secret in Next.js public variables or source code.
7. Complete the Checkpoint redirect allowlist above. Publish/verify Google's consent screen as required for public access after testing.
8. Set NEXT_PUBLIC_GOOGLE_AUTH_ENABLED=true for the intended Vercel environment only AFTER setup and review; a new build/deployment is required to enable the UI. No such change was made here.

Official sources: [Supabase Google Auth](https://supabase.com/docs/guides/auth/social-login/auth-google), [redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls), [PKCE](https://supabase.com/docs/guides/auth/sessions/pkce-flow).

## Email delivery before public launch

If using Supabase's default sender, it is unsuitable for arbitrary public customers: messages are restricted to organization team addresses, currently limited to two per hour, with best-effort delivery. Configure custom SMTP in Supabase Authentication before public signup, verify sender/domain deliverability (SPF/DKIM/DMARC as required by your provider), test signup and recovery delivery, and review Supabase Auth rate limits. Do not disable confirmation to work around delivery limits. SMTP secrets belong in Supabase, not the browser. No SMTP provider was configured here.

Sources: [Supabase SMTP](https://supabase.com/docs/guides/auth/auth-smtp), [password-based auth](https://supabase.com/docs/guides/auth/passwords).

## Environment names

Already required: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, NEXT_PUBLIC_SITE_URL.
New optional flag: NEXT_PUBLIC_GOOGLE_AUTH_ENABLED (false/absent by default).
No Google client-secret variable is needed in Checkpoint. Existing server-only payment credentials remain unchanged.
Set NEXT_PUBLIC_SITE_URL to the exact sandbox origin in Preview and the production origin in Production. No environment was modified by this task; .env.example only documents the flag.

## Test and launch boundaries

Automated auth tests exercise the actual server actions/callback with a stubbed Supabase boundary. Database tests run the real migrations in local PGlite, including hostile signup role metadata, immutable admin role, browser write denial, and customer admin-RPC denial. Browser component tests stub external auth/Cashfree, and actual Next.js browser regressions exercise public pages/protected routes without creating remote accounts. They are NOT proof of live email delivery, configured Google consent, or a new real Cashfree purchase.

Before release, manually verify email signup > confirmation > same note/checkout > sandbox payment > My Library, plus Google after provider setup. The previous private PDF permission fix (007) still requires separate approval/application and live object/signing verification. Authentication does not fix that independent download issue. No real payment was initiated in this task.

## Files created for customer authentication

- src/app/auth/callback/route.ts
- src/app/signup/page.tsx
- src/app/forgot-password/page.tsx
- src/app/reset-password/page.tsx
- src/components/auth/auth-form.tsx
- src/components/auth/auth-shell.tsx
- src/components/auth/account-links.tsx
- src/lib/auth-input.ts
- src/lib/auth-urls.ts
- tests/auth.test.mjs
- tests/browser/auth.spec.ts
- tests/previews/auth.spec.ts
- docs/customer-auth-review.md

## Existing working-tree files modified for this task

- src/app/login/actions.ts
- src/app/login/page.tsx
- src/components/auth/login-form.tsx
- src/components/layout/navbar.tsx
- src/lib/payments/validation.ts (allow root `/` as a safe return path; payment validation unchanged)
- src/proxy.ts (refresh sessions on signup/recovery pages)
- .env.example (document the optional Google flag)
- package.json (include auth unit tests)
- tests/payments-db.test.mjs (verify existing profile trigger and privilege separation)
- tests/preview-harness/browser.tsx
- tests/preview-harness/server.mjs
- tests/browser/marketplace.spec.ts (new heading and both Coming Soon/sandbox CTA cases)
- tests/preview.config.ts
- playwright.config.ts (separate artifact directories prevent concurrent suites deleting each other's traces)

These lists describe this task, not all earlier uncommitted payment work. No Supabase client configuration was replaced; payment verification and private-download implementation were not changed by this task.

## Final verification results

- npm run lint: passed, no errors/warnings.
- npm run typecheck: passed.
- npm run build: passed (35 routes).
- npm run test:unit: 39 passed (17 auth tests plus existing payment/category/upload tests).
- npm run test:db: 30 passed, including profile/admin isolation and existing payment/private PDF regressions.
- Affected auth desktop/mobile suite: 8 passed in 9.3 seconds.
- npm run test:previews: 38 passed in 1.1 minutes, no failures/skips.
- Full actual Next.js desktop/mobile browser regressions: 13 passed, 1 intentional viewport-specific skip, no failures, 59.8 seconds.
- git diff --check: passed.
- Local secret scan: 292 files, including 44 client artifacts; zero leaks.

The first browser run caught fields clearing on validation errors; controlled client fields now retain corrections without returning passwords in server action state. It also exposed a shared Playwright output-directory collision; suites now use distinct output folders. Both fixes were verified in the final green runs. Reviewed desktop and mobile signup screenshots.

Remaining manual gates: verify current SMTP configuration and real email delivery; add redirect URLs; optionally configure Google and enable its public flag; approve deployment; then perform the real new-customer sandbox purchase journey. The existing pending private PDF grant needs its own approval/application. No new auth migration exists to apply.
