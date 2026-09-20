import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
export default async function AdminDashboard() {
  const { supabase } = await requireAdmin();
  const results = await Promise.all([
    supabase.from("notes").select("id", { count: "exact", head: true }),
    supabase
      .from("notes")
      .select("id", { count: "exact", head: true })
      .eq("published", true),
    supabase
      .from("notes")
      .select("id", { count: "exact", head: true })
      .eq("published", false),
    supabase
      .from("notes")
      .select("id", { count: "exact", head: true })
      .eq("featured", true),
    supabase.from("categories").select("id", { count: "exact", head: true }),
  ]);
  if (results.some((r) => r.error))
    throw new Error("Unable to load dashboard.");
  return (
    <>
      <p className="eyebrow">Creator overview</p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight">
        Your notes. Their next step.
      </h1>
      <p className="mt-3 text-slate-500">
        Keep the collection useful, current, and ready for your readers.
      </p>
      <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[
          "Total Notes",
          "Published Notes",
          "Draft Notes",
          "Featured Notes",
          "Total Categories",
        ].map((label, i) => (
          <div key={label} className="panel">
            <p className="text-sm text-slate-500">{label}</p>
            <p className="mt-3 text-4xl font-semibold">
              {results[i].count ?? 0}
            </p>
          </div>
        ))}
        <div className="panel">
          <p className="text-sm text-slate-500">Sales & revenue</p>
          <p className="mt-4 font-semibold text-indigo-600">Coming Soon</p>
        </div>
      </div>
      <div className="panel mt-8">
        <h2 className="text-xl font-semibold">Make room for a new topic.</h2>
        <p className="mt-3 text-sm leading-7 text-slate-500">
          Upload a private PDF, add a cover and samples, then publish when
          you’re ready.
        </p>
        <Link href="/admin/notes/new" className="btn-primary mt-5">
          Add a note →
        </Link>
      </div>
    </>
  );
}
