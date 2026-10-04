import { requireCreator } from "@/lib/creators";
import { paymentEnvironment } from "@/lib/payments/config";
import { payoutConfigStatus } from "@/lib/payouts/config";
import {
  BeneficiaryForm,
  PayoutMethodCard,
} from "@/components/creators/payout-forms";
const money = (value: unknown) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(
    Number(value || 0) / 100,
  );
export default async function CreatorPayoutsPage() {
  const { supabase, user } = await requireCreator();
  const environment = paymentEnvironment();
  if (!environment)
    return (
      <div className="panel">
        Earnings are unavailable until the payment environment is configured.
      </div>
    );
  const [profile, summary, payouts, beneficiaries, earnings] =
    await Promise.all([
      supabase
        .from("creator_payout_profiles")
        .select("payout_method")
        .eq("creator_id", user.id)
        .maybeSingle(),
      supabase.rpc("creator_financial_summary", { p_environment: environment }),
      supabase
        .from("creator_payouts")
        .select(
          "id,amount_minor,status,created_at,payout_method,reconciliation_required",
        )
        .eq("creator_id", user.id)
        .eq("environment", environment)
        .order("created_at", { ascending: false })
        .limit(50),
      supabase
        .from("creator_beneficiaries")
        .select("masked_destination,provider_status")
        .eq("creator_id", user.id)
        .eq("environment", environment)
        .order("created_at", { ascending: false })
        .limit(1),
      supabase.rpc("my_creator_earnings", { p_environment: environment }),
    ]);
  if ([profile, summary, payouts, beneficiaries, earnings].some((r) => r.error))
    return (
      <div className="panel">
        Earnings are temporarily unavailable. Please contact Checkpoint support.
      </div>
    );
  const totals = summary.data || {};
  const beneficiary = beneficiaries.data?.[0];
  return (
    <div className="space-y-7">
      <div>
        <p className="eyebrow">Creator finances</p>
        <h1 className="mt-2 text-3xl font-bold">Earnings & payouts</h1>
        <p className="mt-3 text-slate-600">
          Every verified sale is recorded. Payouts require accepted terms,
          verified onboarding and an approved payout policy.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {[
          ["Gross sales", totals.gross_minor],
          ["Original creator earnings", totals.creator_minor],
          ["After adjustments", totals.net_creator_minor],
          ["Held / awaiting review", totals.held_minor],
          ["Pending transfers", totals.pending_minor],
          ["Paid", totals.paid_minor],
          ["Available / eligible", totals.available_minor],
          ["Failed transfers", totals.failed_minor],
        ].map(([label, value]) => (
          <div className="panel" key={label}>
            <p className="text-sm text-slate-600">{label}</p>
            <p className="mt-2 text-2xl font-semibold">{money(value)}</p>
          </div>
        ))}
      </div>
      {Number(totals.uncalculated) > 0 && (
        <p className="rounded-xl bg-amber-50 p-4 text-amber-900">
          {totals.uncalculated} sale(s) await commission configuration and an
          explicit review. Their creator share is not included in calculated
          totals.
        </p>
      )}
      <div className="grid gap-5 xl:grid-cols-2">
        <PayoutMethodCard
          method="easy_split"
          selected={profile.data?.payout_method === "easy_split"}
        />
        <PayoutMethodCard
          method="pg_payouts"
          selected={profile.data?.payout_method === "pg_payouts"}
        />
      </div>
      <p className="text-sm">
        Onboarding:{" "}
        {beneficiary
          ? `${beneficiary.provider_status === "VERIFIED" ? "Ready" : "Needs verification / attention"} · ${beneficiary.masked_destination} · ${beneficiary.provider_status}`
          : "Not started"}
      </p>
      <BeneficiaryForm enabled={payoutConfigStatus().configured} />
      <section className="panel">
        <h2 className="text-xl font-semibold">Recent earnings</h2>
        <p className="mt-2 text-sm text-slate-500">
          Latest 50 sales. Original amounts are retained; refunds appear in the
          adjusted summary.
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr>
                <th>Note</th>
                <th>Gross</th>
                <th>Creator share</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {earnings.data?.map(
                (e: {
                  id: string;
                  note_slug: string;
                  gross_minor: number;
                  creator_minor: number | null;
                  status: string;
                  hold_reason: string;
                }) => (
                  <tr key={e.id} className="border-t">
                    <td className="py-3 pr-3">{e.note_slug}</td>
                    <td>{money(e.gross_minor)}</td>
                    <td>
                      {e.creator_minor === null
                        ? "Awaiting calculation"
                        : money(e.creator_minor)}
                    </td>
                    <td>
                      {e.status.replaceAll("_", " ")}{" "}
                      {e.hold_reason &&
                        `· ${e.hold_reason.replaceAll("_", " ")}`}
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
          {!earnings.data?.length && (
            <p className="py-4 text-slate-500">
              Your verified creator sales will appear here.
            </p>
          )}
        </div>
      </section>
      <section className="panel">
        <h2 className="text-xl font-semibold">Payout history</h2>
        <p className="mt-2 text-sm text-slate-500">Latest 50 transfers.</p>
        <ul className="mt-4 space-y-3">
          {payouts.data?.map((p) => (
            <li key={p.id} className="rounded-xl border p-3">
              <strong>{money(p.amount_minor)}</strong> ·{" "}
              {p.status.replaceAll("_", " ")} ·{" "}
              {new Date(p.created_at).toLocaleDateString("en-IN")}
              <p className="mt-1 text-xs text-slate-500">
                PG + Payouts · Reference {p.id}
                {p.reconciliation_required ? " · Reconciliation required" : ""}
              </p>
            </li>
          ))}
        </ul>
        {!payouts.data?.length && (
          <p className="mt-4 text-sm text-slate-500">No payouts yet.</p>
        )}
      </section>
    </div>
  );
}
