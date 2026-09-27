"use client";
import {
  ABSOLUTE_MAX_PDF_UPLOAD_MB,
  DEFAULT_PDF_UPLOAD_LIMIT_MB,
  resolvePdfUploadLimit,
} from "@/lib/upload-limits";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { AdminNote, Category, ActionState } from "@/types/marketplace";
import { difficulties, experienceLevels } from "@/types/marketplace";
import { GeneratedImage } from "./generated-image";
import {
  openPdf,
  generatePdfImages,
  type GeneratedPdf,
} from "@/lib/pdf-previews";
import { slugify, discountLabel } from "@/lib/format";
import { uploadFile, validateUpload } from "@/lib/uploads";
import { buckets, type UploadKind } from "@/lib/storage";
import { createClient } from "@/utils/supabase/client";
import { saveNote } from "@/app/admin/notes/actions";
import { validateNoteForm } from "@/lib/validation";
export function NoteForm({
  note,
  workspace = "admin",
  saveAction = saveNote,
  categories,
  userId,
  pdfUploadLimitMb = DEFAULT_PDF_UPLOAD_LIMIT_MB,
}: {
  note?: AdminNote;
  workspace?: "admin" | "creator";
  saveAction?: (form: FormData) => Promise<ActionState>;
  categories: Category[];
  userId: string;
  pdfUploadLimitMb?: number;
}) {
  const router = useRouter();
  const effectivePdfLimit = resolvePdfUploadLimit(pdfUploadLimitMb);
  const [slug, setSlug] = useState(note?.slug || "");
  const [customSlug, setCustomSlug] = useState(Boolean(note));
  const [busy, setBusy] = useState(false);
  const [published, setPublished] = useState(note?.published ?? false);
  const [status, setStatus] = useState("");
  const [result, setResult] = useState<ActionState>({});
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [removeCover, setRemoveCover] = useState(false);
  const [pageCount, setPageCount] = useState(note?.page_count ?? 0);
  const [publicCount, setPublicCount] = useState(
    note?.public_preview_page_count ?? 2,
  );
  const [lockedCount, setLockedCount] = useState(
    note?.locked_preview_page_count ?? 2,
  );
  const [original, setOriginal] = useState(
    note?.original_price ?? note?.price ?? 15,
  );
  const [discounted, setDiscounted] = useState(
    note?.discounted_price ?? note?.price ?? 15,
  );
  const [prepared, setPrepared] = useState<GeneratedPdf | null>(null);
  const [preparing, setPreparing] = useState(false);
  const needsImages = Boolean(
    pdfFile ||
    removeCover ||
    publicCount !== (note?.public_preview_page_count ?? 0) ||
    lockedCount !== (note?.locked_preview_page_count ?? 0) ||
    (!note?.cover_path && !coverFile && (note?.pdf_path || pdfFile)),
  );
  const customerImages = [
    ...(coverFile ? [{ file: coverFile, label: "Custom cover" }] : []),
    ...(!coverFile && prepared?.cover && !prepared.previews.length
      ? [{ file: prepared.cover, label: "Generated cover" }]
      : []),
    ...(prepared?.previews ?? []).map((p) => ({
      file: p.file,
      label: `Page ${p.page_number} - ${p.preview_type === "locked" ? "Locked" : "Public"}`,
    })),
  ];
  async function selectPdf(file: File | null) {
    setPdfFile(file);
    setPrepared(null);
    setResult({});
    if (!file) {
      setPageCount(note?.page_count ?? 0);
      return;
    }
    setPreparing(true);
    try {
      const doc = await openPdf(file, effectivePdfLimit);
      setPageCount(doc.numPages);
      await doc.loadingTask.destroy();
    } catch (error) {
      setPageCount(0);
      setResult({
        error: error instanceof Error ? error.message : "Cannot read this PDF.",
      });
    } finally {
      setPreparing(false);
    }
  }
  async function prepareImages() {
    if (prepared) return prepared;
    let file = pdfFile;
    if (!file && note?.pdf_path) {
      const { data, error } = await createClient()
        .storage.from(buckets.pdf)
        .download(note.pdf_path);
      if (error || !data)
        throw new Error(
          "Could not read the private PDF. Sign in again or reselect the original PDF.",
        );
      file = new File([data], "existing.pdf", { type: "application/pdf" });
    }
    if (!file)
      throw new Error("Choose a PDF to generate its cover and previews.");
    const doc = await openPdf(
      file,
      pdfFile ? effectivePdfLimit : ABSOLUTE_MAX_PDF_UPLOAD_MB,
    );
    try {
      setPageCount(doc.numPages);
      const result = await generatePdfImages(
        doc,
        publicCount,
        lockedCount,
        !coverFile &&
          (!note?.cover_path ||
            removeCover ||
            note.cover_source === "generated"),
        setStatus,
      );
      setPrepared(result);
      return result;
    } finally {
      await doc.loadingTask.destroy();
    }
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setResult({});
    const form = new FormData(e.currentTarget);
    const uploaded: { kind: UploadKind; path: string }[] = [];
    let committed = false;
    let saveStarted = false;
    try {
      validateNoteForm(form);
      if (coverFile) await validateUpload(coverFile, "cover");
      const generated = needsImages ? await prepareImages() : null;
      if (generated) {
        form.set("page_count", String(generated.pageCount));
        validateNoteForm(form);
      }
      let pdfPath = note?.pdf_path || "",
        coverPath = note?.cover_path || "";
      let coverSource = note?.cover_source || (coverPath ? "uploaded" : null);
      const previews: {
        storage_path: string;
        page_number: number;
        preview_type: "public" | "locked";
      }[] = generated
        ? []
        : (note?.previews ?? []).map((p) => ({
            storage_path: p.storage_path,
            page_number: p.page_number,
            preview_type: p.preview_type,
          }));
      async function upload(file: File, kind: UploadKind, locked = false) {
        setStatus(`Uploading ${file.name}...`);
        const path = await uploadFile(
          file,
          kind,
          userId,
          locked,
          effectivePdfLimit,
        );
        uploaded.push({ kind, path });
        return path;
      }
      if (pdfFile) pdfPath = await upload(pdfFile, "pdf");
      if (coverFile) {
        coverPath = await upload(coverFile, "cover");
        coverSource = "uploaded";
      } else if (generated?.cover) {
        coverPath = await upload(generated.cover, "cover", publicCount === 0);
        coverSource = "generated";
      }
      for (const p of generated?.previews ?? [])
        previews.push({
          storage_path: await upload(
            p.file,
            "preview",
            p.preview_type === "locked",
          ),
          page_number: p.page_number,
          preview_type: p.preview_type,
        });
      form.set("cover_source", coverSource || "");
      form.delete("pdf");
      form.delete("cover");
      form.delete("preview_files");
      form.set("pdf_path", pdfPath);
      form.set("cover_path", coverPath);
      form.set("previews", JSON.stringify(previews));
      setStatus("Saving your note…");
      saveStarted = true;
      const response = await saveAction(form);
      if (response.error) {
        saveStarted = !response.safeToCleanup;
        throw new Error(response.error);
      }
      committed = true;
      setResult(response);
      if (response.id)
        router.push(
          `/${workspace}/notes/${response.id}/edit?saved=${response.success?.includes("cleanup") ? "cleanup" : "1"}`,
        );
      router.refresh();
    } catch (error) {
      let cleanupFailed = false;
      if (!committed && !saveStarted)
        for (const item of uploaded) {
          const { error: cleanupError } = await createClient()
            .storage.from(buckets[item.kind])
            .remove([item.path]);
          if (cleanupError) cleanupFailed = true;
        }
      setResult({
        error:
          (saveStarted
            ? "The save could not be confirmed. Refresh to check the note before retrying; uploaded files have been retained."
            : error instanceof Error
              ? error.message
              : "We couldn’t save this note.") +
          (cleanupFailed
            ? " Some uploaded files need manual cleanup in Storage."
            : ""),
      });
    } finally {
      setBusy(false);
      setStatus("");
    }
  }
  return (
    <form onSubmit={submit} className="space-y-7" aria-busy={busy}>
      <input type="hidden" name="id" value={note?.id || ""} />
      <fieldset disabled={busy || preparing} className="panel space-y-5">
        <legend className="sr-only">Note content</legend>
        <h2 className="text-lg font-semibold">The story behind the notes</h2>
        <label className="field-label">
          Title
          <input
            name="title"
            className="field mt-2"
            required
            maxLength={180}
            defaultValue={note?.title}
            onChange={(e) => {
              if (!customSlug) setSlug(slugify(e.target.value));
            }}
          />
        </label>
        <label className="field-label">
          URL slug
          <input
            name="slug"
            className="field mt-2"
            required
            maxLength={180}
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
            value={slug}
            onChange={(e) => {
              setCustomSlug(true);
              setSlug(e.target.value);
            }}
          />
          <span className="mt-2 block text-xs font-normal text-slate-500">
            Lowercase words separated by hyphens. Changing a published slug
            changes its URL.
          </span>
        </label>
        <label className="field-label">
          Short description
          <textarea
            name="short_description"
            className="field mt-2"
            rows={2}
            maxLength={300}
            defaultValue={note?.short_description}
          />
        </label>
        <label className="field-label">
          Full description
          <textarea
            name="description"
            className="field mt-2"
            rows={6}
            maxLength={20000}
            defaultValue={note?.description || ""}
          />
        </label>
        <div className="grid gap-5 sm:grid-cols-2">
          <label className="field-label">
            Category
            <select
              name="category_id"
              className="field mt-2"
              required
              defaultValue={note?.category_id || ""}
            >
              <option value="">Choose a category</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field-label">
            Original Price (INR)
            <input
              name="original_price"
              type="number"
              min="0.01"
              max="9999999999.99"
              step="0.01"
              required
              className="field mt-2"
              value={original}
              onChange={(e) => setOriginal(Number(e.target.value))}
            />
          </label>
          <label className="field-label">
            Discounted Price (INR)
            <input
              name="discounted_price"
              type="number"
              min="0.01"
              max={original}
              step="0.01"
              required
              className="field mt-2"
              value={discounted}
              onChange={(e) => setDiscounted(Number(e.target.value))}
            />
            {original > discounted && discounted > 0 && (
              <span className="mt-2 block text-xs text-emerald-700">
                You are offering {discountLabel(original, discounted)}
                discount
              </span>
            )}
          </label>
          <label className="field-label">
            Page count
            <input
              name="page_count"
              type="number"
              readOnly
              required
              min="1"
              className="field mt-2 bg-slate-50"
              value={pageCount || ""}
            />
            <span className="mt-2 block text-xs text-slate-500">
              {pageCount
                ? `${pageCount} pages detected`
                : "Choose a PDF to detect its page count."}
            </span>
          </label>
          <label className="field-label">
            Difficulty
            <select
              name="difficulty"
              className="field mt-2"
              defaultValue={note?.difficulty || "Beginner"}
            >
              {difficulties.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label className="field-label">
            Target experience
            <select
              name="experience_level"
              className="field mt-2"
              defaultValue={note?.experience_level || "All Levels"}
            >
              {experienceLevels.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        </div>
        <label className="field-label">
          Topics covered
          <textarea
            name="topics"
            className="field mt-2"
            rows={3}
            defaultValue={note?.topics.join("\n")}
          />
          <span className="mt-2 block text-xs font-normal text-slate-500">
            One topic per line, or separate with commas. Up to 40 topics.
          </span>
        </label>
      </fieldset>
      <fieldset disabled={busy || preparing} className="panel space-y-5">
        <legend className="sr-only">Files and images</legend>
        <h2 className="text-lg font-semibold">Files & first impressions</h2>
        <label className="field-label">
          Private PDF
          <input
            name="pdf"
            type="file"
            accept="application/pdf,.pdf"
            onChange={(e) => void selectPdf(e.target.files?.[0] ?? null)}
            className="field mt-2"
          />
          <span className="mt-2 block text-xs font-normal text-slate-500">
            PDF only · up to {effectivePdfLimit} MB.{" "}
            {note?.pdf_path
              ? "A private PDF is attached. Choose a file to replace it."
              : "Required before publishing a new note."}
          </span>
        </label>
        <label className="field-label">
          Cover image
          <input
            name="cover"
            onChange={(e) => {
              setCoverFile(e.target.files?.[0] ?? null);
              setPrepared(null);
            }}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="field mt-2"
          />
          <span className="mt-2 block text-xs font-normal text-slate-500">
            Optional. If no cover image is uploaded, the first page of the PDF
            will automatically be used as the note cover. With zero public
            pages, that cover is obscured. JPG, PNG or WebP, up to 5 MB.
          </span>
        </label>
        {note?.cover_path && (
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input
              type="checkbox"
              checked={removeCover}
              onChange={(e) => {
                setRemoveCover(e.target.checked);
                setPrepared(null);
              }}
            />
            Replace existing cover with PDF page 1 (a new custom upload takes
            priority)
          </label>
        )}
        <div className="grid gap-5 sm:grid-cols-2">
          <label className="field-label">
            Public Preview Pages
            <input
              className="field mt-2"
              name="public_preview_page_count"
              type="number"
              min="0"
              max={Math.min(pageCount, 100)}
              step="1"
              required
              value={publicCount}
              onChange={(e) => {
                setPublicCount(Number(e.target.value));
                setPrepared(null);
              }}
            />
          </label>
          <label className="field-label">
            Locked Preview Pages
            <input
              className="field mt-2"
              name="locked_preview_page_count"
              type="number"
              min="0"
              max={Math.min(pageCount, 100)}
              step="1"
              required
              value={lockedCount}
              onChange={(e) => {
                setLockedCount(Number(e.target.value));
                setPrepared(null);
              }}
            />
          </label>
        </div>
        <p className="text-xs leading-6 text-slate-500">
          2 public + 2 locked means users can read pages 1-2 and see obscured
          versions of pages 3-4. At most 100 preview pages per note. Only
          selected pages are processed. Cover and preview images are public,
          including for drafts; the original PDF stays private.
        </p>
        <button
          type="button"
          className="btn-secondary"
          onClick={async () => {
            setPreparing(true);
            setResult({});
            try {
              await prepareImages();
            } catch (error) {
              setResult({
                error:
                  error instanceof Error
                    ? error.message
                    : "Could not prepare previews.",
              });
            } finally {
              setPreparing(false);
              setStatus("");
            }
          }}
        >
          Prepare customer preview
        </button>
        {customerImages.length > 0 && (
          <section aria-label="Customer preview">
            <h3 className="mb-3 font-semibold">Customer Preview</h3>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              {customerImages.map((image) => (
                <figure
                  key={image.label}
                  className="rounded-xl border border-slate-200 p-2"
                >
                  <div className="relative aspect-[3/4]">
                    <GeneratedImage file={image.file} label={image.label} />
                  </div>
                  <figcaption className="mt-2 text-xs">
                    {image.label}
                  </figcaption>
                </figure>
              ))}
            </div>
          </section>
        )}
      </fieldset>
      {workspace === "admin" ? (
        <fieldset disabled={busy || preparing} className="panel">
          <legend className="sr-only">Publication options</legend>
          <h2 className="mb-4 text-lg font-semibold">Ready for the shelf?</h2>
          <div className="flex flex-wrap gap-6">
            {[
              ["published", "Published", note?.published],
              ["featured", "Featured", note?.featured],
              ["popular", "Popular", note?.popular],
            ].map(([name, label, checked]) => (
              <label
                key={String(name)}
                className="flex min-h-11 items-center gap-3 text-sm"
              >
                <input
                  type="checkbox"
                  name={String(name)}
                  defaultChecked={Boolean(checked)}
                  onChange={(e) => {
                    if (name === "published") setPublished(e.target.checked);
                  }}
                />
                {label}
              </label>
            ))}
          </div>
          <p className="mt-3 text-xs text-slate-500">
            Leave Published unchecked to save a private draft.
          </p>
        </fieldset>
      ) : (
        <p className="panel text-sm text-slate-600">
          Your note will be submitted for admin review. Only approved notes can
          be purchased. Approved notes cannot be edited in this phase.
        </p>
      )}
      {status && (
        <p role="status" className="text-sm text-indigo-600">
          {status}
        </p>
      )}
      {result.error && (
        <p
          role="alert"
          className="rounded-xl bg-red-50 p-4 text-sm text-red-700"
        >
          {result.error}
        </p>
      )}
      {result.success && (
        <p
          role="status"
          className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800"
        >
          {result.success}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <button
          disabled={busy || preparing || !categories.length}
          className="btn-primary"
        >
          {busy
            ? "Saving…"
            : workspace === "creator"
              ? "Submit for review"
              : published
                ? "Publish Note"
                : "Save Draft"}
        </button>
        <Link href={`/${workspace}/notes`} className="btn-secondary">
          Back to notes
        </Link>
      </div>
    </form>
  );
}
