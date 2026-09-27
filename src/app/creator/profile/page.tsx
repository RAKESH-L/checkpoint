import { requireCreator, type CreatorProfile } from "@/lib/creators";
import { CreatorProfileForm } from "@/components/creators/profile-form";
export default async function Profile() {
  const { supabase, user } = await requireCreator();
  const { data, error } = await supabase
    .from("creator_profiles")
    .select("*")
    .eq("user_id", user.id)
    .single();
  if (error) throw new Error("Unable to load profile.");
  return (
    <>
      <h1 className="text-3xl font-semibold">Your creator profile</h1>
      <CreatorProfileForm profile={data as CreatorProfile} />
    </>
  );
}
