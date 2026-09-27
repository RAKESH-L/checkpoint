import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getNoteBySlug } from "@/lib/notes";
import { brand } from "@/lib/brand";
import { formatDate } from "@/lib/format";
import { publicImage } from "@/lib/storage";
import { NotePrice } from "@/components/notes/note-price";
import { PreviewCarousel } from "@/components/notes/preview-carousel";
import { PurchaseButton } from "@/components/notes/purchase-button";
import { checkoutContext } from "@/lib/payments/queries";
type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const result = await getNoteBySlug(slug);
  if (!result) return { title: "Note not found" };
  const { note } = result;
  const description = (
    note.short_description ||
    note.description ||
    brand.description
  ).slice(0, 160);
  const image = publicImage(note.cover_path);
  return {
    title: note.title,
    description,
    alternates: { canonical: `/notes/${slug}` },
    openGraph: {
      title: `${note.title} | ${brand.name}`,
      description,
      url: `/notes/${slug}`,
      ...(image ? { images: [image] } : {}),
    },
  };
}
export default async function NotePage({
  params,
  searchParams,
}: Props & { searchParams: Promise<{ checkout?: string }> }) {
  const { slug } = await params;
  const result = await getNoteBySlug(slug);
  if (!result) notFound();
  const { note, previews } = result;
  const checkout = await checkoutContext(slug, note);
  const autoOpen = (await searchParams).checkout === "1";
  return (
    <div className="site-container py-10 lg:py-16">
      <nav
        aria-label="Breadcrumb"
        className="mb-8 flex flex-wrap gap-2 text-sm text-slate-500"
      >
        <Link href="/notes" className="hover:text-indigo-600">
          All notes
        </Link>
        <span>/</span>
        <span className="text-slate-700">
          {note.category?.name || "Interview notes"}
        </span>
      </nav>
      <div className="grid items-start gap-10 lg:grid-cols-2">
        <div className="overflow-hidden rounded-3xl border border-slate-200">
          <PreviewCarousel
            note={note}
            previews={previews}
            checkout={checkout}
            large
          />
        </div>
        <div>
          <div className="mb-5 flex flex-wrap gap-2">
            <span className="badge">
              {note.category?.name || "Interview notes"}
            </span>
            {note.featured && <span className="badge">Featured</span>}
            {note.popular && (
              <span className="badge bg-rose-50 text-rose-700">Popular</span>
            )}
          </div>
          <h1 className="break-words text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
            {note.title}
          </h1>
          {note.creator_name && (
            <p className="mt-3 text-sm text-indigo-700 break-words">
              By {note.creator_name}
            </p>
          )}
          <p className="mt-5 text-base leading-8 text-slate-600">
            {note.short_description ||
              "A focused companion for your next interview."}
          </p>
          <dl className="my-7 grid grid-cols-2 gap-5 rounded-2xl border border-slate-200 bg-white p-5">
            {[
              ["Pages", note.page_count ?? "To be added"],
              ["Difficulty", note.difficulty],
              ["Experience", note.experience_level],
              ["Updated", formatDate(note.updated_at)],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-slate-500">{label}</dt>
                <dd className="mt-1 text-sm font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-6">
            <NotePrice {...note} />
            <h2 className="mt-3 font-semibold text-indigo-900">
              {checkout.purchased
                ? "In your library"
                : checkout.enabled
                  ? checkout.mode === "sandbox"
                    ? "Sandbox checkout · TEST PAYMENT"
                    : "Secure checkout"
                  : "Purchases Coming Soon"}
            </h2>
            <PurchaseButton
              context={checkout}
              autoOpen={autoOpen}
              className="mt-4 w-full"
            />
            <p className="mt-3 text-xs leading-6 text-slate-600">
              {checkout.enabled
                ? "Private PDF access is added to your library after verified payment."
                : "Secure online payments and instant downloads will be available soon."}
            </p>
          </div>
        </div>
      </div>
      <div className="mt-12 grid gap-8 lg:grid-cols-[1.4fr_1fr]">
        <section className="panel">
          <h2 className="text-xl font-semibold">Inside these notes</h2>
          <p className="mt-5 whitespace-pre-wrap break-words text-sm leading-8 text-slate-600">
            {note.description || "The full description will be added soon."}
          </p>
        </section>
        <section className="panel">
          <h2 className="text-xl font-semibold">Topics you’ll revisit</h2>
          {note.topics.length ? (
            <ul className="mt-5 space-y-3">
              {note.topics.map((topic) => (
                <li key={topic} className="flex gap-3 text-sm text-slate-600">
                  <span className="text-indigo-500">✓</span>
                  {topic}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-5 text-sm text-slate-500">
              A topic breakdown will be added soon.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
