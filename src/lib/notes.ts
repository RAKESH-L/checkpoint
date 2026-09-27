import "server-only";
import { cache } from "react";
import { createClient } from "@/utils/supabase/server";
import type { Category, Note } from "@/types/marketplace";
import {
  getLegacyNote,
  getLegacyNotes,
  isLegacySchemaError,
} from "@/lib/legacy-notes";

const publicFields: string =
  "id,title,slug,short_description,description,price,original_price,discounted_price,public_preview_page_count,locked_preview_page_count,cover_source,page_count,category_id,difficulty,experience_level,topics,cover_path,featured,popular,published,created_at,updated_at,category:categories(id,name,slug,description),previews:note_previews(id,storage_path,position,page_number,preview_type)";
const previousFields: string =
  "id,title,slug,short_description,description,price,page_count,category_id,difficulty,experience_level,topics,cover_path,featured,popular,published,created_at,updated_at,category:categories(id,name,slug,description),previews:note_previews(id,storage_path,position)";
function normalizeNote(note: Note): Note {
  return {
    ...note,
    original_price: note.original_price ?? note.price,
    discounted_price: note.discounted_price ?? note.price,
    previews: note.previews?.map((p) => ({
      ...p,
      page_number: p.page_number ?? p.position + 1,
      preview_type: p.preview_type ?? "public",
    })),
  };
}
async function withCreators(notes: Note[]): Promise<Note[]> {
  if (!notes.length) return notes;
  const db = await createClient();
  const { data, error } = await db.rpc("public_note_creators", {
    p_slugs: notes.map((n) => n.slug),
  });
  if (error || !Array.isArray(data)) return notes;
  const names = new Map(
    data.map((row: { note_slug: string; display_name: string }) => [
      row.note_slug,
      row.display_name,
    ]),
  );
  return notes.map((note) => ({ ...note, creator_name: names.get(note.slug) }));
}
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
  extended = true,
): Promise<{ notes: Note[]; count: number; unavailable: boolean }> {
  const supabase = await createClient();
  try {
    let query = supabase
      .from("notes")
      .select(extended ? publicFields : previousFields, { count: "exact" })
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
        return extended
          ? await getPublishedNotes(filters, limit, false)
          : await getLegacyNotes(filters, limit);
      throw error;
    }
    return {
      notes: await withCreators(
        ((data ?? []) as unknown as Note[]).map(normalizeNote),
      ),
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
      .select("id,name,slug,description,created_at")
      .order("name");
    if (error) throw error;
    // notes(count) requires table-wide SELECT in PostgREST. Count an explicitly
    // permitted column instead; never broaden access to private PDF metadata.
    // Exact HEAD counts also avoid truncating totals at PostgREST's row limit.
    const categories = await Promise.all(
      (data ?? []).map(async (category) => {
        const { count, error: countError } = await supabase
          .from("notes")
          .select("id", { count: "exact", head: true })
          .eq("category_id", category.id)
          .eq("published", true);
        if (countError) throw countError;
        return { ...category, note_count: count ?? 0 };
      }),
    );
    return {
      categories: categories as Category[],
      unavailable: false,
    };
  } catch (error) {
    if (
      process.env.NODE_ENV === "development" &&
      error &&
      typeof error === "object"
    ) {
      const failure = error as {
        code?: string;
        message?: string;
        details?: string;
        hint?: string;
      };
      console.error("getCategories failed", {
        code: failure.code,
        message: failure.message,
        details: failure.details,
        hint: failure.hint,
      });
    }
    return { categories: [] as Category[], unavailable: true };
  }
});
export const getNoteBySlug = cache(async (slug: string) => {
  const supabase = await createClient();
  let result = await supabase
    .from("notes")
    .select(publicFields)
    .eq("slug", slug)
    .eq("published", true)
    .maybeSingle();
  if (result.error && isLegacySchemaError(result.error)) {
    result = await supabase
      .from("notes")
      .select(previousFields)
      .eq("slug", slug)
      .eq("published", true)
      .maybeSingle();
  }
  if (result.error) {
    if (isLegacySchemaError(result.error)) return getLegacyNote(slug);
    throw new Error("Notes are temporarily unavailable.");
  }
  if (!result.data) return null;
  const [note] = await withCreators([
    normalizeNote(result.data as unknown as Note),
  ]);
  return { note, previews: note.previews ?? [] };
});
