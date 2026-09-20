import { requireAdmin } from "@/lib/auth";
import { getCategories } from "@/lib/notes";
import { CategoryManager } from "@/components/admin/category-manager";
export default async function AdminCategories() {
  await requireAdmin();
  const { categories, unavailable } = await getCategories();
  if (unavailable) throw new Error("Unable to load categories.");
  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight">
        Organize the study shelf.
      </h1>
      <p className="mb-8 mt-3 text-slate-500">
        Create and maintain the topics readers explore.
      </p>
      <CategoryManager categories={categories} />
    </>
  );
}
