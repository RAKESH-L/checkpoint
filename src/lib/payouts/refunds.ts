import "server-only";
import { createServiceClient } from "@/utils/supabase/service";
import { providerRequest, type InternalOrder } from "@/lib/payments/provider";
import { cashfreeConfig } from "@/lib/payments/config";
import { requireFinanceEnvironment } from "./config";
import { minorUnits } from "./validation";
import { payoutRpc } from "./service";

export type ProviderRefund = {
  order_id: string;
  cf_refund_id: string;
  cf_payment_id: string;
  refund_status: string;
  refund_currency: string;
  refund_amount: number;
};
export async function reconcileCreatorRefunds(order: InternalOrder) {
  const environment = requireFinanceEnvironment();
  if (
    order.environment !== environment ||
    cashfreeConfig().mode !== environment
  )
    throw new Error("Matching payment environment required.");
  const refunds = await providerRequest<ProviderRefund[]>(
    "/orders/" + encodeURIComponent(order.merchant_order_id) + "/refunds",
  );
  if (!Array.isArray(refunds)) throw new Error("Invalid refund response.");
  const db = createServiceClient();
  const { data: earning, error: earningError } = await db
    .from("creator_earnings")
    .select("cashfree_payment_id")
    .eq("order_id", order.id)
    .eq("environment", environment)
    .maybeSingle();
  if (earningError) throw new Error("Earning reconciliation unavailable.");
  if (!earning) return; // Admin-managed notes have no creator obligation.
  for (const refund of refunds) {
    if (
      refund.order_id !== order.merchant_order_id ||
      refund.refund_currency !== "INR" ||
      !refund.cf_refund_id ||
      !/^[A-Za-z0-9_-]{1,100}$/.test(String(refund.cf_refund_id)) ||
      !refund.cf_payment_id
    )
      throw new Error("Refund verification mismatch.");
    if (refund.refund_status !== "SUCCESS") continue;
    if (String(refund.cf_payment_id) !== earning.cashfree_payment_id) continue;
    // Fetch the order's payments independently: an automatic refund for a failed
    // extra payment attempt must not reduce the successful sale's obligation.
    const { data, error } = await db
      .from("payments")
      .select("cashfree_payment_id,status")
      .eq("order_id", order.id)
      .eq("environment", environment)
      .eq("cashfree_payment_id", String(refund.cf_payment_id))
      .maybeSingle();
    if (error || !data || data.status !== "SUCCESS")
      throw new Error(
        "Reconcile the original verified payment before its refund.",
      );
    await payoutRpc(db, "record_creator_adjustment", {
      p_order: order.id,
      p_environment: environment,
      p_reference: String(refund.cf_refund_id),
      p_gross: minorUnits(refund.refund_amount),
      p_kind: "refund",
    });
  }
}
