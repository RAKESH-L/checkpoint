import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { ReviewForm } from "@/components/creators/review-form";
export default async function Creators({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; page?: string }>;
}) {
  const { supabase } = await requireAdmin();
  const params = await searchParams;
  const status = ["pending", "approved", "rejected", "suspended"].includes(
    params.status || "",
  )
    ? params.status!
    : "pending";
  const page = Math.min(
    10000,
    Math.max(1, Math.floor(Number(params.page) || 1)),
  );
  const { data, error, count } = await supabase
    .from("creator_profiles")
    .select("*", { count: "exact" })
    .eq("status", status)
    .order("created_at", { ascending: false })
    .order("user_id")
    .range((page - 1) * 20, page * 20 - 1);
  return (
    <>
      <h1 className="text-3xl font-semibold">Creators</h1>
      <nav
        aria-label="Application status"
        className="my-6 flex flex-wrap gap-3"
      >
        {["pending", "approved", "rejected", "suspended"].map((s) => (
          <Link
            key={s}
            href={`?status=${s}`}
            className={status === s ? "btn-primary" : "btn-secondary"}
          >
            {s[0].toUpperCase() + s.slice(1)}
          </Link>
        ))}
      </nav>
      {error ? (
        <p role="alert" className="panel">
          Creator management is unavailable. Check database setup.
        </p>
      ) : (
        <div className="space-y-6">
          {data?.map((c) => (
            <article key={c.user_id} className="panel">
              <h2 className="text-xl font-semibold break-words">
                {c.display_name}
              </h2>
              <p className="badge my-3">{c.status}</p>
              <dl className="space-y-3 break-words">
                <div>
                  <dt className="text-sm text-slate-500">Bio</dt>
                  <dd className="whitespace-pre-wrap">{c.bio}</dd>
                </div>
                <div>
                  <dt className="text-sm text-slate-500">Expertise</dt>
                  <dd>{c.expertise}</dd>
                </div>
                {c.experience && (
                  <div>
                    <dt className="text-sm text-slate-500">Experience</dt>
                    <dd className="whitespace-pre-wrap">{c.experience}</dd>
                  </div>
                )}
                {c.review_reason && (
                  <div>
                    <dt className="text-sm text-slate-500">Previous review</dt>
                    <dd>{c.review_reason}</dd>
                  </div>
                )}
              </dl>
              <ReviewForm id={c.user_id} kind="creator" />
            </article>
          ))}
          {!data?.length && <p className="panel">No {status} applications.</p>}
        </div>
      )}
      <nav aria-label="Creator pagination" className="mt-6 flex gap-4">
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
