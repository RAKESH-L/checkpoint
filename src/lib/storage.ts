import { mbToBytes, resolvePdfUploadLimit } from "./upload-limits";
export const buckets = {
  pdf: "notes-pdfs",
  cover: "note-covers",
  preview: "note-previews",
} as const;
export type UploadKind = keyof typeof buckets;
export const uploadLimits = {
  cover: 5 * 1024 * 1024,
  preview: 5 * 1024 * 1024,
};
export const allowedMimeTypes = {
  pdf: ["application/pdf"],
  cover: ["image/jpeg", "image/png", "image/webp"],
  preview: ["image/jpeg", "image/png", "image/webp"],
};
export function publicImage(
  path: string | null,
  kind: "cover" | "preview" = "cover",
) {
  if (!path || !process.env.NEXT_PUBLIC_SUPABASE_URL) return null;
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${buckets[kind]}/${path.split("/").map(encodeURIComponent).join("/")}`;
}
// Full PDFs are accessible only through the authorized library download route.

export function getUploadLimitBytes(
  kind: UploadKind,
  configuredPdfLimitMb: unknown,
) {
  return kind === "pdf"
    ? mbToBytes(resolvePdfUploadLimit(configuredPdfLimitMb))
    : uploadLimits[kind];
}
