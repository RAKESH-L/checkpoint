"use client";
import { useActionState } from "react";
import { manageCreatorPayout } from "@/app/admin/payouts/actions";
export function PayoutControl({
  operation,
  id,
  label,
}: {
  operation: string;
  id: string;
  label: string;
}) {
  const [state, action, pending] = useActionState(manageCreatorPayout, {});
  return (
    <form action={action} className="my-3 space-y-2">
      <input type="hidden" name="operation" value={operation} />
      <input type="hidden" name="id" value={id} />
      {["calculate", "hold", "release-hold"].includes(operation) && (
        <label className="field-label">
          Reconciliation reason
          <input
            className="field mt-1"
            name="reason"
            required
            minLength={5}
            maxLength={500}
          />
        </label>
      )}
      <button className="btn-secondary" disabled={pending}>
        {pending ? "Working…" : label}
      </button>
      <p role="status" className="text-sm">
        {state.error || state.success}
      </p>
    </form>
  );
}
export function PayoutPolicyForm({
  commission,
  hold,
}: {
  commission: number | null;
  hold: number | null;
}) {
  const [state, action, pending] = useActionState(manageCreatorPayout, {});
  return (
    <form action={action} className="panel space-y-4">
      <input type="hidden" name="operation" value="policy" />
      <h2 className="text-xl font-semibold">Sandbox policy</h2>
      <p className="text-sm text-slate-600">
        No default split or delay. Blank values block calculation or
        eligibility. Saving creates an audited policy version; previously
        calculated sales keep their original split.
      </p>
      <label className="field-label">
        Platform commission (basis points; 100 = 1%)
        <input
          className="field mt-2"
          name="commission"
          type="number"
          min={0}
          max={10000}
          step={1}
          defaultValue={commission ?? ""}
        />
      </label>
      <label className="field-label">
        Hold duration (seconds)
        <input
          className="field mt-2"
          name="hold"
          type="number"
          min={0}
          max={31536000}
          step={1}
          defaultValue={hold ?? ""}
        />
      </label>
      <button className="btn-primary" disabled={pending}>
        Save policy
      </button>
      <p role="status" className="text-sm">
        {state.error || state.success}
      </p>
    </form>
  );
}
