import { getViewer } from "@/lib/auth";
import { findOrder, reconcile } from "@/lib/payments/service";
import { validOrderId } from "@/lib/payments/validation";
import { PaymentError, paymentFailure, paymentJson } from "@/lib/payments/http";
import { createServiceClient } from "@/utils/supabase/service";
export const runtime = "nodejs";
export async function GET(request: Request) {
  try {
    const viewer = await getViewer();
    if (!viewer) throw new PaymentError(401, "Sign in to check your payment.");
    const id = new URL(request.url).searchParams.get("order_id");
    if (!validOrderId(id))
      throw new PaymentError(400, "Invalid order reference.");
    const order = await findOrder(id);
    if (!order || (order.user_id !== viewer.user.id && !viewer.isAdmin))
      throw new PaymentError(404, "Order not found.");
    const { data: claimed, error } = await createServiceClient().rpc(
      "claim_payment_check",
      { p_order: order.id },
    );
    if (error) throw new Error("Status unavailable");
    const status =
      claimed && order.status !== "refunded"
        ? await reconcile(order)
        : order.status;
    return paymentJson({
      order_id: id,
      status,
      note_slug: order.note_slug,
      mode: order.environment,
    });
  } catch (error) {
    return paymentFailure(error);
  }
}
