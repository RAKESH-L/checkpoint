import "server-only";
import { requireAdmin } from "@/lib/auth";
import type { AdminNote } from "@/types/marketplace";
export async function getAdminNote(id: string) {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc("get_admin_note", { p_id: id });
  if (error)
    throw new Error("Unable to load note. Verify migration 004 is installed.");
  return data as AdminNote | null;
}
