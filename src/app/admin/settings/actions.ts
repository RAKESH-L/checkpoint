"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { parsePdfUploadLimit } from "@/lib/upload-limits";
import type { ActionState } from "@/types/marketplace";
export async function savePdfUploadSettings(
  form: FormData,
): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  let limit: number;
  try {
    limit = parsePdfUploadLimit(form.get("pdf_upload_limit_mb"));
  } catch {
    return { error: "Choose a value between 1 MB and 100 MB." };
  }
  const { error } = await supabase.rpc("set_pdf_upload_limit", {
    limit_mb: limit,
  });
  if (error)
    return {
      error:
        error.code === "22023"
          ? "Choose a value between 1 MB and 100 MB."
          : "Could not update upload settings. Check that migration 005 is installed, then try again.",
    };
  revalidatePath("/admin", "layout");
  return { success: `PDF upload limit updated to ${limit} MB.` };
}
