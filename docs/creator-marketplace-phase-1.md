# Creator marketplace Phase 1

Implementation is confined to `feature/create-marketplace`. The user reports completed local functional testing of applications, creator approval, uploads, note moderation, attribution, and sandbox checkout. This feature is authorized for a feature-branch commit and automatic Vercel Preview deployment only. Production changes, remote migrations, PR creation, and merging are outside this rollout.

## Architecture and schema

Migration: `supabase/migrations/008_creator_marketplace.sql`. Migrations 001-007 and all payment provider, webhook, reconciliation, library, and private download implementations remain unchanged.

- `profiles.role` allows user, admin, creator. Existing single-admin uniqueness and trusted signup trigger remain intact.
- `creator_profiles`: user_id primary key/FK to profiles (one application/profile per user), display_name (2-80), bio (10-1000), expertise (2-500), experience (optional, max 2000), status (pending/approved/rejected/suspended), review_reason (max 1000), approved_at, approved_by FK, created_at, updated_at. No duplicate auth email/name records, bank details, KYC, earnings, or payouts.
- `notes`: nullable creator_id FK with deletion restricted; moderation_status defaults to admin_managed; rejection_reason, reviewed_at, reviewed_by. Composite checks require creator notes to be pending_review/approved/rejected; only approved creator notes with a PDF may be published. Existing notes remain creator_id NULL/admin_managed with no publication changes. Ownership is immutable. Index on creator_id/moderation_status/created_at.
- No payment table or payment RPC changes. Orders retain their existing note slug relationship, sufficient for associating a sale with its immutable creator in this phase. No shares, provider IDs, or client creator identifiers are added to checkout.

## Security and state transitions

Applications and profile updates use `save_creator_profile` with auth.uid(), not a submitted user ID. One unique profile row and an advisory lock prevent duplicate active applications. Rejected applicants can revise and resubmit the same row; pending applications remain pending. Approved creators may update presentation fields; suspended accounts cannot resubmit themselves.

Admin-only `review_creator` approves/rejects/suspends, synchronizes the profile role, and records approval metadata. Creator approval requires both creator role and approved status. Suspension/rejection removes creator privileges and unpublishes their notes. Reinstatement does not automatically republish them; an admin must review notes again. Existing paid library access is retained.

All creator routes and every creator mutation call requireCreator; admin routes/actions still call requireAdmin. Creators are not admins. RLS exposes application data only to its owner or admin. No browser write privileges are granted on creator_profiles. Creator note writes occur only through `save_creator_note`; existing direct notes/previews write policies remain admin-only. Creator SELECT policy permits own notes; get_creator_note is a narrow authenticated owner-only projection including private metadata. REST SELECT on pdf_path remains prohibited. Review reasons and reviewer identities are available through the restricted full-note RPC, not public note queries.

`save_creator_note` sets ownership from auth.uid(), ignores submitted publication/feature/approval flags, verifies own upload paths and Storage MIME/size metadata, and forces pending_review. Shared server validation and the existing client PDF processing/upload component are reused. PDF is mandatory. Admin uploads retain their original save endpoint and publication controls. Creators may edit pending/rejected notes only; approved notes are read-only. Notes with any order history require admin assistance for changes, even if later rejected, to protect purchased content and payment references.

Only admin review can approve/reject notes. SECURITY DEFINER functions use an empty search_path and explicit schema qualification, with explicit EXECUTE grants. No service role or Cashfree credentials enter creator code.

Storage policy changes exist only in the new local migration. Existing bucket sizes/MIME settings and public-image behavior are retained. Approved creators can insert under their own UUID prefix and read their own PDFs. They cannot overwrite objects or remove assets referenced by notes/previews; unused uploads can be cleaned up. Restrictive policies prevent older broad policies opening private PDFs or cross-creator writes. A trigger protects referenced objects against mutation races. Public cover/preview buckets remain public, including pre-review assets at known URLs, as the existing upload UI explains. The original PDFs remain private.

## Routes and UI

- /become-a-creator: application, status/rejection feedback, resubmission, dashboard entry.
- /creator: note counts only, with responsive navigation.
- /creator/notes, /creator/notes/new, /creator/notes/[id]/edit, /creator/profile.
- /admin/creators: paginated pending/approved/rejected/suspended profiles and decisions.
- /admin/note-reviews, /admin/note-reviews/[id]: paginated queues, metadata/sample preview, existing authorized private-PDF route, approve/reject/reason.
- Public cards and detail pages add By <display name> only for published approved creator notes. The safe public_note_creators RPC projects only slug/name. Missing 008 does not hide existing catalogue notes; creator pages report unavailable or deny access.

## Validation boundaries and rollout decisions

