# Pricing and PDF previews: implementation and production rollout

## Release status

The earlier handwritten-benefits fix is live as commit `c92206d33fdb6e1700a070bb1d204de13bab8d42` at https://checkpoint-sigma-three.vercel.app. The pricing/PDF-preview work described here is LOCAL and has not been deployed. No remote migration, environment-variable change, payment integration, or storage-bucket setting change was performed.

## Required migration and exact release order

New migration: `supabase/migrations/004_pricing_and_pdf_previews.sql`.

1. Review the implementation and SQL. Take a database backup and record current published-note IDs, slugs, prices, covers, and preview paths. Prefer a staging rehearsal first.
2. Confirm migrations `001_marketplace.sql`, `002_storage.sql`, and `003_feedback.sql` have already been applied. Do NOT rerun historical migrations against an existing installation. The read-only production check confirmed marketplace categories and extended note columns exist; that check does not certify migration history.
3. Temporarily pause admin edits while installing the migration and releasing its matching code. Public reads remain compatible, but the old admin code cannot use the new save payload or restricted PDF metadata reads.
4. Run the COMPLETE `004_pricing_and_pdf_previews.sql` file in the Supabase SQL Editor for this project. Run it once. It is transactional; an error rolls back the migration. It deliberately aborts on zero/null legacy prices rather than silently rewriting them. If any old preview count exceeds its recorded page count, correct that inconsistency with the owner before retrying. No existing note should be deleted to satisfy this migration.
5. Confirm the migration committed, then tell Codex it has been applied. Commit/push the reviewed implementation and deploy it to the existing Vercel `checkpoint` project. Keep all current environment variables unchanged. No new credentials or service-role key are needed.
6. Test admin creation/editing with a disposable draft, then verify published cards and details on desktop/mobile. Keep real purchase buttons Coming Soon. Confirm `notes-pdfs` remains PRIVATE.

Do not deploy this code while 004 is missing: public readers have a compatibility fallback, but the upgraded admin form requires the new columns and RPC contract. Do not roll back to the old admin bundle after 004 without a reviewed compatibility plan. Prefer a forward fix; do not drop data-bearing columns or undo access restrictions casually.

## Schema and safe price migration

- Adds `original_price` and `discounted_price` as `numeric(12,2)`. Both are positive and discounted price cannot exceed original price. Prices support two decimal places and are not restricted to INR 10-20.
- Backfills BOTH from each existing `price`, including the sample. No ID, slug, publication status, existing price value, cover object, or preview object is discarded.
- Retains `price` as a synchronized compatibility alias of discounted price. Existing filters, sorts and indexes therefore continue to use the current payable price.
- Reuses `page_count`; no redundant `pdf_page_count` column. New PDF selection detects the actual count automatically.
- Adds `public_preview_page_count`, `locked_preview_page_count`, and `cover_source` (`uploaded` / `generated`, nullable when no cover exists).
- Extends the existing `note_previews` table with `page_number` and `preview_type` (`public` / `locked`); retains slug foreign keys, ID, storage path, and position. Existing samples keep their original paths and are classified as public in their existing order. Their page numbers reflect that existing order, not a fresh inspection of the original PDF.
- Replaces the note-save RPC atomically to validate preview sequence/count/type and save the note and preview records in one transaction. Existing RLS and admin authorization remain active.
- Removes public/ordinary-account SELECT access to `pdf_path`. The authenticated `get_admin_note` RPC checks the admin role before returning private metadata. Public queries explicitly select only safe fields. This also closes the previous direct-table metadata exposure; private PDF bytes were already protected by storage RLS.

## PDF rendering, covers, and previews

PDF.js (`pdfjs-dist`) is dynamically loaded only for admin PDF work. Its worker, fonts, CMaps and WASM assets are copied from the installed package into `public/pdfjs` by predev/prebuild. These are vendor assets, ignored by Git and regenerated during Vercel builds. No CDN or separate rendering service is required.

Only pages 1 through `max(cover-needed ? 1 : 0, public count + locked count)` are rendered, sequentially. Images are bounded to 1200x1600 pixels and exported as WebP at 0.82 quality. Only the requested derivative files are uploaded; remaining pages are never rendered publicly.

Custom cover uploads take precedence. Otherwise page 1 becomes the generated cover in `note-covers`. On replacement of a PDF, generated covers and previews are recreated; an existing manual cover is retained. Removing a manual cover regenerates page 1 from the private PDF. Editing counts downloads the PDF through the existing authenticated admin storage client and regenerates the selected preview set. Pricing-only edits do not re-render or upload images.

Public previews are readable page images. Locked previews are reduced to a 12x16 pixel grid, enlarged without smoothing, and tinted BEFORE WebP export. The high-resolution clear canvas is never exported/uploaded for a locked page. Only this irreversible derivative enters the public bucket. The locked UI adds a lock icon, explanation, current pricing, and the existing Coming Soon purchase dialog. CSS blur is not the security mechanism.

With zero readable previews, an automatically generated cover is obscured too, preventing page-one cover leakage. An explicitly supplied custom cover is still public. A generated page-one cover and page-one preview are not duplicated in the carousel. A custom cover adds its own first slide.

## Storage and cleanup

The existing buckets stay unchanged: `notes-pdfs` PRIVATE; `note-covers` and `note-previews` PUBLIC. No public URL is generated for the original PDF. UUID object names prevent replacements overwriting files referenced by the current note.

