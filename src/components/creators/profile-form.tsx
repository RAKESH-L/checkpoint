"use client";
import { useActionState } from "react";
import { saveCreatorProfile } from "@/app/creator/actions";
import type { CreatorProfile } from "@/lib/creators";
export function CreatorProfileForm({
  profile,
}: {
  profile?: CreatorProfile | null;
}) {
  const [state, action, pending] = useActionState(saveCreatorProfile, {});
  return (
    <form action={action} className="panel mt-8 space-y-5 max-w-2xl">
      <label className="field-label">
        Display name
        <input
          className="field mt-2"
          name="display_name"
          required
          minLength={2}
          maxLength={80}
          defaultValue={profile?.display_name}
        />
      </label>
      <label className="field-label">
        Short bio
        <textarea
          className="field mt-2"
          name="bio"
          required
          minLength={10}
          maxLength={1000}
          rows={4}
          defaultValue={profile?.bio}
        />
      </label>
      <label className="field-label">
        Expertise and topics
        <textarea
          className="field mt-2"
          name="expertise"
          required
          minLength={2}
          maxLength={500}
          rows={3}
          defaultValue={profile?.expertise}
        />
      </label>
      <label className="field-label">
        Experience (optional)
        <textarea
          className="field mt-2"
          name="experience"
          maxLength={2000}
          rows={4}
          defaultValue={profile?.experience}
        />
      </label>
      <p className="text-sm text-slate-500">
        Your display name will appear with approved notes. Do not include
        private information, bank details, or identity documents.
      </p>
      {state.error && (
        <p role="alert" className="text-red-700">
          {state.error}
        </p>
      )}
      {state.success && (
        <p role="status" className="text-emerald-700">
          {state.success}
        </p>
      )}
      <button disabled={pending} className="btn-primary">
        {pending
          ? "Saving..."
          : profile?.status === "approved"
            ? "Save profile"
            : profile?.status === "rejected"
              ? "Resubmit application"
              : profile
                ? "Update application"
                : "Submit application"}
      </button>
    </form>
  );
}
