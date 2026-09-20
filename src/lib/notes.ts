import "server-only";
import { cache } from "react";
import { createClient } from "@/utils/supabase/server";
import type { Category, Note, Preview } from "@/types/marketplace";
import {
  getLegacyNote,
  getLegacyNotes,
  isLegacySchemaError,
} from "@/lib/legacy-notes";

const publicFields =
  "id,title,slug,short_description,description,price,page_count,category_id,difficulty,experience_level,topics,cover_path,featured,popular,published,created_at,updated_at,category:categories(id,name,slug,description)";
export type NoteFilters = {
  q?: string;
  category?: string;
  difficulty?: string;
  experience?: string;
  min?: string;
  max?: string;
  featured?: string;
  popular?: string;
  sort?: string;
  page?: string;
};
export const PAGE_SIZE = 12;
export async function getPublishedNotes(
  filters: NoteFilters = {},
  limit = PAGE_SIZE,
) {
  const supabase = await createClient();
  try {
    let query = supabase
      .from("notes")
      .select(publicFields, { count: "exact" })
      .eq("published", true);
    if (filters.category) query = query.eq("category_id", filters.category);
    if (filters.difficulty) query = query.eq("difficulty", filters.difficulty);
    if (filters.experience)
      query = query.eq("experience_level", filters.experience);
    if (filters.featured === "true") query = query.eq("featured", true);
    if (filters.popular === "true") query = query.eq("popular", true);
    if (filters.min && Number.isFinite(Number(filters.min)))
      query = query.gte("price", Math.max(0, Number(filters.min)));
    if (filters.max && Number.isFinite(Number(filters.max)))
      query = query.lte("price", Math.max(0, Number(filters.max)));
    // Sanitize PostgREST filter punctuation; never interpolate raw query syntax.
    const term = filters.q
      ?.replace(/[^\p{L}\p{N}\s-]/gu, " ")
      .trim()
      .slice(0, 100);
    if (term) {
      const { data: matchingCategories, error: categoryError } = await supabase
        .from("categories")
        .select("id")
        .ilike("name", `%${term}%`);
      if (categoryError) {
        if (isLegacySchemaError(categoryError))
          return await getLegacyNotes(filters, limit);
        throw categoryError;
      }
      const clauses = [`search_text.ilike.%${term}%`];
      if (matchingCategories?.length)
        clauses.push(
          `category_id.in.(${matchingCategories.map((c) => c.id).join(",")})`,
        );
      query = query.or(clauses.join(","));
    }
    if (filters.sort === "price-asc") query = query.order("price");
    else if (filters.sort === "price-desc")
      query = query.order("price", { ascending: false });
    else if (filters.sort === "popular")
      query = query.order("popular", { ascending: false });
    query = query.order("created_at", { ascending: false }).order("id");
    const page = Math.min(
      10000,
      Math.max(1, Math.floor(Number(filters.page) || 1)),
    );
    const { data, error, count } = await query.range(
      (page - 1) * limit,
      page * limit - 1,
    );
    if (error) {
      if (isLegacySchemaError(error))
        return await getLegacyNotes(filters, limit);
      throw error;
    }
    return {
      notes: (data ?? []) as unknown as Note[],
      count: count ?? 0,
      unavailable: false,
    };
  } catch (error) {
    console.error(
      "Marketplace query failed",
      error instanceof Error ? error.message : "Database unavailable",
    );
    return { notes: [] as Note[], count: 0, unavailable: true };
  }
}
export const getCategories = cache(async () => {
  const supabase = await createClient();
  try {
    const { data, error } = await supabase
      .from("categories")
      .select("id,name,slug,description,notes(count)")
      .eq("notes.published", true)
      .order("name");
    if (error) throw error;
    return {
      categories: (data ?? []).map((c) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        description: c.description,
        note_count: c.notes?.[0]?.count ?? 0,
      })) as Category[],
      unavailable: false,
    };
  } catch {
    return { categories: [] as Category[], unavailable: true };
  }
});
export const getNoteBySlug = cache(async (slug: string) => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("notes")
    .select(publicFields)
    .eq("slug", slug)
    .eq("published", true)
    .maybeSingle();
  if (error) {
    if (isLegacySchemaError(error)) return getLegacyNote(slug);
    throw new Error("Notes are temporarily unavailable.");
  }
  if (!data) return null;
  const { data: previews, error: previewError } = await supabase
    .from("note_previews")
    .select("id,storage_path,position")
    .eq("note_slug", slug)
    .order("position");
  if (previewError)
    throw new Error("Sample pages are temporarily unavailable.");
  return {
    note: data as unknown as Note,
    previews: (previews ?? []) as Preview[],
  };
});
