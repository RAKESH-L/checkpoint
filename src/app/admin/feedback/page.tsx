import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { feedbackTypes } from "@/lib/feedback";
import { ReviewButton } from "@/components/feedback/review-button";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata = { title: "Reader Feedback" };

export default async function FeedbackInbox({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const { supabase } = await requireAdmin();
  const params = await searchParams;
  const page = Math.min(
    10000,
    Math.max(1, Math.floor(Number(params.page) || 1)),
  );
  const size = 20;
  const { data, error, count } = await supabase
    .from("feedback")
    .select("id,category,name,email,message,status,created_at", {
      count: "exact",
    })
    .order("created_at", { ascending: false })
    .order("id")
    .range((page - 1) * size, page * size - 1);

  return (
    <>
      <p className="eyebrow">From your readers</p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight">
        Little ideas. Better next steps.
      </h1>
      <p className="mb-8 mt-3 text-sm leading-7 text-slate-500">
        Note requests, website suggestions, and feedback. These messages are
        only visible to you.
      </p>
      {error ? (
        <div role="alert" className="panel">
          <h2 className="font-semibold">
            The feedback inbox isn’t available yet.
          </h2>
          <p className="mt-3 text-sm leading-7 text-slate-600">
            If you haven’t set it up, run supabase/migrations/003_feedback.sql
            in Supabase. Otherwise, refresh and try again.
          </p>
        </div>
      ) : !data?.length ? (
        <EmptyState
          title="Your readers’ ideas will appear here."
          description="The feedback form is available at the bottom of the homepage."
        />
      ) : (
        <>
          <p className="mb-5 text-sm text-slate-500">{count} messages</p>
          <div className="space-y-4">
            {data.map((item) => (
              <article key={item.id} className="panel">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex gap-2">
                    <span className="badge">
                      {feedbackTypes.find(
                        (type) => type.value === item.category,
                      )?.label || "Feedback"}
                    </span>
                    <span
                      className={`badge ${item.status === "new" ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-700"}`}
                    >
                      {item.status === "new" ? "New" : "Reviewed"}
                    </span>
                  </div>
                  <time
                    dateTime={item.created_at}
                    className="text-xs text-slate-500"
                  >
                    {formatDate(item.created_at)}
                  </time>
                </div>
                <p className="my-5 whitespace-pre-wrap break-words text-sm leading-8 text-slate-700">
                  {item.message}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4">
                  <div>
                    <p className="text-sm font-medium">
                      {item.name || "A reader"}
                    </p>
                    {item.email && (
                      <p className="mt-1 break-all text-xs text-slate-500">
                        {item.email}
                      </p>
                    )}
                  </div>
                  {item.status === "new" && <ReviewButton id={item.id} />}
                </div>
              </article>
            ))}
          </div>
          <nav
            aria-label="Feedback pagination"
            className="mt-6 flex justify-between"
          >
            {page > 1 ? (
              <Link
                href={`/admin/feedback?page=${page - 1}`}
                className="btn-secondary"
              >
                Previous
              </Link>
            ) : (
              <span />
            )}
            {page * size < (count || 0) && (
              <Link
                href={`/admin/feedback?page=${page + 1}`}
                className="btn-secondary"
              >
                Next
              </Link>
            )}
          </nav>
        </>
      )}
    </>
  );
}
