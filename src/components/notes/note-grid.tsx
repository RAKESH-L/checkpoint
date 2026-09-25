import { paymentReadiness } from "@/lib/payments/queries";
import type { Note } from "@/types/marketplace";
import { NoteCard } from "./note-card";
import { EmptyState } from "@/components/ui/empty-state";
export async function NoteGrid({
  notes,
  unavailable = false,
  filtered = false,
}: {
  notes: Note[];
  unavailable?: boolean;
  filtered?: boolean;
}) {
  if (unavailable)
    return (
      <EmptyState
        error
        title="The shelf is temporarily unavailable."
        description="We couldn’t load the notes. Please try again in a moment."
      />
    );
  if (!notes.length)
    return (
      <EmptyState
        title={filtered ? "No notes match just yet." : undefined}
        description={
          filtered
            ? "Try a broader search or clear your filters to explore all available notes."
            : undefined
        }
      />
    );
  const { ready } = await paymentReadiness();
  return (
    <div className="grid items-start gap-6 md:grid-cols-2 xl:grid-cols-3">
      {notes.map((note) => (
        <NoteCard
          key={note.id}
          note={note}
          purchaseHref={ready ? `/notes/${note.slug}?checkout=1` : undefined}
        />
      ))}
    </div>
  );
}
