import { requireCreator, getCreatorUploadLimit } from "@/lib/creators";
import { getCategories } from "@/lib/notes";
import { NoteForm } from "@/components/admin/note-form";
import { saveCreatorNote } from "@/app/creator/actions";
export default async function UploadNote() {
  const { user } = await requireCreator();
  const { limitMb } = await getCreatorUploadLimit();
  const { categories, unavailable } = await getCategories();
  if (unavailable) throw new Error("Categories unavailable.");
  return (
    <>
      <h1 className="text-3xl font-semibold">Upload handwritten notes</h1>
      <p className="my-5 text-slate-600">
        Prepare your PDF and sample pages. Every submission is reviewed before
        publication.
      </p>
      <NoteForm
        workspace="creator"
        saveAction={saveCreatorNote}
        userId={user.id}
        categories={categories}
        pdfUploadLimitMb={limitMb}
      />
    </>
  );
}
