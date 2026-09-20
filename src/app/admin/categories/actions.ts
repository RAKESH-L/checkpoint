"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import type { ActionState } from "@/types/marketplace";
export async function saveCategory(
  _state: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const id = String(form.get("id") || ""),
    name = String(form.get("name") || "").trim(),
    slug = String(form.get("slug") || "").trim(),
    description = String(form.get("description") || "").trim();
  if (
    !name ||
    name.length > 80 ||
    !slug ||
    slug.length > 100 ||
    !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) ||
    description.length > 1000
  )
    return {
      error:
        "Enter a name, a valid lowercase slug, and a description under 1,000 characters.",
    };
  const query = id
    ? supabase
        .from("categories")
        .update({ name, slug, description })
        .eq("id", id)
    : supabase.from("categories").insert({ name, slug, description });
  const { error } = await query;
  if (error)
    return {
      error:
        error.code === "23505"
          ? "That category slug already exists."
          : "Could not save the category.",
    };
  revalidatePath("/", "layout");
  return { success: "Category saved." };
}
export async function deleteCategory(id: string): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.from("categories").delete().eq("id", id);
  if (error)
    return {
      error:
        error.code === "23503"
          ? "Move this category’s notes to another category before deleting it."
          : "Could not delete the category.",
    };
  revalidatePath("/", "layout");
  return { success: "Category deleted." };
}
