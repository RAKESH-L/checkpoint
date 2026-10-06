import { createHash } from "node:crypto";
import { payoutReconciliationConfig } from "@/lib/payouts/config";
import { verifyWebhook } from "@/lib/payments/signature";
import {
  limitedBody,
  PaymentError,
  paymentFailure,
  paymentJson,
} from "@/lib/payments/http";
import { createServiceClient } from "@/utils/supabase/service";
import { recordTransfer } from "@/lib/payouts/service";
import type { Payout } from "@/lib/payouts/provider";
export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    const config = payoutReconciliationConfig();
    const raw = await limitedBody(request, 65536);
    if (
      !verifyWebhook(
        raw,
        request.headers.get("x-webhook-timestamp"),
        request.headers.get("x-webhook-signature"),
        config.clientSecret,
      )
    )
      throw new PaymentError(401, "Invalid webhook signature.");
    const event = JSON.parse(raw.toString("utf8"));
    // Cashfree sends this signed event during Test & Add Webhook.
    // It has no transfer identity and must never mutate the financial ledger.
    if (event.type === "LOW_BALANCE_ALERT")
      return paymentJson({ received: true });
    if (
      ![
        "TRANSFER_ACKNOWLEDGED",
        "TRANSFER_SUCCESS",
        "TRANSFER_FAILED",
        "TRANSFER_REVERSED",
        "TRANSFER_REJECTED",
      ].includes(event.type) ||
      !/^cpp_[a-f0-9]{32}$/.test(event.data?.transfer_id)
    )
      throw new PaymentError(400, "Unsupported payout event.");
    const db = createServiceClient();
    const { data, error } = await db
      .from("creator_payouts")
      .select("*")
      .eq("transfer_reference", event.data.transfer_id)
      .eq("environment", config.environment)
      .single();
    if (error || !data) throw new PaymentError(404, "Payout not found.");
    await recordTransfer(
      db,
      data as Payout,
      event.data,
      createHash("sha256").update(raw).digest("hex"),
    );
    return paymentJson({ received: true });
  } catch (error) {
    return paymentFailure(error);
  }
}
