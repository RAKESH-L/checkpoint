import { AccountNavigationProvider } from "@/components/auth/account-navigation-provider";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { CreatorProfileForm } from "@/components/creators/profile-form";
import {
  BeneficiaryForm,
  PayoutMethodCard,
} from "@/components/creators/payout-forms";
import { PayoutPolicyForm } from "@/components/admin/payout-control";
import { ReviewForm } from "@/components/creators/review-form";
import { NoteCard } from "@/components/notes/note-card";
import { PurchaseButton } from "@/components/notes/purchase-button";
import { AccountLinks } from "@/components/auth/account-links";
import { AuthForm, type AuthMode } from "@/components/auth/auth-form";
import { AuthShell } from "@/components/auth/auth-shell";
import { UploadSettingsForm } from "@/components/admin/upload-settings-form";
import { CheckoutButton } from "@/components/payments/checkout-button";
import { validateUpload } from "@/lib/uploads";
import { createRoot } from "react-dom/client";
import { NoteForm } from "@/components/admin/note-form";
import {
  PreviewCarousel,
  noteSlides,
} from "@/components/notes/preview-carousel";
import { NotePrice } from "@/components/notes/note-price";
import { openPdf, generatePdfImages } from "@/lib/pdf-previews";
import type { Note, AdminNote } from "@/types/marketplace";
const owner = "00000000-0000-4000-8000-000000000001";
const note: Note = {
  id: 1,
  title: "Preview test notes",
  slug: "preview-test",
  short_description: "Test",
  description: "Test",
  price: 15,
  original_price: 20,
  discounted_price: 15,
  page_count: 6,
  category_id: owner,
  difficulty: "Beginner",
  experience_level: "All Levels",
  topics: [],
  cover_path: "cover.webp",
  cover_source: "generated",
  public_preview_page_count: 2,
  locked_preview_page_count: 2,
  featured: false,
  popular: false,
  published: true,
  created_at: "2026-01-01",
  updated_at: "2026-01-01",
  category: null,
  previews: Array.from({ length: 4 }, (_, i) => ({
    id: String(i),
    storage_path: `page-${i + 1}${i < 2 ? "" : "-locked"}.webp`,
    position: i,
    page_number: i + 1,
    preview_type: i < 2 ? "public" : "locked",
  })),
};
Object.assign(window, {
  testSignedIn:
    location.pathname === "/account" ||
    (location.pathname === "/navigation" &&
      new URLSearchParams(location.search).get("state") !== "visitor"),
  pdfApi: { openPdf, generatePdfImages },
  validateUpload,
  settingsSaved: null,
  noteSlides,
  testNote: note,
  uploads: [],
  removals: [],
  saved: null,
  failUploadAt: 0,
  failSave: false,
});
const configuredLimit = Number(
  new URLSearchParams(location.search).get("limit") || 25,
);
const editing = new URLSearchParams(location.search).has("edit");
const checkoutMode = new URLSearchParams(location.search).get("checkout");
const authModes: Record<string, AuthMode> = {
  "/login": "signin",
  "/signup": "signup",
  "/forgot-password": "forgot",
  "/reset-password": "reset",
};
const authMode = authModes[location.pathname];
const authNext =
  new URLSearchParams(location.search).get("next") ||
  "/notes/preview-test?checkout=1";
const resumed =
  location.pathname === "/notes/preview-test" &&
  new URLSearchParams(location.search).get("checkout") === "1";
