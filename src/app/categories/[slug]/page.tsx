import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCategories, getPublishedNotes } from "@/lib/notes";
import { NoteGrid } from "@/components/notes/note-grid";
type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const { categories } = await getCategories();
  return {
    title: `${categories.find((c) => c.slug === slug)?.name || "Category"} Interview Notes`,
    alternates: { canonical: `/categories/${slug}` },
  };
}
export default async function CategoryPage({ params }: Props) {
  const { slug } = await params;
  const { categories, unavailable } = await getCategories();
  if (unavailable) throw new Error("Categories unavailable");
  const category = categories.find((c) => c.slug === slug);
  if (!category) notFound();
  const result = await getPublishedNotes({ category: category.id });
  return (
    <div className="site-container section-space">
      <Link href="/categories" className="text-sm font-medium text-indigo-600">
        ← All categories
      </Link>
      <h1 className="mt-5 text-4xl font-semibold tracking-tight">
        {category.name} interview notes
      </h1>
      <p className="mt-4 leading-7 text-slate-600">{category.description}</p>
      <div className="mt-10">
        <NoteGrid {...result} />
      </div>
      {result.count > result.notes.length && (
        <Link
          href={`/notes?category=${category.id}`}
          className="btn-primary mt-8"
        >
          Explore all {result.count} notes
        </Link>
      )}
    </div>
  );
}
