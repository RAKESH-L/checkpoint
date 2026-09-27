import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { getAdminNote } from "@/lib/admin";
import { PreviewCarousel } from "@/components/notes/preview-carousel";
import { NotePrice } from "@/components/notes/note-price";
import { ReviewForm } from "@/components/creators/review-form";
export default async function ReviewNote({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { supabase } = await requireAdmin();
  const note = await getAdminNote((await params).id);
  if (!note?.creator_id) notFound();
  const { data: creator, error } = await supabase
    .from("creator_profiles")
    .select("display_name,status")
    .eq("user_id", note.creator_id)
    .single();
  if (error) throw new Error("Unable to load creator.");
  return (
    <>
      <h1 className="text-3xl font-semibold break-words">{note.title}</h1>
      <p className="my-4">
        By {creator.display_name} ({creator.status})
      </p>
      <div className="grid gap-8 xl:grid-cols-2">
        <div>
          <PreviewCarousel note={note} previews={note.previews} />
        </div>
        <div className="panel break-words">
          <p className="badge">
            {note.moderation_status?.replaceAll("_", " ")}
          </p>
          <p className="my-4 whitespace-pre-wrap">{note.short_description}</p>
          <p className="my-4 whitespace-pre-wrap">{note.description}</p>
          <p className="my-4 text-sm">
            {note.category?.name} / {note.difficulty} / {note.experience_level}{" "}
            / {note.page_count} pages
          </p>
          <p className="my-4 text-sm">{note.topics.join(", ")}</p>
          <NotePrice {...note} />
          {note.pdf_path && (
            <a
              className="btn-secondary mt-5"
              href={`/api/library/${note.slug}/download`}
              target="_blank"
              rel="noreferrer"
            >
              Open private PDF for review
            </a>
          )}
          {note.rejection_reason && (
            <p className="mt-4">Previous reason: {note.rejection_reason}</p>
          )}
          <ReviewForm id={String(note.id)} kind="note" />
        </div>
      </div>
    </>
  );
}