New uploads are tracked. A definite pre-save or rejected-save failure cleans up only new uploads. If the save outcome is uncertain, files are retained and the admin is told to refresh before retrying. Replaced objects are deleted only after the database save succeeds. Cleanup failures return an explicit warning for manual cleanup. No previous object is deleted before a successful database update.

Already-published readable samples cannot be made retroactively secret: visitors may have saved them and CDN caches may retain old versions. Changing counts prevents new clear derivatives for locked pages and removes obsolete origin objects after save; it cannot erase prior copies.

## How to test admin uploads after migration

1. Create a disposable draft with a PDF of at least four pages, no manual cover, original price 20 and discounted price 15, two public and two locked previews.
2. Confirm detected page count, 25% discount, and Customer Preview labels/images before saving.
3. Save: verify one private PDF, generated cover, two readable images, and two permanently obscured images. Inspect the uploaded locked file itself; disabling page CSS must not reveal text.
4. Publish only if appropriate for the test. Check homepage, notes list, category and detail views. Equal prices must show no strike-through/discount badge.
5. Edit prices only: no derivative uploads. Replace PDF: previews and generated cover refresh. Supply a custom cover: it wins. Replace PDF again: the custom cover survives. Remove it: generated page 1 returns.
6. Change preview counts: only the selected set remains referenced and obsolete objects are removed after a successful save.
7. Try an encrypted/corrupt/zero-page PDF, counts above the actual page count, and a disconnected upload. Expect a helpful error, preserved previous content, and no clear locked uploads.
8. Delete the disposable note when done through the existing admin UI.

## How to test the public carousel

Use Previous/Next and Left/Right keys. Controls stop at the first and last slides; there is no autoplay. Check slide count, page labels and locked announcements. A generated cover with 2 public + 2 locked pages yields four slides; a custom cover yields five. Check touch-size buttons, centered overlay, price wrapping, readable images, and no horizontal page overflow. Purchase remains Coming Soon and never provides a PDF download.

## Validation and limits

- `npm run lint`, `npm run typecheck`, `npm run build`.
- `npm run test:db`: isolated PGlite tests for historical and new migrations, RLS, legacy price preservation, positive decimal pricing, preview sequence validation, atomic rollback, draft visibility, and PDF metadata/storage authorization.
- `npm run test:previews`: isolated Chrome desktop/mobile component tests using real PDF.js rendering and deterministic PDF fixtures. Auth/storage/save endpoints are stubbed so tests cannot mutate production. Includes pixel-level locked derivative assertions and partial upload/save failure cleanup.
- `PLAYWRIGHT_BASE_URL=http://localhost:3103 npm run test:browser` (set the variable using your shell): existing marketplace, categories, feedback, auth protection, purchase dialog and handwritten section regressions against the local production build with read-only live content.

Actual Supabase-backed admin upload/save verification remains required AFTER migration. In-memory tests cannot certify the deployed Supabase/PostgREST configuration. The browser rendering workflow needs a modern browser; encrypted PDFs are rejected. Up to 100 preview pages are supported to bound browser processing and form payloads. Draft cover/preview files remain public in the existing public buckets; original PDFs stay private. Existing legacy sample images are preserved without rerendering until the admin changes PDF/count settings. No swipe gesture or autoplay was added.

## Verification results

- Lint: passed without errors or warnings.
- TypeScript: passed.
- Production build: passed.
- Database/RLS: 11 tests passed.
- PDF/pricing component browsers: 16 tests passed (8 desktop, 8 mobile).
- Existing marketplace browsers: 6 tests passed (3 desktop, 3 mobile).
- Deployment exclusion check and Git whitespace check: passed.
- Screenshot review: locked overlay and slide controls fit the mobile card.
- Initial harness setup/selectors and decimal-string assertions were corrected; no outstanding test failures.
- Production deployment and actual Supabase-backed admin upload verification are pending the manual migration/review step above.

## Files created

- `docs/pricing-pdf-preview-rollout.md`
- `scripts/sync-pdf-assets.mjs`
- `src/components/admin/generated-image.tsx`
- `src/components/notes/note-price.tsx`
- `src/components/notes/preview-carousel.tsx`
- `src/lib/pdf-previews.ts`
- `supabase/migrations/004_pricing_and_pdf_previews.sql`
- `tests/preview-harness/browser.tsx`
- `tests/preview-harness/globals.d.ts`
- `tests/preview-harness/server.mjs`
- `tests/preview.config.ts`
- `tests/previews/pdf-fixture.ts`
- `tests/previews/previews.spec.ts`

## Files modified

- `.gitignore`
- `.vercelignore`
- `eslint.config.mjs`
- `package-lock.json`
- `package.json`
- `scripts/check-deployment-files.mjs`
- `src/app/admin/notes/actions.ts`
- `src/app/admin/notes/page.tsx`
- `src/app/notes/[slug]/page.tsx`
- `src/components/admin/note-form.tsx`
- `src/components/admin/note-table.tsx`
- `src/components/notes/note-card.tsx`
- `src/components/ui/icon.tsx`
- `src/lib/admin.ts`
- `src/lib/format.ts`
- `src/lib/notes.ts`
- `src/lib/uploads.ts`
- `src/lib/validation.ts`
- `src/types/marketplace.ts`
- `tests/browser/marketplace.spec.ts`
- `tests/migrations.test.mjs`
