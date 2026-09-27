import Link from "next/link";
import { requireCreator } from "@/lib/creators";
export default async function MyNotes({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const { supabase, user } = await requireCreator();
  const page = Math.min(
    10000,
    Math.max(1, Math.floor(Number((await searchParams).page) || 1)),
  );
  const { data, error, count } = await supabase
    .from("notes")
    .select("id,title,moderation_status,published", { count: "exact" })
    .eq("creator_id", user.id)
    .order("created_at", { ascending: false })
    .order("id")
    .range((page - 1) * 20, page * 20 - 1);
  if (error) throw new Error("Unable to load your notes.");
  return (
    <>
      <div className="flex flex-wrap justify-between gap-4">
        <h1 className="text-3xl font-semibold">My Notes</h1>
        <Link href="/creator/notes/new" className="btn-primary">
          Upload Note
        </Link>
      </div>
      <div className="my-8 space-y-4">
        {data?.map((note) => (
          <article className="panel" key={note.id}>
            <h2 className="text-xl font-semibold break-words">{note.title}</h2>
            <p className="my-3 text-sm">
              {note.moderation_status.replaceAll("_", " ")}
              {note.moderation_status === "approved" && !note.published
                ? " - not currently published"
                : ""}
            </p>
            <Link
              className="btn-secondary"
              href={`/creator/notes/${note.id}/edit`}
            >
              {note.moderation_status === "approved"
                ? "View note"
                : "Edit and resubmit"}
            </Link>
          </article>
        ))}
        {!data?.length && (
          <p className="panel">
            Your collection starts here. Upload a note for review.
          </p>
        )}
      </div>
      <nav className="flex gap-4" aria-label="My Notes pagination">
        {page > 1 && (
          <Link href={`?page=${page - 1}`} className="btn-secondary">
            Previous
          </Link>
        )}
        {page * 20 < (count || 0) && (
          <Link href={`?page=${page + 1}`} className="btn-secondary">
            Next
          </Link>
        )}
      </nav>
    </>
  );
}
