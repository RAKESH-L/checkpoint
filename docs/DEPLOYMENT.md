# Vercel deployment

The project uses Node.js 22, Next.js App Router, and Supabase. Payments remain **Coming Soon**.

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
