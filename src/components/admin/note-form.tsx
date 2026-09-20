"use client";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { AdminNote, Category, ActionState } from "@/types/marketplace";
import { difficulties, experienceLevels } from "@/types/marketplace";
import { slugify } from "@/lib/format";
import { uploadFile, validateUpload } from "@/lib/uploads";
import { buckets, type UploadKind } from "@/lib/storage";
import { createClient } from "@/utils/supabase/client";
import { saveNote } from "@/app/admin/notes/actions";
import { validateNoteForm } from "@/lib/validation";
export function NoteForm({
  note,
  categories,
  userId,
}: {
  note?: AdminNote;
  categories: Category[];
  userId: string;
}) {
  const router = useRouter();
  const [slug, setSlug] = useState(note?.slug || "");
  const [customSlug, setCustomSlug] = useState(Boolean(note));
  const [busy, setBusy] = useState(false);
  const [published, setPublished] = useState(note?.published ?? false);
  const [status, setStatus] = useState("");
  const [result, setResult] = useState<ActionState>({});
  const [keptPreviews, setKeptPreviews] = useState(note?.previews || []);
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
      const pdf = form.get("pdf"),
        cover = form.get("cover");
      const previewFiles = form
        .getAll("preview_files")
        .filter((f): f is File => f instanceof File && f.size > 0);
      if (previewFiles.length + keptPreviews.length > 12)
        throw new Error("Use no more than 12 preview images.");
      const candidates: { file: File; kind: UploadKind }[] = [];
      if (pdf instanceof File && pdf.size)
        candidates.push({ file: pdf, kind: "pdf" });
      if (cover instanceof File && cover.size)
        candidates.push({ file: cover, kind: "cover" });
      previewFiles.forEach((file) =>
        candidates.push({ file, kind: "preview" }),
      );
      for (const c of candidates) await validateUpload(c.file, c.kind);
      let pdfPath = note?.pdf_path || "",
        coverPath = note?.cover_path || "";
      const previews = keptPreviews.map((p) => p.storage_path);
      for (const [index, c] of candidates.entries()) {
        setStatus(`Uploading file ${index + 1} of ${candidates.length}…`);
        const path = await uploadFile(c.file, c.kind, userId);
        uploaded.push({ kind: c.kind, path });
        if (c.kind === "pdf") pdfPath = path;
        else if (c.kind === "cover") coverPath = path;
        else previews.push(path);
      }
      form.delete("pdf");
      form.delete("cover");
      form.delete("preview_files");
      form.set("pdf_path", pdfPath);
      form.set("cover_path", coverPath);
      form.set("previews", JSON.stringify(previews));
      setStatus("Saving your note…");
      saveStarted = true;
      const response = await saveNote(form);
      if (response.error) {
        saveStarted = !response.safeToCleanup;
        throw new Error(response.error);
      }
      committed = true;
      setResult(response);
      if (response.id)
        router.push(
          `/admin/notes/${response.id}/edit?saved=${response.success?.includes("cleanup") ? "cleanup" : "1"}`,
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
      <fieldset disabled={busy} className="panel space-y-5">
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
            Price (INR)
            <input
              name="price"
              type="number"
              min="0"
              max="9999999999.99"
              step="0.01"
              required
              className="field mt-2"
              defaultValue={note?.price ?? 15}
            />
            <span className="mt-2 block text-xs font-normal text-slate-500">
              ₹10–₹20 is a useful starting range; any valid price is supported.
            </span>
          </label>
          <label className="field-label">
            Page count
            <input
              name="page_count"
              type="number"
              min="1"
              max="100000"
              step="1"
              required
              className="field mt-2"
              defaultValue={note?.page_count || ""}
            />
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
      <fieldset disabled={busy} className="panel space-y-5">
        <legend className="sr-only">Files and images</legend>
        <h2 className="text-lg font-semibold">Files & first impressions</h2>
        <label className="field-label">
          Private PDF
          <input
            name="pdf"
            type="file"
            accept="application/pdf,.pdf"
            className="field mt-2"
          />
          <span className="mt-2 block text-xs font-normal text-slate-500">
            PDF only · up to 25 MB.{" "}
            {note?.pdf_path
              ? "A private PDF is attached. Choose a file to replace it."
              : "Required before publishing a new note."}
          </span>
        </label>
        <label className="field-label">
          Cover image
          <input
            name="cover"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="field mt-2"
          />
          <span className="mt-2 block text-xs font-normal text-slate-500">
            JPG, PNG, WebP · up to 5 MB.{" "}
            {note?.cover_path
              ? "A cover is attached. Choose a file to replace it."
              : ""}
          </span>
        </label>
        <label className="field-label">
          Preview / sample images
          <input
            name="preview_files"
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            className="field mt-2"
          />
          <span className="mt-2 block text-xs font-normal text-slate-500">
            Up to 12 total, 5 MB each. Upload only pages you want to make
            public. Covers and samples remain public even for draft notes.
          </span>
        </label>
        {keptPreviews.length > 0 && (
          <ul className="space-y-2">
            {keptPreviews.map((p, i) => (
              <li
                key={p.id}
                className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-2 text-sm"
              >
                <span>Existing sample {i + 1}</span>
                <button
                  type="button"
                  className="min-h-11 px-2 text-red-700"
                  onClick={() =>
                    setKeptPreviews(
                      keptPreviews.filter((item) => item.id !== p.id),
                    )
                  }
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </fieldset>
      <fieldset disabled={busy} className="panel">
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
        <button disabled={busy || !categories.length} className="btn-primary">
          {busy ? "Saving…" : published ? "Publish Note" : "Save Draft"}
        </button>
        <Link href="/admin/notes" className="btn-secondary">
          Back to notes
        </Link>
      </div>
    </form>
  );
}
