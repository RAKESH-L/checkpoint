import { requireAdmin } from "@/lib/auth";
import {
  payoutConfigStatus,
  requireFinanceEnvironment,
} from "@/lib/payouts/config";
import { commissionSummary } from "@/lib/payouts/commission";
import {
  PayoutControl,
  PayoutPolicyForm,
} from "@/components/admin/payout-control";
const money = (v: unknown) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(
    Number(v || 0) / 100,
  );
export default async function AdminPayouts() {
  const { supabase } = await requireAdmin();
  const config = payoutConfigStatus();
  let environment;
  try {
    environment = requireFinanceEnvironment();
  } catch {
    return (
      <div className="panel">
        Payout administration is blocked: financial environment identity
        mismatch.
      </div>
    );
  }
  const results = await Promise.all([
    supabase
      .from("site_settings")
      .select(
        "creator_commission_mode,creator_commission_fixed_minor,creator_commission_bps,creator_hold_seconds,creator_policy_version",
      )
      .eq("id", 1)
      .single(),
    supabase
      .from("creator_earnings")
      .select("*")
      .eq("environment", environment)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("creator_payouts")
      .select("*")
      .eq("environment", environment)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("creator_payout_profiles")
      .select("*,creator_profiles(display_name,status)")
      .order("updated_at", { ascending: false })
      .limit(100),
    supabase
      .from("creator_beneficiaries")
      .select("creator_id,masked_destination,provider_status,created_at")
      .eq("environment", environment)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("creator_payout_terms")
      .select("*")
      .order("accepted_at", { ascending: false })
      .limit(100),
    supabase
      .from("creator_financial_adjustments")
      .select("*")
      .eq("environment", environment)
      .order("created_at", { ascending: false })
      .limit(100),
  ]);
  if (results.some((r) => r.error || !r.data))
    return (
      <div className="panel">
        Payout records unavailable. Confirm migrations 009, 010 and 011 are
        installed on the verified database.
      </div>
    );
  const [
    settings,
    earnings,
    payouts,
    profiles,
    beneficiaries,
    terms,
    adjustments,
  ] = results;
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">Creator payouts</h1>
      <div className="panel">
        <p>
          {environment === "production" ? "Production" : "Sandbox"} execution:{" "}
          {config.enabled ? "Enabled" : "Disabled"}.
        </p>
        {config.missing.length > 0 && (
          <p className="mt-2 break-words text-sm">
            Missing configuration: {config.missing.join(", ")}
          </p>
        )}
        <p className="mt-2 text-sm">
          This view shows the latest 100 records per section. Actions operate
          only on existing authoritative records.
        </p>
      </div>
      <PayoutPolicyForm
        environment={environment}
        mode={settings.data!.creator_commission_mode}
        fixedMinor={settings.data!.creator_commission_fixed_minor}
        commission={settings.data!.creator_commission_bps}
        hold={settings.data!.creator_hold_seconds}
      />
      <section className="panel">
        <h2 className="text-xl font-semibold">Creator onboarding & terms</h2>
        {profiles.data!.map((p: Record<string, unknown>) => (
          <div className="mt-4 border-t pt-4" key={String(p.creator_id)}>
            <p>
              {String(
                (p.creator_profiles as { display_name?: string })
                  ?.display_name || p.creator_id,
              )}{" "}
              · {String(p.payout_method)} ·{" "}
              {String(
                (p.creator_profiles as { status?: string })?.status || "",
              )}
            </p>
            <p className="text-xs text-slate-500">{String(p.creator_id)}</p>
            {beneficiaries
              .data!.filter((b) => b.creator_id === p.creator_id)
              .map((b) => (
                <p key={b.created_at} className="text-sm">
                  {b.masked_destination} · {b.provider_status}
                </p>
              ))}
            {terms
              .data!.filter((t) => t.creator_id === p.creator_id)
              .map((t) => (
                <p key={t.payout_method + t.terms_version} className="text-sm">
                  {t.payout_method} · {t.terms_version} · accepted{" "}
                  {t.accepted_at}
                </p>
              ))}
          </div>
        ))}
      </section>
      <section className="panel">
        <h2 className="text-xl font-semibold">Earnings & reconciliation</h2>
        {earnings.data!.map((e) => (
          <article key={e.id} className="mt-4 border-t pt-4">
            <p className="font-medium">
              {e.note_slug} · {money(e.gross_minor)} gross ·{" "}
              {e.creator_minor === null
                ? "Calculation pending"
                : `${money(e.creator_minor)} creator`}
            </p>
            <p className="break-all text-sm">
              Creator {e.creator_id} · {e.status} · {e.hold_reason}
            </p>
            <p className="text-xs">
              Policy {e.policy_version || "Missing"} ·{" "}
              {commissionSummary(
                e.commission_mode,
                e.commission_mode === "fixed"
                  ? e.commission_fixed_minor
                  : e.commission_bps,
              )}
            </p>
            {e.creator_minor === null && (
              <PayoutControl
                operation="calculate"
                id={e.id}
                label="Reconcile using current policy"
              />
            )}
            <PayoutControl
              operation="execute"
              id={e.id}
              label={`Check eligibility & initiate ${environment === "production" ? "Production" : "Sandbox"} payout`}
              disabled={!config.enabled}
            />
            <PayoutControl
              operation="refunds"
              id={e.order_id}
              label="Reconcile verified refunds"
            />
            <PayoutControl
              operation={e.manual_hold ? "release-hold" : "hold"}
              id={e.id}
              label={
                e.manual_hold ? "Release manual hold only" : "Place manual hold"
              }
            />
          </article>
        ))}
      </section>
      <section className="panel">
        <h2 className="text-xl font-semibold">Transfer attempts</h2>
        {payouts.data!.map((p) => (
          <article key={p.id} className="mt-4 border-t pt-4">
            <p>
              {money(p.amount_minor)} · {p.status} ·{" "}
              {p.provider_status || "Not submitted"} · {p.provider_code || ""}
            </p>
            <p className="break-all text-xs">
              {p.transfer_reference} · {p.created_at} · {p.payout_method}
            </p>
            {p.reconciliation_required && (
              <p className="text-amber-800">
                Reconciliation required. No automatic retry.
              </p>
            )}
            {p.status === "reserved" && (
              <PayoutControl
                operation="submit"
                id={p.id}
                label="Submit existing reservation once"
                disabled={!config.enabled}
              />
            )}
            <PayoutControl
              operation="reconcile"
              id={p.id}
              label="Query provider status"
            />
          </article>
        ))}
      </section>
      <section className="panel">
        <h2 className="text-xl font-semibold">Financial adjustments</h2>
        {adjustments.data!.map((a) => (
          <p key={a.id} className="mt-3 break-all text-sm">
            {a.kind} · {money(a.gross_minor)} · order {a.order_id} ·{" "}
            {a.created_at}
          </p>
        ))}
      </section>
    </div>
  );
}
