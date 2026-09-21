import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import type { Note } from "@/types/marketplace";
import { NoteTable } from "@/components/admin/note-table";
import { EmptyState } from "@/components/ui/empty-state";
export default async function ManageNotes({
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
    .from("notes")
    .select(
      "id,title,slug,price,original_price,discounted_price,published,featured,popular,created_at,cover_path,category:categories(id,name)",
      { count: "exact" },
    )
    .order("created_at", { ascending: false })
    .order("id")
    .range((page - 1) * size, page * size - 1);
  if (error) throw new Error("Unable to load notes.");
  return (
    <>
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="eyebrow">Your collection</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight">
            Manage notes
          </h1>
          <p className="mt-3 text-sm text-slate-500">
            {count ?? 0} notes in your workspace
          </p>
        </div>
        <Link href="/admin/notes/new" className="btn-primary">
          Add Note +
        </Link>
      </div>
      {data?.length ? (
        <NoteTable notes={data as unknown as Note[]} />
      ) : (
        <EmptyState
          title="Your collection starts here."
          description="Add a note to start building your study shelf."
        />
      )}
      <nav aria-label="Notes pagination" className="mt-6 flex justify-between">
        {page > 1 ? (
          <Link
            className="btn-secondary"
            href={`/admin/notes?page=${page - 1}`}
          >
            Previous
          </Link>
        ) : (
          <span />
        )}
        {page * size < (count ?? 0) && (
          <Link
            className="btn-secondary"
            href={`/admin/notes?page=${page + 1}`}
          >
            Next
          </Link>
        )}
      </nav>
    </>
  );
}
