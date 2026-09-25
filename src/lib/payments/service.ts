import "server-only";
import { createHash } from "node:crypto";
import { createServiceClient } from "@/utils/supabase/service";
import { cashfreeConfig } from "./config";
import {
  providerRequest,
  verifiedPayment,
  type InternalOrder,
  type ProviderOrder,
  type ProviderPayment,
} from "./provider";
export async function findOrder(merchant: string) {
  const { mode } = cashfreeConfig();
  const { data, error } = await createServiceClient()
    .from("orders")
    .select("*")
    .eq("merchant_order_id", merchant)
    .eq("environment", mode)
    .maybeSingle();
  if (error) throw new Error("Orders unavailable");
  return data as InternalOrder | null;
}
export async function reconcile(order: InternalOrder, eventKey?: string) {
  const config = cashfreeConfig();
  if (order.environment !== config.mode)
    throw new Error("Environment mismatch");
  const db = createServiceClient();
  const path = "/orders/" + encodeURIComponent(order.merchant_order_id);
  const [provider, payments] = await Promise.all([
    providerRequest<ProviderOrder>(path),
    providerRequest<ProviderPayment[]>(path + "/payments"),
  ]);
  const payment = verifiedPayment(order, provider, payments);
  const key =
    eventKey ??
    createHash("sha256")
      .update(
        [
          config.mode,
          order.id,
          provider.order_status,
          payment?.cf_payment_id,
          payment?.payment_status,
        ].join(":"),
      )
      .digest("hex");
  const { data, error } = await db.rpc("record_verified_payment", {
    p_order: order.id,
    p_environment: config.mode,
    p_merchant: provider.order_id,
    p_provider_order: String(provider.cf_order_id),
    p_customer: provider.customer_details.customer_id,
    p_amount: provider.order_amount,
    p_currency: provider.order_currency,
    p_provider_status: provider.order_status,
    p_payment: payment ? String(payment.cf_payment_id) : null,
    p_payment_status: payment?.payment_status ?? null,
    p_event: key,
  });
  if (error) throw new Error("Unable to persist verified payment");
  return data as string;
}
