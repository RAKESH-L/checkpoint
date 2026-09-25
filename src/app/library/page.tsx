import Link from "next/link";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { createClient } from "@/utils/supabase/server";
import { paymentEnvironment } from "@/lib/payments/config";
import { NoteCover } from "@/components/notes/note-cover";
import { formatPrice, formatDate } from "@/lib/format";
import { signOut } from "@/app/login/actions";
export const metadata = {
  title: "My Library",
  robots: { index: false, follow: false },
};
type LibraryNote = {
  note_slug: string;
  title: string;
  cover_path: string | null;
  amount: number;
  purchased_at: string;
};
export default async function Library() {
  if (!(await getViewer())) redirect("/login?next=%2Flibrary");
  const mode = paymentEnvironment();
  const db = await createClient();
  const result = mode
    ? await db.rpc("my_payment_library", { p_environment: mode })
    : null;
  const notes = (result?.data ?? []) as LibraryNote[];
  return (
    <div className="site-container section-space">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="eyebrow">Your study space</p>
          <h1 className="mt-3 text-4xl font-semibold">My Library</h1>
        </div>
        <form action={signOut}>
          <button className="btn-secondary">Sign out</button>
        </form>
      </div>
      {mode === "sandbox" && (
        <p className="mt-5 rounded-xl bg-amber-50 p-4 text-sm text-amber-800">
          TEST DATA — sandbox purchases are separate from production purchases.
        </p>
      )}
      {result?.error ? (
        <p role="alert" className="panel mt-8">
          Your library is temporarily unavailable. Please try again later or
          contact support.
        </p>
      ) : notes.length ? (
        <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {notes.map((note) => (
            <article
              key={note.note_slug}
              className="overflow-hidden rounded-2xl border border-slate-200 bg-white"
            >
              <NoteCover path={note.cover_path} title={note.title} />
              <div className="p-6">
                <h2 className="text-xl font-semibold">{note.title}</h2>
                <p className="mt-3 text-sm text-slate-500">
                  Paid {formatPrice(note.amount)} ·{" "}
                  {formatDate(note.purchased_at)}
                </p>
                <div className="mt-5 flex flex-wrap gap-3">
                  <a
                    className="btn-primary"
                    href={`/api/library/${note.note_slug}/download`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Open PDF
                  </a>
                  <a
                    className="btn-secondary"
                    href={`/api/library/${note.note_slug}/download?download=1`}
                  >
                    Download
                  </a>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="panel mt-10 py-16 text-center">
          <h2 className="text-xl font-semibold">
            You haven&apos;t purchased any notes yet.
          </h2>
          <Link href="/notes" className="btn-primary mt-7">
            Explore Notes
          </Link>
        </div>
      )}
    </div>
  );
}
