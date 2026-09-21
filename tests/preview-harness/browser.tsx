import { UploadSettingsForm } from "@/components/admin/upload-settings-form";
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
createRoot(document.getElementById("root")!).render(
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
      categories={[{ id: owner, name: "Java", slug: "java", description: "" }]}
    />
  </main>,
);
