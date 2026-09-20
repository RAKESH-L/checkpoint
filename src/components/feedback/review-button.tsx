"use client";
import { useActionState } from "react";
import { reviewFeedback } from "@/app/admin/feedback/actions";

export function ReviewButton({ id }: { id: string }) {
  const [state, action, pending] = useActionState(reviewFeedback, {});
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <button disabled={pending} className="btn-secondary text-xs">
        {pending ? "Saving…" : "Mark reviewed"}
      </button>
      {state.error && (
        <p role="alert" className="mt-2 text-xs text-red-700">
          {state.error}
        </p>
      )}
      {state.success && (
        <p role="status" className="mt-2 text-xs text-emerald-700">
          {state.success}
        </p>
      )}
    </form>
  );
}
