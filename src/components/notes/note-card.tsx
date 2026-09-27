import Link from "next/link";
import type { Note } from "@/types/marketplace";
import { NotePrice } from "./note-price";
import { PreviewCarousel } from "./preview-carousel";
import { PurchaseButton } from "./purchase-button";
import { Icon } from "@/components/ui/icon";
export function NoteCard({
  note,
  purchaseHref,
}: {
  note: Note;
  purchaseHref?: string;
}) {
  return (
    <article className="note-card group overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
      <PreviewCarousel note={note} purchaseHref={purchaseHref} />
      <div className="p-6">
        <div className="mb-3 flex flex-wrap gap-2">
          <span className="badge">
            {note.category?.name || "Interview notes"}
          </span>
          {note.featured && (
            <span className="badge bg-amber-50 text-amber-800">Featured</span>
          )}
          {note.popular && (
            <span className="badge bg-rose-50 text-rose-700">Popular</span>
          )}
        </div>
        <h3 className="text-xl font-semibold leading-7 tracking-tight">
          <Link
            href={`/notes/${note.slug}`}
            className="break-words hover:text-indigo-600"
          >
            {note.title}
          </Link>
        </h3>
        {note.creator_name && (
          <p className="mt-2 text-sm text-indigo-700 break-words">
            By {note.creator_name}
          </p>
        )}
        <p className="mt-3 line-clamp-2 min-h-12 break-words text-sm leading-6 text-slate-600">
          {note.short_description ||
            note.description ||
            "Take a closer look at these handwritten interview notes."}
        </p>
        <div className="mt-5 flex flex-wrap gap-4 text-xs text-slate-500">
          <span className="flex items-center gap-1.5">
            <Icon name="file" className="size-4" />
            {note.page_count ? `${note.page_count} pages` : "Pages to be added"}
          </span>
          <span>{note.difficulty}</span>
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-5">
          <NotePrice {...note} />
          <Link
            href={`/notes/${note.slug}`}
            className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-indigo-600"
          >
            View Details <Icon name="arrow" className="size-4" />
          </Link>
        </div>
        <PurchaseButton href={purchaseHref} className="mt-4 w-full text-xs" />
      </div>
    </article>
  );
}
