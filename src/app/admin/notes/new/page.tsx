import { getPdfUploadSettings } from "@/lib/upload-settings";
import { requireAdmin } from "@/lib/auth";
import { getCategories } from "@/lib/notes";
import { NoteForm } from "@/components/admin/note-form";
export default async function NewNote() {
  const { user } = await requireAdmin();
  const { limitMb } = await getPdfUploadSettings();
  const { categories, unavailable } = await getCategories();
  if (unavailable) throw new Error("Categories unavailable");
  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight">Add a new note</h1>
      <p className="mb-8 mt-3 text-slate-500">
        A new topic. A little more clarity for someone.
      </p>
      <NoteForm
        pdfUploadLimitMb={limitMb}
        categories={categories}
        userId={user.id}
      />
    </>
  );
}
