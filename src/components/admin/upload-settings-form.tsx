"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  ABSOLUTE_MAX_PDF_UPLOAD_MB,
  parsePdfUploadLimit,
} from "@/lib/upload-limits";
import { savePdfUploadSettings } from "@/app/admin/settings/actions";
import type { ActionState } from "@/types/marketplace";
export function UploadSettingsForm({
  limitMb,
  available,
}: {
  limitMb: number;
  available: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ActionState>({});
  const router = useRouter();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setResult({});
    try {
      parsePdfUploadLimit(form.get("pdf_upload_limit_mb"));
    } catch {
      setResult({ error: "Choose a value between 1 MB and 100 MB." });
      return;
    }
    setBusy(true);
    try {
      const response = await savePdfUploadSettings(form);
      setResult(response);
      if (!response.error) router.refresh();
    } catch {
      setResult({
        error:
          "The change could not be confirmed. Refresh settings before retrying.",
      });
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel mt-8" aria-labelledby="upload-settings-heading">
      <h2 id="upload-settings-heading" className="text-xl font-semibold">
        Upload Settings
      </h2>
      <form
        onSubmit={submit}
        aria-busy={busy}
        noValidate
        className="mt-5 space-y-4"
      >
        <label htmlFor="pdf-upload-limit" className="field-label">
          PDF Upload Limit
        </label>
        <div className="flex items-center gap-3">
          <input
            id="pdf-upload-limit"
            name="pdf_upload_limit_mb"
            type="number"
            min={1}
            max={ABSOLUTE_MAX_PDF_UPLOAD_MB}
            step={1}
            defaultValue={limitMb}
            required
            disabled={busy || !available}
            aria-describedby="pdf-limit-help pdf-limit-max"
            className="field max-w-40"
          />
          <span>MB</span>
        </div>
        <p id="pdf-limit-help" className="text-sm text-slate-600">
          Choose the maximum PDF size you want to allow for note uploads.
        </p>
        <p id="pdf-limit-max" className="text-sm text-slate-500">
          Maximum supported limit: {ABSOLUTE_MAX_PDF_UPLOAD_MB} MB
        </p>
        <p className="text-xs text-slate-500">
          Uploads also respect your Supabase project’s global file-size limit.
        </p>
        <p className="text-xs leading-6 text-slate-500">
          Applies to new and replacement PDFs. Existing files are kept. Reload
          an open note form after changing this setting.
        </p>
        {!available && (
          <p role="status" className="text-sm text-amber-800">
            Upload settings are not installed yet. Apply migration 005 to enable
            this control. The current application default is 25 MB.
          </p>
        )}
        {result.error && (
          <p
            role="alert"
            className="rounded-xl bg-red-50 p-3 text-sm text-red-700"
          >
            {result.error}
          </p>
        )}
        {result.success && (
          <p
            role="status"
            className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800"
          >
            {result.success}
          </p>
        )}
        <button
          type="submit"
          disabled={busy || !available}
          className="btn-primary"
        >
          {busy ? "Saving..." : "Save upload settings"}
        </button>
      </form>
    </section>
  );
}
