import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
export default async function NoteReviews({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; page?: string }>;
}) {
  const { supabase } = await requireAdmin();
  const params = await searchParams;
  const status = ["pending_review", "approved", "rejected"].includes(
    params.status || "",
  )
    ? params.status!
    : "pending_review";
  const page = Math.min(
    10000,
    Math.max(1, Math.floor(Number(params.page) || 1)),
  );
  const { data, error, count } = await supabase
    .from("notes")
    .select("id,title,moderation_status,creator_id,published", {
      count: "exact",
    })
    .not("creator_id", "is", null)
    .eq("moderation_status", status)
    .order("created_at", { ascending: false })
    .order("id")
    .range((page - 1) * 20, page * 20 - 1);
  return (
    <>
      <h1 className="text-3xl font-semibold">Note Reviews</h1>
      <nav aria-label="Review status" className="my-6 flex flex-wrap gap-3">
        {["pending_review", "approved", "rejected"].map((s) => (
          <Link
            key={s}
            href={`?status=${s}`}
            className={status === s ? "btn-primary" : "btn-secondary"}
          >
            {s.replaceAll("_", " ")}
          </Link>
        ))}
      </nav>
      {error ? (
        <p role="alert" className="panel">
          Note reviews are unavailable. Check database setup.
        </p>
      ) : (
        <div className="space-y-4">
          {data?.map((n) => (
            <article className="panel" key={n.id}>
              <h2 className="text-xl font-semibold break-words">{n.title}</h2>
              <p className="my-3 text-sm">
                {n.moderation_status.replaceAll("_", " ")}
              </p>
              <Link
                href={`/admin/note-reviews/${n.id}`}
                className="btn-secondary"
              >
                Review note
              </Link>
            </article>
          ))}
          {!data?.length && <p className="panel">No notes in this queue.</p>}
        </div>
      )}
      <nav aria-label="Review pagination" className="mt-6 flex gap-4">
        {page > 1 && (
          <Link
            className="btn-secondary"
            href={`?status=${status}&page=${page - 1}`}
          >
            Previous
          </Link>
        )}
        {page * 20 < (count || 0) && (
          <Link
            className="btn-secondary"
            href={`?status=${status}&page=${page + 1}`}
          >
            Next
          </Link>
        )}
      </nav>
    </>
  );
}
