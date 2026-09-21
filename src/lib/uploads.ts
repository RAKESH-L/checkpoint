import { DEFAULT_PDF_UPLOAD_LIMIT_MB, validatePdfSize } from "./upload-limits";
import { createClient } from "@/utils/supabase/client";
import {
  buckets,
  getUploadLimitBytes,
  allowedMimeTypes,
  type UploadKind,
} from "@/lib/storage";
export async function validateUpload(
  file: File,
  kind: UploadKind,
  pdfLimitMb = DEFAULT_PDF_UPLOAD_LIMIT_MB,
) {
  if (kind === "pdf") validatePdfSize(file.size, pdfLimitMb);
  const maxBytes = getUploadLimitBytes(kind, pdfLimitMb);
  if (!file.size || file.size > maxBytes)
    throw new Error(`${file.name}: maximum ${maxBytes / 1024 / 1024} MB.`);
  if (!allowedMimeTypes[kind].includes(file.type))
    throw new Error(`${file.name}: unsupported file type.`);
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const prefix = new TextDecoder().decode(bytes);
  const pdf = prefix.startsWith("%PDF-");
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const png =
    bytes[0] === 0x89 &&
    prefix.slice(1, 4) === "PNG" &&
    bytes[4] === 13 &&
    bytes[5] === 10;
  const webp = prefix.startsWith("RIFF") && prefix.slice(8, 12) === "WEBP";
  if (
    !(kind === "pdf"
      ? pdf
      : (file.type === "image/jpeg" && jpeg) ||
        (file.type === "image/png" && png) ||
        (file.type === "image/webp" && webp))
  )
    throw new Error(
      `${file.name}: file contents do not match the selected format.`,
    );
}
export async function uploadFile(
  file: File,
  kind: UploadKind,
  userId: string,
  locked = false,
  pdfLimitMb = DEFAULT_PDF_UPLOAD_LIMIT_MB,
) {
  await validateUpload(file, kind, pdfLimitMb);
  const extension =
    kind === "pdf"
      ? "pdf"
      : file.type === "image/jpeg"
        ? "jpg"
        : file.type === "image/png"
          ? "png"
          : "webp";
  const path = `${userId}/${crypto.randomUUID()}${locked ? "-locked" : ""}.${extension}`;
  const { error } = await createClient()
    .storage.from(buckets[kind])
    .upload(path, file, { contentType: file.type, upsert: false });
  if (error)
    throw new Error(
      `Could not upload ${file.name}. Check your connection and try again.`,
    );
  return path;
}
