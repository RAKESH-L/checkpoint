import type { openPdf, generatePdfImages } from "../../src/lib/pdf-previews";
import type { noteSlides } from "../../src/components/notes/preview-carousel";
import type { validateUpload } from "../../src/lib/uploads";
import type { Note } from "../../src/types/marketplace";
declare global {
  interface Window {
    validateUpload: typeof validateUpload;
    settingsSaved: number | null;
    pdfApi: {
      openPdf: typeof openPdf;
      generatePdfImages: typeof generatePdfImages;
    };
    noteSlides: typeof noteSlides;
    testNote: Note;
    uploads: { bucket: string; path: string; file: File }[];
    removals: { bucket: string; paths: string[] }[];
    saved: Record<string, FormDataEntryValue> | null;
    failUploadAt: number;
    failSave: boolean;
    existingPdf?: File;
  }
}
