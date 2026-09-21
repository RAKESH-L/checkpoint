# Checkpoint branding and policy review

Implemented locally for review on 21 September 2026. **These branding/policy changes have not been committed, pushed, or deployed.** Preview: http://localhost:3105/about (while the local preview server is running).

## Official asset selections

All five supplied images were visually inspected and their actual dimensions/alpha channels checked.

| Source | Use | Project asset |
| --- | --- | --- |
| `main transparent logo.png` (2172 × 724, true alpha) | Desktop/mobile navbar, footer, login, compact policy header | `public/brand/checkpoint-logo.png` (1998 × 597 after removing only fully transparent outer margins) |
| `only logo.png` (1254 × 1254, true alpha) | Creator Workspace mark and icon source | `public/brand/checkpoint-mark.png` (1141 × 1197 after transparent-margin removal) |
| `a brand represent.png` (1254 × 1254, opaque PNG) | About-page artwork and social metadata image | `public/brand/checkpoint-brand-poster.png` (unchanged source) |
| `only word.png` (1672 × 941, true alpha) | Inspected; not copied because the horizontal logo covers the needed uses | None |
| `refernce logo.jpeg` (1536 × 864, opaque) | Inspected; transparent PNG preferred for UI | None |

`src/app/favicon.ico` uses the standalone symbol at 64 × 64. `src/app/icon.png` is a transparent 512 × 512 application icon. `src/app/apple-icon.png` is a 180 × 180 icon on white for Apple devices. Each fits the original symbol proportionally. No logo was redesigned, recolored, or recreated as text. No lossy compression, CSS filter, or blur is applied. Original RGBA pixels of the cropped horizontal PNG and mark were programmatically compared with their source and match exactly.

The shared Next.js Image component uses explicit dimensions, `object-contain`, automatic height, and `unoptimized` to serve the original lossless PNG. Header sizes are 168px on narrow screens and 190px on larger screens. Footer uses 208px; login uses 224px. The available source resolution exceeds logo display requirements even at the tested 2×/3× pixel densities.

**No Checkpoint logo is blurred, stretched, distorted, or visibly compressed.** This was verified at the tested desktop/mobile sizes, including screenshots; original source artwork was preserved.

## Pages and navigation

- New policy routes: `/terms`, `/privacy`, `/refund-policy`, `/delivery-policy`, `/disclaimer`.
- Improved `/about` and `/contact`; login and authenticated admin workspace use official branding.
- Shared navbar/footer updates also apply to Home, My Library, categories, notes, and other existing pages. Product cards remain focused on their existing product artwork.
- Old `/legal/terms`, `/legal/privacy`, `/legal/refund`, `/legal/disclaimer`, and `/legal/delivery` permanently redirect to the corresponding new routes. Unknown legacy slugs remain not found.
- Footer includes About, Contact Us, all five policies, marketplace navigation, feedback, official logo, support email, and the Coming Soon payment notice. Unconfigured social-network placeholders were removed.
- Application name and Open Graph site name are Checkpoint. Existing title template is retained. New page canonicals use the existing site URL configuration, with the known production URL as fallback; no localhost canonical fallback remains. File-based Next.js metadata supplies the official icons.
- Fixed policy update date is centralized: 21 September 2026. It is not regenerated during builds.

## Contact and email configuration

`src/lib/site-config.ts` centralizes brand name, individual-owner business type, India, site URL, support email, unset phone/address, and legal date. Existing `brand.ts` delegates to it.

Support email appears as a clickable mailto in the footer, Contact, About, and each policy page. It resolves from `NEXT_PUBLIC_CONTACT_EMAIL`, falling back to `checkpoint.needhelp@gmail.com`.

The local environment has no contact-email override; the fallback displays the requested address. No environment files or Vercel environment variables were changed. Setting the following manually in local `.env.local`, Vercel Production, and Vercel Preview is optional when the fallback is desired, but recommended for explicit configuration. If a Vercel override already exists with another address, update it manually because it takes precedence:

```dotenv
NEXT_PUBLIC_CONTACT_EMAIL=checkpoint.needhelp@gmail.com
```

Contact has Name, Email, Subject, and Message. Subjects cover payment/access/refunds/technical/content/account/other. The server action validates input and reuses the existing `submitFeedback` action, its honeypot, private storage/RPC, and submission restrictions; it prefixes the selected subject in the stored message. No new database schema or email-sending service was introduced. A successful form submission means the message is stored for owner review in Admin Feedback, not that an email was sent. The new UI tests intentionally do not submit production support messages; actual storage submission uses the existing feedback infrastructure and has not been exercised with a new live contact message.

## Policy scope and business information still needed

The policies reflect digital products only, personal-use licensing, no physical delivery, current Coming Soon payments, future verified access through My Library, technical refund scenarios, applicable-law exceptions, actual Supabase/Vercel services, support handling, retention, privacy requests, and no promised employment outcomes. There are no claims of incorporation, GST registration, gateway approval, sales statistics, or testimonials.

Before enabling payments or submitting gateway verification, the owner should confirm the legal merchant/owner name, appropriate business correspondence address, business/customer-care phone if required, and grievance contact details. Phone and address remain null rather than invented or exposing private home details. Gateway KYC/tax requirements depend on the real merchant setup; no GSTIN, CIN, registration number, or gateway merchant ID was invented. Review the policies and actual retention/support practices before publication. Implementation is not a certification of legal compliance or payment-gateway approval.

