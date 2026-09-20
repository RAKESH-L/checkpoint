import Link from "next/link";
import { getCategories, getPublishedNotes } from "@/lib/notes";
import { Hero } from "@/components/home/hero";
import { HomeCTA, ValueSections } from "@/components/home/value-sections";
import { NoteGrid } from "@/components/notes/note-grid";
import { CategoryCard } from "@/components/categories/category-card";
import { SectionHeader } from "@/components/ui/section-header";
import { EmptyState } from "@/components/ui/empty-state";
import { FeedbackSection } from "@/components/feedback/feedback-section";
export default async function Home() {
  const [featured, categoryResult] = await Promise.all([
    getPublishedNotes({ featured: "true" }, 3),
    getCategories(),
  ]);
  const shelf =
    !featured.unavailable && !featured.notes.length
      ? await getPublishedNotes({}, 3)
      : featured;
  const categories = categoryResult.categories;
  const popular = [...categories]
    .filter((c) => (c.note_count ?? 0) > 0)
    .sort((a, b) => (b.note_count ?? 0) - (a.note_count ?? 0))
    .slice(0, 4);
  return (
    <>
      <Hero />
      <section className="site-container section-space reveal">
        <SectionHeader
          eyebrow="From the notebook"
          title={
            featured.notes.length
              ? "Featured reads. Focused preparation."
              : "Fresh notes for your next step."
          }
          description="Explore the details and sample pages. Find what belongs on your study shelf."
          action={
            <Link href="/notes" className="btn-secondary">
              View all notes →
            </Link>
          }
        />
        <NoteGrid {...shelf} />
      </section>
      <section className="site-container pb-20 reveal">
        <SectionHeader
          eyebrow="Find your focus"
          title="A topic for every next step."
          action={
            <Link
              href="/categories"
              className="text-sm font-semibold text-indigo-600"
            >
              All categories →
            </Link>
          }
        />
        {categories.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {categories.slice(0, 9).map((c, i) => (
              <CategoryCard key={c.id} category={c} index={i} />
            ))}
          </div>
        ) : (
          <EmptyState
            title="Categories are on their way."
            description="Our study shelves are being prepared. Please check back soon."
          />
        )}
      </section>
      <ValueSections />
      {popular.length > 0 && (
        <section className="site-container section-space">
          <SectionHeader
            eyebrow="Start exploring"
            title="More to discover."
            description="Categories with the most published notes."
          />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {popular.map((c, i) => (
              <CategoryCard key={c.id} category={c} index={i} />
            ))}
          </div>
        </section>
      )}
      <HomeCTA />
      <FeedbackSection />
    </>
  );
}
