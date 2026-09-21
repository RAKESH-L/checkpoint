import { getPdfUploadSettings } from "@/lib/upload-settings";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { getAdminNote } from "@/lib/admin";
import { getCategories } from "@/lib/notes";
import { NoteForm } from "@/components/admin/note-form";
import { Toast } from "@/components/ui/toast";
export default async function EditNote({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string }>;
}) {
  const { user } = await requireAdmin();
  const { limitMb } = await getPdfUploadSettings();
  const { id } = await params;
  const [note, { categories, unavailable }, { saved }] = await Promise.all([
    getAdminNote(id),
    getCategories(),
    searchParams,
  ]);
  if (!note) notFound();
  if (unavailable) throw new Error("Categories unavailable");
  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight">Edit your note</h1>
      <p className="mb-8 mt-3 text-slate-500">
        Keep the details, files, and publication settings up to date.
      </p>
      {saved && (
        <p
          role="status"
          className="mb-5 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800"
        >
          {saved === "cleanup"
            ? "Note saved. Some replaced files need manual cleanup in Storage."
            : "Your note has been saved."}
        </p>
      )}
      {saved && (
        <Toast
          key={`toast-${note.updated_at}`}
          message={
            saved === "cleanup"
              ? "Note saved. Check Storage for files that could not be removed."
              : "Your note has been saved."
          }
        />
      )}
      <NoteForm
        key={`form-${note.updated_at}-${limitMb}`}
        pdfUploadLimitMb={limitMb}
        note={note}
        categories={categories}
        userId={user.id}
      />
    </>
  );
}
