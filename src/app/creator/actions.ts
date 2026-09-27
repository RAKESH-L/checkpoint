"use server";
import { revalidatePath } from "next/cache";
import { getViewer } from "@/lib/auth";
import { requireCreator } from "@/lib/creators";
import { createClient } from "@/utils/supabase/server";
import { creatorInput } from "@/lib/creator-input";
import { saveNoteForWorkspace } from "@/lib/save-note";
import type { ActionState } from "@/types/marketplace";
export async function saveCreatorProfile(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer || viewer.isAdmin)
    return { error: "Sign in with a customer account to apply." };
  let values;
  try {
    values = creatorInput(form);
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Invalid application.",
    };
  }
  const db = await createClient();
  const { error } = await db.rpc("save_creator_profile", values);
  if (error)
    return {
      error:
        "We could not save your profile. Check your application status or try again later.",
    };
  revalidatePath("/", "layout");
  return {
    success: "Profile saved. Applications are reviewed by the Checkpoint team.",
  };
}
export async function saveCreatorNote(form: FormData): Promise<ActionState> {
  await requireCreator();
  return saveNoteForWorkspace(form, "creator");
}
