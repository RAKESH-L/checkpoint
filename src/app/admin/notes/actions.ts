"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { getAdminNote } from "@/lib/admin";
import { buckets } from "@/lib/storage";
import { saveNoteForWorkspace } from "@/lib/save-note";
import type { ActionState } from "@/types/marketplace";
function refresh() {
  revalidatePath("/", "layout");
}
export async function saveNote(form: FormData): Promise<ActionState> {
  await requireAdmin();
  return saveNoteForWorkspace(form, "admin");
}
export async function setPublished(
  id: string,
  published: boolean,
): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  if (typeof id !== "string" || typeof published !== "boolean")
    return { error: "Invalid request." };
  const note = await getAdminNote(id);
  if (!note) return { error: "Note not found." };
  if (published && !note.pdf_path)
    return {
      error: "Edit this note and upload its private PDF before publishing.",
    };
  const { error } = await supabase
    .from("notes")
    .update({ published })
    .eq("id", id);
  if (error) return { error: "Could not update publication status." };
  refresh();
  return { success: published ? "Note published." : "Note moved to drafts." };
}
export async function deleteNote(id: string): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const note = await getAdminNote(id);
  if (!note) return { error: "Note not found." };
  const { error } = await supabase.from("notes").delete().eq("id", id);
  if (error) return { error: "Could not delete this note. Please try again." };
  let cleanupWarning = false;
  for (const [bucket, paths] of [
    [buckets.pdf, note.pdf_path ? [note.pdf_path] : []],
    [buckets.cover, note.cover_path ? [note.cover_path] : []],
    [buckets.preview, note.previews.map((p) => p.storage_path)],
  ] as [string, string[]][]) {
    if (paths.length) {
      const { error: cleanupError } = await supabase.storage
        .from(bucket)
        .remove(paths);
      if (cleanupError) cleanupWarning = true;
    }
  }
  refresh();
  return {
    success: cleanupWarning
      ? "Note deleted. Some files need manual cleanup in Storage."
      : "Note deleted.",
  };
}
