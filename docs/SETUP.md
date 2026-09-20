# Checkpoint setup and verification

## What is built

A Next.js App Router marketplace with database-driven categories, search across title/description/category/topics, filters, sorting and pagination; note detail pages and public sample images; owner-only notes/categories management; password login, logout and a library placeholder. All purchase controls say Coming Soon. There is no checkout, payment call, purchase entitlement, or PDF download endpoint.

Brand copy is centralized in src/lib/brand.ts. Supabase clients and .env.local were preserved.

## Run the SQL in Supabase

These are ordered, **one-time** migrations. Take a database backup first and review them in your SQL editor. Do not rerun them after success. They are wrapped in transactions so failed runs roll back.

1. Open Supabase Dashboard → SQL Editor and run the full contents of **supabase/migrations/001_marketplace.sql**.
2. Run the full contents of **supabase/migrations/002_storage.sql**.
3. Create your owner account in Supabase Authentication → Users (email/password, confirmed email), if it does not already exist.
4. Copy its user UUID and run this SQL, replacing the placeholder:

```sql
insert into public.profiles (id, role)
values ('YOUR_AUTH_USER_UUID'::uuid, 'admin')
on conflict (id) do update set role = 'admin';
```

A unique partial index permits only one admin. To transfer ownership, demote the existing owner and promote the replacement in a single trusted SQL transaction. There is no role-editing API in the app.

Migration 001 extends the existing notes table and preserves IDs, titles, prices, page counts, descriptions, publication status and creation dates. It backfills slugs and assigns the existing Spring Boot sample to its category. It supports either integer or UUID existing note IDs. It adds profiles, categories, note_previews, indexes, constraints, triggers and an atomic note/preview save RPC. Seventeen categories are seeded.

**Policy change:** all existing RLS policies on profiles, categories, notes and note_previews are replaced with the marketplace policies. No other application's tables are changed. Existing invalid rows (negative prices, invalid page counts, etc.) cause the migration to roll back instead of deleting data.

Before migration, the application has a read-only compatibility path for the original notes schema. Admin operations and new category/filter metadata require the migrations.

## Buckets

Migration 002 creates/configures these buckets automatically:

| Bucket        | Access                       | Limits                    |
| ------------- | ---------------------------- | ------------------------- |
| notes-pdfs    | Private; owner only          | PDF; 25 MB                |
| note-covers   | Public images; owner writes  | JPG, PNG, WebP; 5 MB      |
| note-previews | Public samples; owner writes | JPG, PNG, WebP; 5 MB each |

Covers and samples are public even when attached to a draft. Only upload intentionally shareable sample images. Full PDFs never enter a public bucket. Existing broad Storage policies are constrained by restrictive policies for these three buckets. Other buckets are unaffected.

Uploads go directly from the authenticated browser to Supabase Storage, avoiding Vercel request-body limits. The client checks signatures, type and size; bucket restrictions enforce MIME/size; the server checks admin status, object ownership/path and stored object metadata before saving. The sole owner is the trusted content author; this is not an untrusted public upload service.

Paths use owner UUID/random UUID filenames. PostgreSQL stores paths, not binaries or permanent PDF URLs. Replacement and deletion clean up old files after the database commit. Failed new uploads are cleaned up where the outcome is known. If a save response is lost, files are retained to avoid deleting a potentially committed attachment: refresh before retrying and inspect Storage for orphans. Cleanup warnings are shown to the owner.

## Environment

Existing, required (unchanged):

- NEXT_PUBLIC_SUPABASE_URL
- NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY

Set before production deployment:

- NEXT_PUBLIC_SITE_URL=https://your-real-domain.example — canonical/OpenGraph base URL.
- NEXT_PUBLIC_CONTACT_EMAIL=your-support-address — optional; until set, contact information is visibly coming soon.

No service-role key, admin secret or Razorpay credentials are needed. Do not place private secrets in NEXT_PUBLIC variables. Set Supabase Auth Site URL and permitted redirect URLs for your final deployment. Registration is not exposed by this app; provision the initial owner through the Supabase dashboard.

## Authorization and policies

- Public and regular users: read published notes, categories and samples only.
- Owner: manage notes, categories and sample records; upload/update/delete objects in the three buckets.
- Profiles: authenticated users can read only their own profile; no browser role writes.
- Server pages and every mutation verify the user with Supabase Auth and read their role from profiles.
- SQL RPC is SECURITY INVOKER and enforces owner status; RLS remains active.
- Private PDFs have no anonymous or normal-user read policy. No signed download URLs are issued.
- Proxy refreshes auth cookies on account/admin routes; protected pages independently authorize users.
- Public projections exclude PDF paths. Knowing a private path does not grant Storage access.

## Test owner upload

1. Run migrations, create/promote your owner, start npm run dev, and sign in at /login.
2. Visit /admin. Check dashboard counts and the existing Spring Boot note in /admin/notes.
3. Add a note: title/slug, description, category, decimal INR price, pages, difficulty, experience and topics.
4. Attach a PDF, cover and samples; leave Published unchecked; save.
5. Confirm the draft is absent from public /notes and its URL is unavailable in an incognito window.
6. Edit, publish, feature/popular, replace attachments and remove one sample. Verify the public page.
7. Use Unpublish and verify public removal. Delete a disposable test note after confirming the dialog.
8. Try a non-PDF, mismatched file signature and oversize file; verify the upload error.
9. Sign in as a separate regular user: /admin must reject access. Direct database and Storage writes must also fail.
10. Try reading a full PDF without an admin session: it must fail. Only cover/sample images should be public.

Existing published sample data can remain published without a PDF until you attach one. New drafts require a PDF before publication.

## Test public browsing

- Visit /, /notes, /categories and /notes/spring-boot-interview-notes.
- Search title, description, part of a topic and category name; test every filter and sorting option.
- Verify result counts, pagination, clear filters and no-results state.
- Check all Purchase buttons: informational Coming Soon dialog only, no checkout/network payment request.
- Verify mobile navigation, filter dialog, Escape/focus restoration, keyboard navigation and reduced motion.
- Check /about, /contact, /library and legal placeholder routes.
- Disconnect the database to verify a friendly error state; no raw database errors should appear.
- Test missing/unpublished slugs for 404 responses after schema setup.

## Future commerce boundary — not implemented

Add orders, order_items, payments, purchases, downloads, reviews and wishlists through later migrations. Store money in integer minor units on payment/order records and snapshot note title/price per order item. Verify Razorpay signatures server-side, process idempotent webhooks, create entitlements only after verified payment, and generate short-lived private PDF URLs only after checking the authenticated user's entitlement. Public note queries must never become the entitlement check.

Before taking real payments: complete legal policies, support contact, final domain, account onboarding, payment verification, refund workflows and end-to-end entitlement tests.

## References

Implementation follows Supabase's [SSR guidance](https://supabase.com/docs/guides/auth/server-side/creating-a-client?queryGroups=framework&framework=nextjs) and [Storage access-control model](https://supabase.com/docs/guides/storage/security/access-control).
