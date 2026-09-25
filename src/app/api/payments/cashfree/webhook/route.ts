import { createHash } from "node:crypto";
import { cashfreeConfig } from "@/lib/payments/config";
import { verifyWebhook } from "@/lib/payments/signature";
import {
  limitedBody,
  PaymentError,
  paymentFailure,
  paymentJson,
} from "@/lib/payments/http";
import { findOrder, reconcile } from "@/lib/payments/service";
import { validOrderId } from "@/lib/payments/validation";
export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    const config = cashfreeConfig();
    const raw = await limitedBody(request, 65536);
    if (
      !verifyWebhook(
        raw,
        request.headers.get("x-webhook-timestamp"),
        request.headers.get("x-webhook-signature"),
        config.secret,
      )
    )
      throw new PaymentError(401, "Invalid webhook signature.");
    let event;
    try {
      event = JSON.parse(raw.toString("utf8"));
    } catch {
      throw new PaymentError(400, "Invalid webhook.");
    }
    if (
      !event ||
      typeof event !== "object" ||
      ![
        "PAYMENT_SUCCESS_WEBHOOK",
        "PAYMENT_FAILED_WEBHOOK",
        "PAYMENT_USER_DROPPED_WEBHOOK",
      ].includes(event.type) ||
      !validOrderId(event.data?.order?.order_id)
    )
      throw new PaymentError(400, "Unsupported payment event.");
    const order = await findOrder(event.data.order.order_id);
    if (!order) throw new PaymentError(404, "Order not found.");
    // Signed payload is only a notification. Independently fetch authoritative order/payment data.
    // Never claim the browser polling cooldown here: a recent poll must not drop a webhook.
    // Return 200 only after the atomic database write; failures invite Cashfree's retry.
    await reconcile(order, createHash("sha256").update(raw).digest("hex"));
    return paymentJson({ received: true });
  } catch (error) {
    return paymentFailure(error);
  }
}
