import { cashfreeConfig } from "@/lib/payments/config";
import { verifyWebhook } from "@/lib/payments/signature";
import { findOrder, reconcile } from "@/lib/payments/service";
import { validOrderId } from "@/lib/payments/validation";
import {
  limitedBody,
  PaymentError,
  paymentFailure,
  paymentJson,
} from "@/lib/payments/http";
import { requireFinanceEnvironment } from "@/lib/payouts/config";
import { reconcileCreatorRefunds } from "@/lib/payouts/refunds";
export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    const environment = requireFinanceEnvironment();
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
    const event = JSON.parse(raw.toString("utf8"));
    if (
      event.type !== "REFUND_STATUS_WEBHOOK" ||
      !validOrderId(event.data?.refund?.order_id)
    )
      throw new PaymentError(400, "Unsupported refund event.");
    const order = await findOrder(event.data.refund.order_id);
    if (!order || order.environment !== environment)
      throw new PaymentError(404, "Order not found.");
    // Handles refund notification before the original payment webhook. Both
    // payment and refunds are fetched from PG; signed amounts are not trusted.
    await reconcile(order);
    await reconcileCreatorRefunds(order);
    return paymentJson({ received: true });
  } catch (error) {
    return paymentFailure(error);
  }
}
