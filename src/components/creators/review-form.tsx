"use client";
import { useActionState } from "react";
import { reviewCreator, reviewCreatorNote } from "@/app/admin/creators/actions";
export function ReviewForm({
  id,
  kind,
}: {
  id: string;
  kind: "creator" | "note";
}) {
  const [state, action, pending] = useActionState(
    kind === "creator" ? reviewCreator : reviewCreatorNote,
    {},
  );
  return (
    <form
      action={action}
      className="mt-6 space-y-4 border-t border-slate-100 pt-5"
    >
      <input type="hidden" name="id" value={id} />
      <label className="field-label">
        Review decision
        <select name="status" className="field mt-2" required defaultValue="">
          <option value="" disabled>
            Choose a decision
          </option>
          <option value="approved">Approve</option>
          <option value="rejected">Reject</option>
          {kind === "creator" && <option value="suspended">Suspend</option>}
        </select>
      </label>
      <label className="field-label">
        Reason (optional)
        <textarea
          name="reason"
          maxLength={1000}
          rows={3}
          className="field mt-2"
        />
      </label>
      <p className="text-xs text-slate-500">
        {kind === "creator"
          ? "Suspending or rejecting a creator removes their notes from sale. Paid customers retain their library access."
          : "Approval publishes the note. Rejection removes it from sale and allows the creator to revise it."}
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
        {pending ? "Saving..." : "Save decision"}
      </button>
    </form>
  );
}
