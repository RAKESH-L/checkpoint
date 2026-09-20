import type { Metadata } from "next";
import { getCategories } from "@/lib/notes";
import { CategoryCard } from "@/components/categories/category-card";
import { EmptyState } from "@/components/ui/empty-state";
export const metadata: Metadata = {
  title: "Browse Categories",
  alternates: { canonical: "/categories" },
};
export default async function CategoriesPage() {
  const { categories, unavailable } = await getCategories();
  return (
    <div className="site-container section-space">
      <p className="eyebrow">Follow your curiosity</p>
      <h1 className="mt-3 text-4xl font-semibold tracking-tight">
        A clearer view of your next topic.
      </h1>
      <p className="mt-4 max-w-2xl leading-7 text-slate-600">
        From programming fundamentals to systems and conversations. Find your
        focus and start there.
      </p>
      <div className="mt-10">
        {unavailable ? (
          <EmptyState error title="Categories are temporarily unavailable." />
        ) : categories.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((c, i) => (
              <CategoryCard key={c.id} category={c} index={i} />
            ))}
          </div>
        ) : (
          <EmptyState title="New categories are on their way." />
        )}
      </div>
    </div>
  );
}
