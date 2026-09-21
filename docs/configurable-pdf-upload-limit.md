# Configurable private PDF upload limit

## Status and defaults

Migration 005 was confirmed applied to production by the owner. Pre-deployment verification passed against the local production build: authenticated Settings, Add Note, Edit Note, and Categories loaded; the PDF limit was changed from 30 to 25 MB, reflected in both note forms, and restored to 30 MB. All automated checks passed. Production application deployment is tracked separately. The configured default is **25 MB**; the independent absolute application maximum is **100 MB**. Whole-number settings from 1 through 100 are accepted. This feature applies only to original private PDFs; cover and preview image limits stay **5 MB** each.

## Exact SQL to run manually

Review and run the COMPLETE file, once, in the Supabase SQL Editor:

`supabase/migrations/005_configurable_pdf_upload_limit.sql`

It is the next ordered migration after existing 001-004. Do not rerun or edit historical migrations. The migration creates a new singleton settings table and function and synchronizes the private PDF bucket to the 25 MB default. It does not delete, move, modify, or re-upload any existing storage object. Keep a normal database backup before applying schema changes. No additional SQL, public PDF grants, or service-role credentials are required.

The application remains at its prior 25 MB default while this migration is missing. The settings form explains that setup is pending and disables saving until the table is available. Genuine settings-read failures do not silently substitute a different configured value.

## Admin workflow

1. After installing the migration, sign in as the existing admin and open `/admin/settings`.
2. Under **Upload Settings**, enter a whole number from 1 to 100 and click **Save upload settings**.
3. Confirm `PDF upload limit updated to 65 MB.` (or the chosen value).
4. Open/reload Add Note or Edit Note. The helper displays `PDF only ? up to 65 MB.` and the client uses that same value.
5. Existing note-form tabs should be reloaded after a settings change. A stale tab cannot override the authoritative bucket ceiling or the server-side current-limit check.

## Database and security design

`site_settings` contains `id`, `pdf_upload_limit_mb`, `updated_at`, and `updated_by`. The primary key and `CHECK (id = 1)` enforce a single configuration row. The limit has a database 1-100 constraint. There is no public read policy. Authenticated admins can read; ordinary users see no settings. Direct application INSERT/UPDATE/DELETE is not granted, including to admin sessions: all changes go through the RPC to prevent settings/bucket divergence.

`set_pdf_upload_limit(limit_mb integer)` is SECURITY DEFINER with an empty, safe search path. It checks the existing `public.is_admin()` inside the function, rejects null/out-of-range values, and has public/anon execution revoked. Authenticated execution alone is insufficient: non-admin callers fail authorization.

In a single database transaction, the RPC updates the singleton row then sets `storage.buckets.file_size_limit = limit_mb * 1024 * 1024` for `notes-pdfs`, while keeping `public = false`. A missing bucket/row or failed bucket update raises an exception, rolling back both changes. Calls acquire locks in the same order, so concurrent saves cannot leave different winning values in the two records. Existing notes/storage policies are not weakened or changed.

For example, 65 MB = **68,157,440 bytes**. Only bucket metadata changes. Lowering 90 to 25 MB leaves existing objects and note records intact; it restricts new/replacement uploads only.

## Application enforcement

- `src/lib/upload-limits.ts` centralizes the absolute maximum, default, MB-to-byte conversion, strict input validation, defensive resolution, and friendly PDF size checks.
- `resolvePdfUploadLimit` clamps finite numeric values to whole numbers between 1 and 100. Invalid/non-numeric data resolves conservatively to the 25 MB default.
- Admin pages load settings server-side and pass the limit to `NoteForm`. React request caching avoids duplicate settings queries during the same render/action; the browser does not fetch configuration on each field change.
- File selection, PDF parsing for a NEW file, and the upload helper all validate the configured ceiling. Errors say, for example: `This PDF is larger than the current 65 MB upload limit.`
- The server save action loads the current limit independently when verifying a NEW PDF storage reference. Existing unchanged PDF references are preserved.
- Regenerating previews from an EXISTING PDF uses the absolute 100 MB safety ceiling rather than a newly lowered upload limit, so a previously accepted 80 MB file remains usable after selecting 25 MB. This does not re-upload the PDF.
- The Supabase bucket ceiling is the authoritative upload enforcement even if browser JavaScript is bypassed.
- The Edit Note form/notification now use distinct React keys, removing the duplicate-key warning seen during local saves.

## Supabase global ceiling: required platform check

Supabase also enforces a project-wide file-size limit above the individual bucket setting. Its documented Free-project maximum is 50 MB. To actually upload 65-100 MB files, the project's plan and global Storage limit must permit the requested size. Configure a global ceiling of at least 100 MB on a compatible plan while retaining this app's independent lower per-bucket setting.

No plan, billing, or global account setting was changed automatically. A successful app setting of 65 MB cannot bypass a lower hosted global limit. Check [Supabase's file-limit documentation](https://supabase.com/docs/guides/storage/uploads/file-limits) before testing large uploads.

## Tests and limits of verification

- `npm run lint`: passed.
- `npm run typecheck`: passed.
- `npm run build`: passed.
- `npm run test:db`: 12 tests passed, including admin/non-admin/anonymous settings access, 0/101/null rejection, privacy after each change, unchanged image buckets, existing 80 MB object preservation across 90-to-25 changes, and rollback on bucket failure.
- Existing marketplace browser suite: 6 desktop/mobile tests passed against the local dev server, covering public categories, notes, Coming Soon purchases, and admin route protection.
- `npm run test:unit`: 2 tests passed. Boundary cases include 20/26 MB at 25, 60/66 at 65, exactly 100 and one byte above, corrupted limits, and the category-query regression.
- `npm run test:previews`: 24 desktop/mobile tests passed, including settings form validation, updated note-form text, friendly oversized-file errors, image limits, and regeneration of existing larger PDFs after a limit reduction.

Database tests use local PGlite. Browser settings/storage endpoints are isolated test doubles; the actual PDF parsing/rendering and application components run in Chrome. Byte-boundary tests exercise the actual validation code without uploading large files to production. Actual Supabase settings saves and large-file uploads must be verified AFTER manual migration and the global-limit check. No production test data was created by these tests.

## Files created for these requests

- `supabase/migrations/005_configurable_pdf_upload_limit.sql`
- `src/lib/upload-limits.ts`
- `src/lib/upload-settings.ts`
- `src/app/admin/settings/actions.ts`
- `src/components/admin/upload-settings-form.tsx`
- `tests/upload-limits.test.mjs`
- `tests/categories.test.mjs`
- `tests/previews/upload-limits.spec.ts`
- `docs/configurable-pdf-upload-limit.md`
- `docs/category-query-fix.md`

## Files modified for these requests

- `src/lib/notes.ts` (category query and development-only diagnostics)
- `src/lib/storage.ts`
- `src/lib/uploads.ts`
- `src/lib/pdf-previews.ts`
- `src/components/admin/note-form.tsx`
- `src/app/admin/settings/page.tsx`
- `src/app/admin/notes/new/page.tsx`
- `src/app/admin/notes/[id]/edit/page.tsx`
- `src/app/admin/notes/actions.ts`
- `tests/migrations.test.mjs`
- `tests/preview-harness/browser.tsx`
- `tests/preview-harness/globals.d.ts`
- `tests/preview-harness/server.mjs`
- `tests/previews/pdf-fixture.ts`
- `package.json` (adds test:unit)

Other uncommitted files already present belong to the earlier pricing/PDF-preview implementation. No environment file or Supabase client configuration was changed.
