import Link from "next/link";
import type { Category } from "@/types/marketplace";
import { Icon } from "@/components/ui/icon";
export function CategoryCard({
  category,
  index = 0,
}: {
  category: Category;
  index?: number;
}) {
  return (
    <Link
      href={`/categories/${category.slug}`}
      className="category-card group flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-indigo-300 hover:shadow-md hover:shadow-indigo-950/5"
    >
      <span
        className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${index % 2 ? "bg-purple-50 text-purple-600" : "bg-indigo-50 text-indigo-600"}`}
      >
        <Icon name={index % 2 ? "layers" : "code"} />
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="font-semibold group-hover:text-indigo-600">
          {category.name}
        </h3>
        <p className="mt-1 text-xs text-slate-500">
          {category.note_count ?? 0}{" "}
          {(category.note_count ?? 0) === 1 ? "note" : "notes"} to explore
        </p>
      </div>
      <Icon name="arrow" className="size-4 text-slate-400" />
    </Link>
  );
}
