import "server-only";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { createClient } from "@/utils/supabase/server";
import type { AdminNote } from "@/types/marketplace";
export type CreatorProfile = {
  user_id: string;
  display_name: string;
  bio: string;
  expertise: string;
  experience: string;
  status: "pending" | "approved" | "rejected" | "suspended";
  review_reason: string;
  created_at: string;
};
export async function requireCreator() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("is_creator");
  if (error || data !== true || viewer.isAdmin) redirect("/become-a-creator");
  return { supabase, user: viewer.user };
}
export async function getCreatorNote(id: string) {
  const { supabase } = await requireCreator();
  const { data, error } = await supabase.rpc("get_creator_note", { p_id: id });
  if (error) throw new Error("Unable to load your note.");
  return data as
    | (AdminNote & { moderation_status: string; rejection_reason: string })
    | null;
}
export async function getCreatorUploadLimit() {
  const { supabase } = await requireCreator();
  const { data, error } = await supabase.rpc("creator_upload_limit");
  if (error || typeof data !== "number")
    throw new Error("Upload settings unavailable.");
  return { limitMb: data };
}
