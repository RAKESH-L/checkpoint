import Link from "next/link";
import { getViewer } from "@/lib/auth";
import { createClient } from "@/utils/supabase/server";
import { CreatorProfileForm } from "@/components/creators/profile-form";
import type { CreatorProfile } from "@/lib/creators";
export const metadata = {
  title: "Become a creator",
  robots: { index: false, follow: false },
};
export default async function BecomeCreator() {
  const viewer = await getViewer();
  if (!viewer)
    return (
      <div className="site-container section-space">
        <h1 className="text-3xl font-semibold">Share what you know.</h1>
        <p className="my-5">
          Apply to publish your handwritten interview notes on Checkpoint.
        </p>
        <Link href="/login" className="btn-primary">
          Sign in to apply
        </Link>
      </div>
    );
  if (viewer.isAdmin)
    return (
      <div className="site-container section-space">
        <Link href="/admin/creators" className="btn-primary">
          Review creator applications
        </Link>
      </div>
    );
  const db = await createClient();
  const { data, error } = await db
    .from("creator_profiles")
    .select("*")
    .eq("user_id", viewer.user.id)
    .maybeSingle();
  const profile = data as CreatorProfile | null;
  return (
    <div className="site-container section-space">
      <p className="eyebrow">Checkpoint creators</p>
      <h1 className="mt-3 text-3xl font-semibold">Share what you know.</h1>
      <p className="mt-4 text-slate-600 max-w-2xl">
        Tell us about your expertise. Our team reviews each application before
        enabling uploads.
      </p>
      {error ? (
        <p role="alert" className="panel mt-8">
          Creator applications are temporarily unavailable. Please try again
          later.
        </p>
      ) : (
        <>
          {profile && (
            <div className="panel mt-6">
              <p>
                Application status: <strong>{profile.status}</strong>
              </p>
              {profile.review_reason && (
                <p className="mt-3 whitespace-pre-wrap">
                  {profile.review_reason}
                </p>
              )}
            </div>
          )}
          {profile?.status === "approved" ? (
            <Link href="/creator" className="btn-primary mt-6">
              Open Creator Dashboard
            </Link>
          ) : profile?.status === "suspended" ? (
            <p className="mt-6">
              Your creator access is suspended. Contact support for help.
            </p>
          ) : (
            <CreatorProfileForm profile={profile} />
          )}
        </>
      )}
    </div>
  );
}
