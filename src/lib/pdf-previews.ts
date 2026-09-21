import { DEFAULT_PDF_UPLOAD_LIMIT_MB } from "./upload-limits";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { validateUpload } from "./uploads";

export type GeneratedPage = {
  file: File;
  page_number: number;
  preview_type: "public" | "locked";
};
export type GeneratedPdf = {
  cover: File | null;
  previews: GeneratedPage[];
  pageCount: number;
};

export async function openPdf(
  file: File,
  pdfLimitMb = DEFAULT_PDF_UPLOAD_LIMIT_MB,
): Promise<PDFDocumentProxy> {
  await validateUpload(file, "pdf", pdfLimitMb);
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
  const loading = pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    cMapUrl: "/pdfjs/cmaps/",
    cMapPacked: true,
    standardFontDataUrl: "/pdfjs/standard_fonts/",
    wasmUrl: "/pdfjs/wasm/",
    stopAtErrors: true,
  });
  // Reject explicitly: destroying a password task alone may leave its promise pending.
  let rejectPassword: (error: Error) => void = () => {};
  const password = new Promise<never>((_, reject) => {
    rejectPassword = reject;
  });
  loading.onPassword = () =>
    rejectPassword(new Error("Password-protected PDF"));
  try {
    const doc = await Promise.race([loading.promise, password]);
    if (!doc.numPages) {
      await doc.loadingTask.destroy();
      throw new Error();
    }
    return doc;
  } catch {
    await loading.destroy();
    throw new Error(
      "This PDF cannot be read. Choose a valid, unencrypted PDF without password protection.",
    );
  }
}

/** Only an irreversible, tiny pixel grid is exported for locked pages. */
export function obscurePage(canvas: HTMLCanvasElement) {
  const small = document.createElement("canvas");
  small.width = 12;
  small.height = 16;
  const tiny = small.getContext("2d");
  const context = canvas.getContext("2d");
  if (!tiny || !context)
    throw new Error("Your browser could not generate preview images.");
  tiny.drawImage(canvas, 0, 0, 12, 16);
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingEnabled = false;
  context.drawImage(small, 0, 0, canvas.width, canvas.height);
  context.fillStyle = "rgba(238,242,255,0.45)";
  context.fillRect(0, 0, canvas.width, canvas.height);
  small.width = small.height = 0;
}
function imageFile(canvas: HTMLCanvasElement, name: string): Promise<File> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => {
        if (!blob)
          return reject(
            new Error(
              "Could not generate a preview image. Try another browser.",
            ),
          );
        resolve(new File([blob], name, { type: blob.type }));
      },
      "image/webp",
      0.82,
    ),
  );
}
export async function generatePdfImages(
  doc: PDFDocumentProxy,
  publicCount: number,
  lockedCount: number,
  coverNeeded: boolean,
  onProgress: (message: string) => void,
): Promise<GeneratedPdf> {
  const total = publicCount + lockedCount;
  if (
    ![publicCount, lockedCount].every((n) => Number.isInteger(n) && n >= 0) ||
    total > Math.min(doc.numPages, 100)
  )
    throw new Error(
      `Choose at most ${Math.min(doc.numPages, 100)} preview pages in total. This PDF has ${doc.numPages} pages.`,
    );
  const result: GeneratedPdf = {
    cover: null,
    previews: [],
    pageCount: doc.numPages,
  };
  for (
    let number = 1;
    number <= Math.max(coverNeeded ? 1 : 0, total);
    number++
  ) {
    onProgress(
      `Preparing page ${number} of ${Math.max(coverNeeded ? 1 : 0, total)}...`,
    );
    const page = await doc.getPage(number);
    const initial = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({
      scale: Math.min(1200 / initial.width, 1600 / initial.height),
    });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    try {
      await page.render({ canvas, viewport, background: "white" }).promise;
      // With zero public previews, the generated cover is also obscured.
      // A clear page-1 cover must never bypass a locked page-1 selection.
      const locked = number > publicCount;
      if (locked) obscurePage(canvas);
      const file = await imageFile(
        canvas,
        `page-${number}${locked ? "-locked" : ""}.webp`,
      );
      if (number === 1 && coverNeeded) result.cover = file;
      if (number <= total)
        result.previews.push({
          file,
          page_number: number,
          preview_type: locked ? "locked" : "public",
        });
    } catch {
      throw new Error(
        `Could not render PDF page ${number}. Try a different PDF.`,
      );
    } finally {
      canvas.width = canvas.height = 0;
      page.cleanup();
    }
  }
  return result;
}
