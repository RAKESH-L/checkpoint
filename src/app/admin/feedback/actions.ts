"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import type { ActionState } from "@/types/marketplace";

export async function reviewFeedback(
  _previous: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const id = String(form.get("id") || "");
  if (!/^[0-9a-f-]{36}$/i.test(id))
    return { error: "Invalid feedback reference." };
  const { data, error } = await supabase
    .from("feedback")
    .update({ status: "reviewed" })
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error || !data)
    return {
      error: "Could not mark this message as reviewed. Please try again.",
    };
  revalidatePath("/admin/feedback");
  return { success: "Marked as reviewed." };
}
