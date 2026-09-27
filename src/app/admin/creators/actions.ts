"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import type { ActionState } from "@/types/marketplace";
export async function reviewCreator(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const status = String(form.get("status") || "");
  const reason = String(form.get("reason") || "").trim();
  if (
    !["approved", "rejected", "suspended"].includes(status) ||
    reason.length > 1000
  )
    return {
      error: "Choose a valid decision and a reason under 1,000 characters.",
    };
  const { error } = await supabase.rpc("review_creator", {
    p_user: String(form.get("id") || ""),
    p_status: status,
    p_reason: reason,
  });
  if (error)
    return {
      error: "Unable to update this creator. Please refresh and try again.",
    };
  revalidatePath("/", "layout");
  return { success: "Creator status updated." };
}
export async function reviewCreatorNote(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const status = String(form.get("status") || "");
  const reason = String(form.get("reason") || "").trim();
  if (!["approved", "rejected"].includes(status) || reason.length > 1000)
    return {
      error: "Choose approve or reject and a reason under 1,000 characters.",
    };
  const { error } = await supabase.rpc("review_creator_note", {
    p_id: String(form.get("id") || ""),
    p_status: status,
    p_reason: reason,
  });
  if (error)
    return {
      error:
        "Unable to review this note. Verify that the creator is approved and the PDF is attached.",
    };
  revalidatePath("/", "layout");
  return { success: "Note review saved." };
}