Official background references checked while drafting: [Department of Consumer Affairs rules](https://consumeraffairs.gov.in/pages/consumer-protection-acts) and [MeitY DPDP rules and enforcement timeline](https://www.meity.gov.in/documents/act-and-policies/digital-personal-data-protection-rules-2025-gDOxUjMtQWa?pageTitle=Digit). Applicable obligations and effective dates should be checked for the actual launch arrangement.

No placeholder logos or policy-publication placeholders remain. Existing Coming Soon notices for payments, registration, and unimplemented admin functions remain intentional.

## Verification

- `npm run lint`: passed.
- `npm run typecheck`: passed.
- `npm run build`: passed, all new routes generated successfully.
- `npm run test:browser -- --workers=2` against local production build: **9 passed, 1 intentionally skipped**. The skipped mobile duplicate is covered by the explicit wide/narrow test running once in the desktop project.
- Existing six marketplace/handwritten-benefits desktop/mobile tests passed unchanged.
- New browser checks cover all requested public pages, admin redirect for anonymous users, correct source PNG, loaded brand images, aspect ratio, no horizontal overflow, support mailto, canonical URLs, application metadata, old policy redirect, and required contact fields.
- Extra checks cover 1920px at 2× DPI and 320px at 3× DPI, alongside default desktop and iPhone-size testing.
- Authenticated admin dashboard inspected with the official mark; admin functionality still loads.
- `/favicon.ico`, `/icon.png`, `/apple-icon.png`: HTTP 200 with correct image MIME types; icon metadata present.
- Image transparency and source pixel preservation verified; desktop navbar, mobile navbar, About, Terms, footer, Contact, and narrow login screenshots inspected.
- `git diff --check`: passed.
- Initial new image checks waited on a lazy footer image before scrolling. The test was corrected to bring each lazy image into view; the final suite passes. No application image-loading defect remained.

## Screenshots

- [Desktop navbar](branding-screenshots/desktop-navbar.png)
- [Mobile navbar](branding-screenshots/mobile-navbar.png)
- [About page](branding-screenshots/about.png)
- [Terms page](branding-screenshots/terms.png)
- [Footer](branding-screenshots/footer.png)
- [Mobile Contact](branding-screenshots/mobile-contact.png)

## Files created

- `public/brand/checkpoint-logo.png`
- `public/brand/checkpoint-mark.png`
- `public/brand/checkpoint-brand-poster.png`
- `src/app/icon.png`
- `src/app/apple-icon.png`
- `src/app/contact/actions.ts`
- `src/app/terms/page.tsx`
- `src/app/privacy/page.tsx`
- `src/app/refund-policy/page.tsx`
- `src/app/delivery-policy/page.tsx`
- `src/app/disclaimer/page.tsx`
- `src/components/brand/brand-logo.tsx`
- `src/components/contact/contact-form.tsx`
- `src/components/legal/policy-page.tsx`
- `src/lib/contact.ts`
- `src/lib/legal-content.ts`
- `src/lib/site-config.ts`
- `tests/browser/branding.spec.ts`
- `docs/branding-review.md`
- `docs/branding-screenshots/desktop-navbar.png`
- `docs/branding-screenshots/mobile-navbar.png`
- `docs/branding-screenshots/about.png`
- `docs/branding-screenshots/terms.png`
- `docs/branding-screenshots/footer.png`
- `docs/branding-screenshots/mobile-contact.png`

## Files modified

- `src/app/about/page.tsx`
- `src/app/contact/page.tsx`
- `src/app/favicon.ico`
- `src/app/layout.tsx`
- `src/app/legal/[slug]/page.tsx`
- `src/app/login/page.tsx`
- `src/components/admin/sidebar.tsx`
- `src/components/layout/footer.tsx`
- `src/components/layout/navbar.tsx`
- `src/lib/brand.ts`

Pricing calculations, PDF generation, locked-preview security, upload limits, private storage, RLS, authorization, note records, payment integrations/tables, entitlements, and environment variables were not changed by this branding work.

## Previous release status (separate from this local work)

Previously authorized pricing/PDF/configurable-limit release was committed as `a6e554b3214b1420add14d0f3fb3aa8e7a0cc832`, pushed to main, and deployed successfully to https://checkpoint-sigma-three.vercel.app. Deployment ID: `dpl_FmqCvo9ndbXz56qjKtP9kmN33Sbe`, READY. Initial CLI authorization failure was resolved by specifying the existing `invincible23` team scope. No environment variables or schema were changed during deployment.

All six existing desktop/mobile browser tests passed against that production site. Authenticated production Settings, Add Note, and Edit Note loaded; all displayed the latest owner-saved 65 MB limit. The live note showed original/discounted pricing, readable preview pages, and a locked page through the functioning carousel. Payments remained Coming Soon. Public PDF metadata denial and hidden-draft queries were verified against Supabase before deployment. Actual 65–100 MB hosted uploads remain subject to the project's global Storage ceiling; no large production test file was uploaded. Bucket privacy/synchronization and larger-file preservation are covered by the isolated database tests and the owner's migration verification, rather than a direct post-deploy read of private bucket metadata.
