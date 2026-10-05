"use client";
import { useActionState } from "react";
import {
  savePayoutMethod,
  onboardBeneficiary,
  refreshBeneficiary,
} from "@/app/creator/payouts/actions";
import {
  PAYOUT_TERMS_VERSION,
  type PayoutMethod,
} from "@/lib/payouts/validation";
import { payoutTerms } from "@/lib/payouts/terms";

export function PayoutMethodCard({
  method,
  selected,
}: {
  method: PayoutMethod;
  selected: boolean;
}) {
  const [state, action, pending] = useActionState(savePayoutMethod, {});
  return (
    <section
      className={`panel space-y-4 ${selected ? "ring-2 ring-indigo-500" : ""}`}
    >
      <h2 className="text-xl font-semibold">
        {method === "easy_split"
          ? "Cashfree Easy Split"
          : "Cashfree PG + Payouts"}
      </h2>
      <p className="text-sm font-medium text-indigo-700">
        {method === "easy_split"
          ? "Integration pending / not yet active"
          : "Sandbox integration · payouts subject to eligibility"}
        {selected ? " · Selected" : ""}
      </p>
      <p className="text-sm text-slate-600">
        {method === "easy_split"
          ? "Automatic allocation between the creator and Checkpoint, once the future integration is activated."
          : "Checkpoint verifies the customer payment, records your earnings, and transfers eligible earnings through Cashfree Payouts."}
      </p>
      <details>
        <summary className="cursor-pointer font-medium">
          Read {method === "easy_split" ? "Easy Split" : "PG + Payouts"} terms
        </summary>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-600">
          {payoutTerms[method].map((term) => (
            <li key={term}>{term}</li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-slate-500">
          Version {PAYOUT_TERMS_VERSION}. Product/platform terms for later legal
          review; not final legal advice.
        </p>
      </details>
      <form action={action} className="space-y-3">
        <input type="hidden" name="method" value={method} />
        <input type="hidden" name="version" value={PAYOUT_TERMS_VERSION} />
        <label className="flex items-start gap-2 text-sm">
          <input className="mt-1" type="checkbox" name="accept" required />I
          accept the current terms for this payout method.
        </label>
        <button className="btn-primary" disabled={pending}>
          {pending ? "Saving…" : "Save preference"}
        </button>
        <p role="status" className="text-sm">
          {state.error || state.success}
        </p>
      </form>
    </section>
  );
}
export function BeneficiaryForm({ enabled }: { enabled: boolean }) {
  const [state, action, pending] = useActionState(onboardBeneficiary, {});
  const [refresh, check, checking] = useActionState(refreshBeneficiary, {});
  return (
    <section className="panel space-y-4">
      <h2 className="text-xl font-semibold">Beneficiary setup</h2>
      <p className="text-sm text-slate-600">
        Select PG + Payouts and accept its terms first. Account details are sent
        securely to Cashfree; Checkpoint retains only a provider reference and
        the last four characters. Active or uncertain transfers may block
        changes.
      </p>
      {!enabled && (
        <p className="text-sm text-amber-800">
          Sandbox onboarding is not configured yet. Your earnings remain
          recorded.
        </p>
      )}
      <form
        action={action}
        className="grid gap-4 sm:grid-cols-2"
        autoComplete="off"
      >
        <label className="field-label">
          Account holder name
          <input
            className="field mt-2"
            name="name"
            required
            maxLength={100}
            disabled={!enabled || pending}
          />
        </label>
        <label className="field-label">
          Bank account number
          <input
            className="field mt-2"
            type="password"
            name="account"
            required
            minLength={4}
            maxLength={25}
            autoComplete="new-password"
            disabled={!enabled || pending}
          />
        </label>
        <label className="field-label">
          IFSC
          <input
            className="field mt-2"
            name="ifsc"
            required
            maxLength={11}
            disabled={!enabled || pending}
          />
        </label>
        <div className="flex items-end">
          <button className="btn-primary" disabled={!enabled || pending}>
            {pending ? "Submitting…" : "Submit beneficiary"}
          </button>
        </div>
        <p role="status" className="text-sm sm:col-span-2">
          {state.error || state.success}
        </p>
      </form>
      <form action={check}>
        <button className="btn-secondary" disabled={!enabled || checking}>
          Check verification
        </button>
        <p role="status" className="mt-2 text-sm">
          {refresh.error || refresh.success}
        </p>
      </form>
    </section>
  );
}
