import "server-only";
import { cache } from "react";
import { requireAdmin } from "@/lib/auth";
import {
  DEFAULT_PDF_UPLOAD_LIMIT_MB,
  resolvePdfUploadLimit,
} from "./upload-limits";

export const getPdfUploadSettings = cache(async () => {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase
    .from("site_settings")
    .select("pdf_upload_limit_mb,updated_at")
    .eq("id", 1)
    .maybeSingle();
  // Preserve the previous 25 MB behavior until the reviewed migration is installed.
  if (error && ["PGRST205", "42P01"].includes(error.code))
    return {
      limitMb: DEFAULT_PDF_UPLOAD_LIMIT_MB,
      available: false,
      updatedAt: "",
    };
  if (error || !data)
    throw new Error(
      "Upload settings are temporarily unavailable. Please try again.",
    );
  return {
    limitMb: resolvePdfUploadLimit(data.pdf_upload_limit_mb),
    available: true,
    updatedAt: String(data.updated_at),
  };
});
