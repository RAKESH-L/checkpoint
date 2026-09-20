import "server-only";
import { createClient } from "@/utils/supabase/server";
import { slugify } from "@/lib/format";
import type { Note } from "@/types/marketplace";
import type { NoteFilters } from "@/lib/notes";
// Read-only bridge for the original schema; removed naturally once migrations are installed.
type LegacyNote = Pick<
  Note,
  | "id"
  | "title"
  | "description"
  | "price"
  | "page_count"
  | "published"
  | "created_at"
>;
const fields = "id,title,description,price,page_count,published,created_at";
function normalize(note: LegacyNote): Note {
  return {
    ...note,
    slug:
      note.title === "Spring Boot Interview Notes"
        ? "spring-boot-interview-notes"
        : `${slugify(note.title) || "note"}-${note.id}`,
    short_description: "",
    category_id: null,
    category: null,
    difficulty: "Beginner",
    experience_level: "All Levels",
    topics: [],
    cover_path: null,
    featured: false,
    popular: false,
    updated_at: note.created_at,
  };
}
export function isLegacySchemaError(error: { code?: string }) {
  return ["42703", "PGRST200", "PGRST204", "PGRST205"].includes(
    error.code || "",
  );
}
export async function getLegacyNotes(filters: NoteFilters, limit: number) {
  const empty = { notes: [] as Note[], count: 0, unavailable: false };
  if (
    filters.category ||
    filters.featured === "true" ||
    filters.popular === "true" ||
    (filters.difficulty && filters.difficulty !== "Beginner") ||
    (filters.experience && filters.experience !== "All Levels")
  )
    return empty;
  const supabase = await createClient();
  let query = supabase
    .from("notes")
    .select(fields, { count: "exact" })
    .eq("published", true);
  const term = filters.q
    ?.replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .trim()
    .slice(0, 100);
  if (term)
    query = query.or(`title.ilike.%${term}%,description.ilike.%${term}%`);
  if (filters.min && Number.isFinite(Number(filters.min)))
    query = query.gte("price", Math.max(0, Number(filters.min)));
  if (filters.max && Number.isFinite(Number(filters.max)))
    query = query.lte("price", Math.max(0, Number(filters.max)));
  if (filters.sort === "price-asc" || filters.sort === "price-desc")
    query = query.order("price", { ascending: filters.sort === "price-asc" });
  query = query.order("created_at", { ascending: false }).order("id");
  const page = Math.min(
    10000,
    Math.max(1, Math.floor(Number(filters.page) || 1)),
  );
  const { data, error, count } = await query.range(
    (page - 1) * limit,
    page * limit - 1,
  );
  if (error) throw error;
  return {
    notes: ((data ?? []) as LegacyNote[]).map(normalize),
    count: count ?? 0,
    unavailable: false,
  };
}
export async function getLegacyNote(slug: string) {
  const supabase = await createClient();
  let query = supabase.from("notes").select(fields).eq("published", true);
  if (slug === "spring-boot-interview-notes")
    query = query.eq("title", "Spring Boot Interview Notes");
  else {
    const id = slug.match(
      /-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|\d+)$/i,
    )?.[1];
    if (!id) return null;
    query = query.eq("id", id);
  }
  const { data, error } = await query
    .order("created_at")
    .order("id")
    .limit(1)
    .maybeSingle();
  if (error) throw new Error("Notes are temporarily unavailable.");
  if (!data) return null;
  const note = normalize(data as LegacyNote);
  if (note.slug !== slug) return null;
  return { note, previews: [] };
}
