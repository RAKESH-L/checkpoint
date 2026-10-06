"use client";
import { useActionState, useState } from "react";
import {
  commissionSummary,
  commissionInput,
  parseCommission,
  type CommissionMode,
} from "@/lib/payouts/commission";
import { manageCreatorPayout } from "@/app/admin/payouts/actions";
export function PayoutControl({
  operation,
  id,
  label,
  disabled = false,
}: {
  operation: string;
  id: string;
  label: string;
  disabled?: boolean;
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
      <button className="btn-secondary" disabled={pending || disabled}>
        {pending ? "Working…" : label}
      </button>
      <p role="status" className="text-sm">
        {state.error || state.success}
      </p>
    </form>
  );
}
export function PayoutPolicyForm({
  environment = "sandbox",
  mode,
  commission,
  fixedMinor,
  hold,
}: {
  environment?: "sandbox" | "production";
  mode: CommissionMode | null;
  commission: number | null;
  fixedMinor: number | null;
  hold: number | null;
}) {
  const [state, action, pending] = useActionState(manageCreatorPayout, {});
  const [selected, setSelected] = useState<CommissionMode | null>(mode);
  const initial = mode === "fixed" ? fixedMinor : commission;
  const [amount, setAmount] = useState(
    initial === null ? "" : commissionInput(initial),
  );
  let summary = "Choose a commission type and enter its value.";
  try {
    const parsed = parseCommission(selected, amount);
    summary = commissionSummary(parsed.mode, parsed.value);
  } catch {
    /* Incomplete input has no implied policy. */
  }
  return (
    <form action={action} className="panel space-y-4">
      <input type="hidden" name="operation" value="policy" />
      <h2 className="text-xl font-semibold">
        {environment === "production" ? "Production" : "Sandbox"} policy
      </h2>
      <p className="text-sm text-slate-600">
        No default commission or delay. A blank hold blocks payout eligibility.
        Saving creates an audited policy version; previously calculated sales
        keep their original split.
      </p>
      <p className="text-sm">
        Saved policy: {commissionSummary(mode, initial)}
      </p>
      <fieldset className="space-y-2">
        <legend className="field-label">Commission type</legend>
        {(["fixed", "percentage"] as const).map((value) => (
          <label className="mr-4 inline-flex items-center gap-2" key={value}>
            <input
              type="radio"
              name="mode"
              value={value}
              required
              checked={selected === value}
              onChange={() => {
                setSelected(value);
                setAmount("");
              }}
            />
            {value === "fixed" ? "Fixed amount" : "Percentage"}
          </label>
        ))}
      </fieldset>
      <label className="field-label">
        {selected === "fixed"
          ? "Platform commission amount (₹)"
          : "Platform commission (%)"}
        <input
          className="field mt-2"
          name="commission"
          type="number"
          min={0}
          max={selected === "percentage" ? 100 : undefined}
          step="0.01"
          required
          disabled={selected === null}
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
        />
      </label>
      <p aria-live="polite" className="text-sm">
        Proposed policy: {summary}
      </p>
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