Use PGlite only for migration/RLS tests. The full payment DB suite also loads 008. Unit tests cover route guards, admin/creator separation, creator inputs, review actions, and shared upload behavior. Component tests use stubbed authentication, storage, and mutations; local Next route tests use synthetic credentials and no remote writes.

Before any later rollout, approve and apply migration 008 through the normal reviewed database process, verify Storage behavior on an isolated Supabase instance, and test authenticated creator/admin flows there. Production has not been used to test this migration. An admin must inspect the actual PDF before approving. Financial agreements, creator payouts, KYC, and Easy Split remain out of scope.

Product decisions for review: approved notes are read-only to creators; notes with order history need admin assistance; suspension unpublishes notes while retaining entitlements; rejected applications reuse their profile row. No automatic republishing on reinstatement.

## Shared account navigation

Header (desktop/mobile) and footer share one client context and a pure server-safe decision helper. Queries select only the current user's profile role and creator status under existing RLS. Admin wins over every creator status. Approved creators with the creator role link to /creator; pending, rejected, and suspended applicants link to /become-a-creator; ordinary users retain the application CTA. Visitors retain Sign in in the header and the public footer CTA. Failed profile lookups do not advertise workspace access. Existing route guards, RPC authorization, payment behavior, and private-PDF rules remain unchanged.

## Local validation for feature-branch rollout

- Lint, typecheck, and production build pass with synthetic localhost Supabase configuration and payments disabled.
- Unit tests: 57 passed, including all role states and admin precedence.
- DB/bootstrap tests: 63 passed using isolated PGlite databases; bootstrap preserves source migrations and matches sequential execution.
- Mocked component previews: 73 passed, one intentional duplicate tablet skip; includes desktop/mobile header/footer labels, URLs, absent incorrect links, mobile menu closure, and failed lookups.
- Local browser checks: 11 passed, one intentional duplicate viewport skip. Auth, creator, payment/PDF protection, learning-section and responsive-branding checks use synthetic credentials. Data-backed catalogue tests require seeded data and are not run against a remote project.
- Exact-value payment secret scan: zero leaks, using local credentials only for in-memory comparison; no credential values printed.
- Migrations 001-007, payment provider/webhook/reconciliation, entitlements, private download logic, and legal ownership text have no diff.
- Read-only Vercel checks confirm Production branch main, distinct Preview/Production Supabase projects, Preview Cashfree sandbox, and CASHFREE_PRODUCTION_ENABLED=false. No remote settings changed.

The fresh-project bootstrap is a convenience installer, not a production upgrade; migration files remain canonical. No SQL is applied remotely by this rollout.

## Changed files

- `docs/creator-marketplace-phase-1.md`
- `package.json`
- `src/app/admin/creators/actions.ts`
- `src/app/admin/creators/page.tsx`
- `src/app/admin/layout.tsx`
- `src/app/admin/note-reviews/[id]/page.tsx`
- `src/app/admin/note-reviews/page.tsx`
- `src/app/admin/notes/actions.ts`
- `src/app/become-a-creator/page.tsx`
- `src/app/creator/actions.ts`
- `src/app/creator/layout.tsx`
- `src/app/creator/notes/[id]/edit/page.tsx`
- `src/app/creator/notes/new/page.tsx`
- `src/app/creator/notes/page.tsx`
- `src/app/creator/page.tsx`
- `src/app/creator/profile/page.tsx`
- `src/app/notes/[slug]/page.tsx`
- `src/components/admin/note-form.tsx`
- `src/components/admin/sidebar.tsx`
- `src/components/auth/account-links.tsx`
- `src/components/creators/profile-form.tsx`
- `src/components/creators/review-form.tsx`
- `src/components/layout/footer.tsx`
- `src/components/notes/note-card.tsx`
- `src/lib/creator-input.ts`
- `src/lib/creators.ts`
- `src/lib/notes.ts`
- `src/lib/save-note.ts`
- `src/proxy.ts`
- `src/types/marketplace.ts`
- `supabase/migrations/008_creator_marketplace.sql`
- `tests/browser/creators.spec.ts`
- `tests/creators-db.test.mjs`
- `tests/creators.test.mjs`
- `tests/preview-harness/browser.tsx`
- `tests/preview-harness/server.mjs`
- `tests/previews/creators.spec.ts`
- `src/app/layout.tsx`
- `src/components/auth/account-navigation-provider.tsx`
- `src/lib/account-navigation.ts`
- `supabase/bootstrap/checkpoint_fresh_setup.sql`
- `tests/account-navigation.test.mjs`
- `tests/bootstrap-db.test.mjs`
- `tests/previews/account-navigation.spec.ts`