createRoot(document.getElementById("root")!).render(
  <AccountNavigationProvider>
    {location.pathname === "/navigation" ? (
      <>
        <Navbar />
        <main className="min-h-40">Navigation fixture</main>
        <Footer />
      </>
    ) : location.pathname === "/creator-payouts-test" ? (
      <main className="mx-auto max-w-6xl space-y-6 p-4">
        <h1 className="text-3xl font-semibold">Earnings & payouts</h1>
        <div className="grid gap-5 lg:grid-cols-2">
          <PayoutMethodCard method="easy_split" selected={false} />
          <PayoutMethodCard method="pg_payouts" selected={true} />
        </div>
        <BeneficiaryForm
          enabled={new URLSearchParams(location.search).has("enabled")}
        />
      </main>
    ) : location.pathname === "/admin-payouts-test" ? (
      <main className="mx-auto max-w-2xl p-4">
        <PayoutPolicyForm
          environment={
            new URLSearchParams(location.search).has("production")
              ? "production"
              : "sandbox"
          }
          mode={null}
          fixedMinor={null}
          commission={null}
          hold={null}
        />
      </main>
    ) : location.pathname === "/creator-profile-test" ? (
      <main className="mx-auto max-w-4xl p-5">
        <h1 className="text-3xl font-semibold">Creator application</h1>
        <CreatorProfileForm />
      </main>
    ) : location.pathname === "/creator-review-test" ? (
      <main className="mx-auto max-w-4xl p-5">
        <h1 className="text-3xl font-semibold">Review creator</h1>
        <ReviewForm id="fixture" kind="creator" />
      </main>
    ) : location.pathname === "/creator-upload-test" ? (
      <main className="mx-auto max-w-5xl p-5">
        <h1 className="text-3xl font-semibold">Upload handwritten notes</h1>
        <NoteForm
          workspace="creator"
          userId={owner}
          categories={[
            { id: owner, name: "Java", slug: "java", description: "" },
          ]}
          saveAction={async (form) => {
            Object.assign(window, { saved: Object.fromEntries(form) });
            return { success: "Submitted for review" };
          }}
        />
      </main>
    ) : location.pathname === "/creator-card-test" ? (
      <main className="max-w-sm p-5">
        <NoteCard note={{ ...note, creator_name: "Test Creator" }} />
      </main>
    ) : new URLSearchParams(location.search).has("card-readiness") ? (
      <main className="mx-auto max-w-6xl space-y-8 p-4">
        {["Homepage cards", "Explore Notes cards"].map((label) => (
          <section key={label} aria-label={label} className="max-w-sm">
            <NoteCard
              note={note}
              purchaseHref={
                new URLSearchParams(location.search).get("card-readiness") ===
                "ready"
                  ? `/notes/${note.slug}?checkout=1`
                  : undefined
              }
            />
          </section>
        ))}
        <section aria-label="Note detail purchase">
          <PurchaseButton
            context={{
              enabled:
                new URLSearchParams(location.search).get("card-readiness") ===
                "ready",
              mode: "production",
              signedIn: false,
              purchased: false,
              noteSlug: note.slug,
              noteTitle: note.title,
              originalPrice: 20,
              discountedPrice: 15,
            }}
          />
        </section>
      </main>
    ) : location.pathname === "/account" ? (
      <nav aria-label="Account">
        <AccountLinks />
      </nav>
    ) : authMode ? (
      <AuthShell
        title={authMode === "signup" ? "Make your next move" : "Welcome back"}
        description="Your notes and next opportunity are waiting."
        mode={
          authMode === "signup"
            ? "signup"
            : authMode === "signin"
              ? "signin"
              : undefined
        }
        next={authNext}
      >
        <AuthForm
          mode={authMode}
          next={authNext}
          googleEnabled={new URLSearchParams(location.search).has("google")}
        />
      </AuthShell>
    ) : resumed ? (
      <CheckoutButton
        context={{
          enabled: true,
          mode: "sandbox",
          signedIn: true,
          purchased: false,
          noteSlug: "preview-test",
          noteTitle: note.title,
          originalPrice: checkoutMode === "equal" ? 28.99 : 39,
          discountedPrice: checkoutMode === "equal" ? 28.99 : 28.99,
        }}
        autoOpen
      />
    ) : checkoutMode ? (
      <main className="mx-auto max-w-md p-5">
        <h1 className="mb-6 text-3xl font-semibold">Checkout test</h1>
        <CheckoutButton
          context={{
            enabled: true,
            mode: "sandbox",
            signedIn: checkoutMode !== "logged-out",
            purchased: checkoutMode === "purchased",
            noteSlug: "preview-test",
            noteTitle: note.title,
            originalPrice: checkoutMode === "equal" ? 28.99 : 39,
            discountedPrice: 28.99,
          }}
          autoOpen={checkoutMode === "resume"}
        />
      </main>
    ) : (
      <main className="mx-auto max-w-6xl space-y-8 p-4">
        <section aria-label="Discount price">
          <NotePrice price={15} original_price={20} discounted_price={15} />
        </section>
        <section aria-label="Equal price">
          <NotePrice price={15} original_price={15} discounted_price={15} />
        </section>
        <div className="max-w-sm">
          <PreviewCarousel note={note} />
        </div>
        <UploadSettingsForm limitMb={configuredLimit} available={true} />
        <NoteForm
          pdfUploadLimitMb={configuredLimit}
          note={
            editing
              ? ({
                  ...note,
                  pdf_path: `${owner}/original.pdf`,
                  cover_source: "uploaded",
                  previews: note.previews!,
                } as AdminNote)
              : undefined
          }
          userId={owner}
          categories={[
            { id: owner, name: "Java", slug: "java", description: "" },
          ]}
        />
      </main>
    )}
  </AccountNavigationProvider>,
);
