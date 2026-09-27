import Link from "next/link";
import { requireCreator } from "@/lib/creators";
export default async function CreatorDashboard() {
  const { supabase, user } = await requireCreator();
  const counts = await Promise.all(
    [null, "pending_review", "approved", "rejected"].map(async (status) => {
      let q = supabase
        .from("notes")
        .select("id", { count: "exact", head: true })
        .eq("creator_id", user.id);
      if (status) q = q.eq("moderation_status", status);
      const result = await q;
      if (result.error) throw new Error("Unable to load note counts.");
      return result.count || 0;
    }),
  );
  return (
    <>
      <p className="eyebrow">Your knowledge, shared</p>
      <h1 className="mt-3 text-3xl font-semibold">Creator Dashboard</h1>
      <div className="my-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          "Total notes",
          "Pending review",
          "Approved notes",
          "Rejected notes",
        ].map((label, i) => (
          <div className="panel" key={label}>
            <p className="text-sm text-slate-500">{label}</p>
            <p className="mt-4 text-3xl font-semibold">{counts[i]}</p>
          </div>
        ))}
      </div>
      <Link href="/creator/notes/new" className="btn-primary">
        Upload your notes
      </Link>
    </>
  );
}
