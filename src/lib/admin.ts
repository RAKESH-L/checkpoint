import "server-only";
import { requireAdmin } from "@/lib/auth";
import type { AdminNote } from "@/types/marketplace";
export async function getAdminNote(id: string) {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase
    .from("notes")
    .select("*,category:categories(id,name,slug,description)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Unable to load note.");
  if (!data) return null;
  const { data: previews, error: previewError } = await supabase
    .from("note_previews")
    .select("id,storage_path,position")
    .eq("note_slug", data.slug)
    .order("position");
  if (previewError) throw new Error("Unable to load previews.");
  return { ...data, previews: previews ?? [] } as AdminNote;
}
