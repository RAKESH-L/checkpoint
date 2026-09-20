import type { Metadata } from "next";
import Link from "next/link";
import {
  getCategories,
  getPublishedNotes,
  PAGE_SIZE,
  type NoteFilters,
} from "@/lib/notes";
import { Filters } from "@/components/notes/filters";
import { NoteGrid } from "@/components/notes/note-grid";
export const metadata: Metadata = {
  title: "Explore Interview Notes",
  description:
    "Browse handwritten interview notes by topic, experience, difficulty, and price.",
  alternates: { canonical: "/notes" },
};
export default async function NotesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const filters = Object.fromEntries(
    Object.entries(raw).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string",
    ),
  ) as NoteFilters;
  const [result, { categories }] = await Promise.all([
    getPublishedNotes(filters),
    getCategories(),
  ]);
  const page = Math.min(
    10000,
    Math.max(1, Math.floor(Number(filters.page) || 1)),
  );
  const pageLink = (number: number) => {
    const p = new URLSearchParams(filters);
    p.set("page", String(number));
    return `/notes?${p}`;
  };
  return (
    <div className="site-container section-space">
      <p className="eyebrow">The study shelf</p>
      <h1 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">
        Find your next “I get it.”
      </h1>
      <p className="mt-4 max-w-2xl leading-7 text-slate-600">
        Handwritten notes for the concepts, conversations, and coding questions
        ahead.
      </p>
      <div className="mt-12 grid items-start gap-8 lg:grid-cols-[230px_1fr]">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <Filters categories={categories} />
        </div>
        <div>
          <p aria-live="polite" className="mb-5 text-sm text-slate-500">
            {result.unavailable
              ? "Notes temporarily unavailable"
              : `${result.count} ${result.count === 1 ? "note" : "notes"} found`}
          </p>
          <NoteGrid {...result} filtered={Object.keys(filters).length > 0} />
          {!result.unavailable && (page > 1 || result.count > PAGE_SIZE) && (
            <nav
              aria-label="Pagination"
              className="mt-8 flex items-center justify-between gap-4"
            >
              {page > 1 ? (
                <Link href={pageLink(page - 1)} className="btn-secondary">
                  Previous
                </Link>
              ) : (
                <span />
              )}
              <span className="text-sm text-slate-500">Page {page}</span>
              {page * PAGE_SIZE < result.count ? (
                <Link href={pageLink(page + 1)} className="btn-secondary">
                  Next
                </Link>
              ) : (
                <span />
              )}
            </nav>
          )}
        </div>
      </div>
    </div>
  );
}
