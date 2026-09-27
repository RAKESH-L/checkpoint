import { notFound } from "next/navigation";
import {
  requireCreator,
  getCreatorNote,
  getCreatorUploadLimit,
} from "@/lib/creators";
import { getCategories } from "@/lib/notes";
import { NoteForm } from "@/components/admin/note-form";
import { PreviewCarousel } from "@/components/notes/preview-carousel";
import { saveCreatorNote } from "@/app/creator/actions";
export default async function EditNote({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { user } = await requireCreator();
  const note = await getCreatorNote((await params).id);
  if (!note) notFound();
  if (note.moderation_status === "approved")
    return (
      <>
        <h1 className="text-3xl font-semibold break-words">{note.title}</h1>
        <p className="my-5">
          This note is approved. Contact support if it needs changes.
        </p>
        <div className="max-w-sm">
          <PreviewCarousel note={note} />
        </div>
      </>
    );
  const { limitMb } = await getCreatorUploadLimit();
  const { categories, unavailable } = await getCategories();
  if (unavailable) throw new Error("Categories unavailable.");
  return (
    <>
      <h1 className="text-3xl font-semibold">Edit your submission</h1>
      <p className="my-5 whitespace-pre-wrap">
        {note.rejection_reason || "Saving submits this note for review."}
      </p>
      <NoteForm
        note={note}
        workspace="creator"
        saveAction={saveCreatorNote}
        userId={user.id}
        categories={categories}
        pdfUploadLimitMb={limitMb}
      />
    </>
  );
}
