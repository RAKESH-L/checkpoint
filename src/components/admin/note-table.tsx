"use client";
import Link from "next/link";
import Image from "next/image";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Note, ActionState } from "@/types/marketplace";
import { formatDate } from "@/lib/format";
import { publicImage } from "@/lib/storage";
import { deleteNote, setPublished } from "@/app/admin/notes/actions";
import { NotePrice } from "@/components/notes/note-price";
import { Modal } from "@/components/ui/modal";
import { Icon } from "@/components/ui/icon";
export function NoteTable({ notes }: { notes: Note[] }) {
  const router = useRouter();
  const [deleting, setDeleting] = useState<Note | null>(null);
  const [pending, startTransition] = useTransition();
  const [status, setStatus] = useState<ActionState>({});
  function run(action: () => Promise<ActionState>) {
    startTransition(async () => {
      try {
        const result = await action();
        setStatus(result);
        if (!result.error) {
          setDeleting(null);
          router.refresh();
        }
      } catch {
        setStatus({
          error:
            "The change could not be confirmed. Refresh before trying again.",
        });
      }
    });
  }
  return (
    <>
      {status.error && (
        <p
          role="alert"
          className="mb-4 rounded-xl bg-red-50 p-4 text-sm text-red-700"
        >
          {status.error}
        </p>
      )}
      {status.success && (
        <p
          role="status"
          className="mb-4 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800"
        >
          {status.success}
        </p>
      )}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full min-w-[800px] text-left text-sm">
          <caption className="sr-only">
            Manage published notes and drafts
          </caption>
          <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
            <tr>
              {[
                "Note",
                "Category",
                "Price",
                "Status",
                "Labels",
                "Created",
                "Actions",
              ].map((h) => (
                <th key={h} scope="col" className="px-4 py-4 font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {notes.map((note) => {
              const cover = publicImage(note.cover_path);
              return (
                <tr
                  key={note.id}
                  className="border-b border-slate-100 last:border-0"
                >
                  <td className="max-w-xs px-4 py-4">
                    <div className="flex items-center gap-3">
                      <div className="relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-indigo-50 text-indigo-600">
                        {cover ? (
                          <Image
                            src={cover}
                            alt=""
                            fill
                            sizes="48px"
                            className="object-cover"
                          />
                        ) : (
                          <Icon name="book" />
                        )}
                      </div>
                      <span className="font-medium">{note.title}</span>
                    </div>
                  </td>
                  <td className="px-4 py-4 text-slate-500">
                    {note.category?.name || "Uncategorized"}
                  </td>
                  <td className="px-4 py-4">
                    <NotePrice {...note} />
                  </td>
                  <td className="px-4 py-4">
                    <span
                      className={`badge ${note.published ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}
                    >
                      {note.published ? "Published" : "Draft"}
                    </span>
                  </td>
                  <td className="px-4 py-4 text-xs text-slate-500">
                    {[
                      note.featured ? "Featured" : "",
                      note.popular ? "Popular" : "",
                    ]
                      .filter(Boolean)
                      .join(" · ") || "—"}
                  </td>
                  <td className="whitespace-nowrap px-4 py-4 text-xs text-slate-500">
                    {formatDate(note.created_at)}
                  </td>
                  <td className="px-4 py-4">
                    <div className="flex flex-col items-start gap-1">
                      <Link
                        href={`/admin/notes/${note.id}/edit`}
                        className="min-h-9 py-2 font-medium text-indigo-600"
                      >
                        Edit
                      </Link>
                      <button
                        disabled={pending}
                        type="button"
                        onClick={() =>
                          run(() =>
                            setPublished(String(note.id), !note.published),
                          )
                        }
                        className="min-h-9 py-2 text-xs text-slate-600"
                      >
                        {note.published ? "Unpublish" : "Publish"}
                      </button>
                      <button
                        disabled={pending}
                        type="button"
                        onClick={() => setDeleting(note)}
                        className="min-h-9 py-2 text-xs text-red-700"
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Modal
        open={!!deleting}
        onClose={() => {
          if (!pending) setDeleting(null);
        }}
        title="Delete this note?"
      >
        <p className="text-sm leading-7 text-slate-600">
          “{deleting?.title}” and its attached files will be removed. This
          cannot be undone.
        </p>
        <div className="mt-6 flex gap-3">
          <button
            type="button"
            disabled={pending}
            className="btn-secondary"
            onClick={() => setDeleting(null)}
          >
            Keep note
          </button>
          <button
            type="button"
            disabled={pending}
            className="btn-primary bg-red-700 hover:bg-red-800"
            onClick={() => {
              if (deleting) run(() => deleteNote(String(deleting.id)));
            }}
          >
            {pending ? "Deleting…" : "Delete note"}
          </button>
        </div>
      </Modal>
    </>
  );
}
