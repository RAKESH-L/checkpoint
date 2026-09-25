# Current release candidate

See [production-release-candidate.md](production-release-candidate.md). Historical notes below predate customer auth/payments: service-role credentials are now required and migrations 006/007 must be verified rather than assumed missing. Production payments initially remain disabled.

## Historical deployment record

# Vercel deployment

The project uses Node.js 22, Next.js App Router, and Supabase. Payments remain **Coming Soon**.

Production: **https://checkpoint-sigma-three.vercel.app**

The Vercel production build is ready. Lint, TypeScript, and four desktop/mobile browser checks passed against this URL. The notes canonical URL was verified over HTTPS. Configured production variables are `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and `NEXT_PUBLIC_SITE_URL`. No local contact-email value existed, so none was added.

The live checks cover homepage, published note browsing/details, categories, login, anonymous admin protection, Coming Soon dialogs, feedback form controls, and the animated learning section. They do not submit feedback or sign into a private owner account. Anonymous reads returned no drafts and were denied feedback records; these observations complement, but do not replace, the database policy tests.

The first cloud build failed because an overly broad migration exclusion also skipped the runtime Supabase clients. The rule was narrowed and `scripts/check-deployment-files.mjs` now verifies the clients are included while environment files remain excluded. The corrected deployment and subsequent site-URL redeployment both succeeded.

Automatic GitHub integration still needs repository access granted in [Vercel Git settings](https://vercel.com/invincible23/checkpoint/settings/git). The source was pushed to `RAKESH-L/checkpoint` on `main`; CLI deployment works independently.

## Checks

Run `npm run lint`, `npm run typecheck`, and `npm run build` before deployment.
The production browser suite accepts `PLAYWRIGHT_BASE_URL` so the same desktop/mobile checks can run against the live URL with `npm run test:browser`.

## Deployment files and environment

- `.vercelignore` excludes all `.env` files, local credentials, Git internals, build output, and development-only files from CLI uploads.
- `.gitignore` excludes `.env*` and `.vercel`; neither environment values nor Vercel auth credentials belong in Git.
- `scripts/configure-vercel-env.mjs public` sends only the local public Supabase URL/key and contact email (if present), via stdin to the official Vercel CLI.
- `scripts/configure-vercel-env.mjs site https://YOUR-PRODUCTION-HOST` sets `NEXT_PUBLIC_SITE_URL` for production. Redeploy afterward because Next.js public variables are embedded during build.
- The environment script rejects service-role/secret Supabase keys. No database password or service-role key is required by this application.
- `scripts/deployment-preflight.mjs` performs read-only database checks without printing environment values or feedback contents.

Install the official Vercel CLI and use `vercel login` for browser authentication. Link the repository directory with `vercel link --yes --project checkpoint`. Configure the environment, then run `vercel --prod --yes`. The `NO_UPDATE_NOTIFIER=1` environment setting can avoid the CLI's optional update-check worker.

Recent CLI versions can automatically add a temporary `VERCEL_OIDC_TOKEN` to `.env.local` during project linking. This application does not need it; the deployment workflow removes that generated entry. Never copy it to project environment variables or Git.

## Supabase dashboard settings

After Vercel assigns the final stable production URL:

1. In **Authentication → URL Configuration**, set **Site URL** to that HTTPS origin.
2. Add that origin to allowed redirect URLs. Add specific future auth callback paths only when those routes are implemented; this app currently uses password sign-in through a server action.
3. Keep localhost redirect URLs only for development, and avoid broad production wildcard redirects.
4. Ensure migrations `001_marketplace.sql`, `002_storage.sql`, and `003_feedback.sql` have been run, and provision the single owner as described in `SETUP.md`.
5. Confirm `notes-pdfs` remains private. Covers and previews intentionally contain only public images.

If Vercel cannot connect the GitHub repository automatically, use **Project Settings → Git → Connect Git Repository** and authorize the Vercel GitHub app for `RAKESH-L/checkpoint`. CLI production deployments work independently of that integration.

## Launch limits

Purchases, payment verification, and paid PDF downloads are not implemented. Legal and social pages remain clearly labeled placeholders. Feedback has server validation, private owner-only reads, duplicate suppression and a submission cap; CAPTCHA/per-client throttling can be added if public spam becomes a problem.
