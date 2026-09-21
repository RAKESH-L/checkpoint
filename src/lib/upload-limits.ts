export const ABSOLUTE_MAX_PDF_UPLOAD_MB = 100;
export const DEFAULT_PDF_UPLOAD_LIMIT_MB = 25;
export const mbToBytes = (mb: number) => mb * 1024 * 1024;

export function resolvePdfUploadLimit(configured: unknown): number {
  if (typeof configured !== "number" || !Number.isFinite(configured))
    return DEFAULT_PDF_UPLOAD_LIMIT_MB;
  return Math.min(
    ABSOLUTE_MAX_PDF_UPLOAD_MB,
    Math.max(1, Math.floor(configured)),
  );
}
export function parsePdfUploadLimit(value: unknown): number {
  if (typeof value !== "string" || !/^\d+$/.test(value.trim()))
    throw new Error("Choose a value between 1 MB and 100 MB.");
  const limit = Number(value);
  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > ABSOLUTE_MAX_PDF_UPLOAD_MB
  )
    throw new Error("Choose a value between 1 MB and 100 MB.");
  return limit;
}
export function validatePdfSize(size: number, configured: unknown) {
  const limit = resolvePdfUploadLimit(configured);
  if (!Number.isFinite(size) || size <= 0)
    throw new Error("Choose a PDF that is not empty.");
  if (size > mbToBytes(limit))
    throw new Error(
      `This PDF is larger than the current ${limit} MB upload limit.`,
    );
}
