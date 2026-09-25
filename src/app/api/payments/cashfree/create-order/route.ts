import { getViewer } from "@/lib/auth";
import { cashfreeConfig } from "@/lib/payments/config";
import { checkoutInput, moneyMinor } from "@/lib/payments/validation";
import {
  limitedBody,
  paymentFailure,
  PaymentError,
  paymentJson,
  requireSameOrigin,
} from "@/lib/payments/http";
import {
  openProviderOrder,
  cartOriginalPrice,
  type CartPrices,
  type InternalOrder,
} from "@/lib/payments/provider";
import { createClient } from "@/utils/supabase/server";
import { createServiceClient } from "@/utils/supabase/service";
export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    const viewer = await getViewer();
    if (!viewer)
      throw new PaymentError(401, "Sign in to purchase these notes.");
    const config = cashfreeConfig();
    requireSameOrigin(request, config.siteUrl);
    let input;
    try {
      input = checkoutInput(
        JSON.parse((await limitedBody(request)).toString("utf8")),
      );
    } catch (error) {
      if (error instanceof PaymentError) throw error;
      throw new PaymentError(
        400,
        "Choose a note and enter a valid 10-digit Indian mobile number.",
      );
    }
    if (!viewer.user.email)
      throw new PaymentError(400, "Your account needs an email address.");
    const db = createServiceClient();
    const { data: owned, error: ownershipError } = await db
      .from("purchases")
      .select("id")
      .eq("user_id", viewer.user.id)
      .eq("note_slug", input.note_slug)
      .eq("environment", config.mode)
      .maybeSingle();
    if (ownershipError) throw new Error("Purchase lookup failed");
    if (owned) return paymentJson({ purchased: true });
    const { data, error } = await db.rpc("reserve_payment_order", {
      p_user: viewer.user.id,
      p_slug: input.note_slug,
      p_environment: config.mode,
      p_email: viewer.user.email,
      p_name:
        typeof viewer.user.user_metadata?.full_name === "string"
          ? viewer.user.user_metadata.full_name.slice(0, 150)
          : null,
    });
    if (error)
      throw new PaymentError(
        error.code === "P0003" ? 429 : 409,
        error.code === "P0003"
          ? "Please wait before starting another checkout."
          : "This note is unavailable or already in your library.",
      );
    const order = data as InternalOrder;
    try {
      moneyMinor(order.amount);
    } catch {
      throw new PaymentError(
        409,
        "This note must cost at least ₹1.00 to start checkout.",
      );
    }
    let cartPrices: CartPrices | undefined;
    if (!order.cashfree_order_id) {
      // Public price columns are read on the server with the buyer's RLS scope.
      // The service role needs no broader notes grants, and order.amount remains
      // the authoritative discounted price from the atomic reservation RPC.
      const reader = await createClient();
      const { data: prices, error: priceError } = await reader
        .from("notes")
        .select("original_price,discounted_price")
        .eq("slug", order.note_slug)
        .eq("published", true)
        .maybeSingle();
      if (priceError) throw new Error("Note prices unavailable");
      try {
        cartOriginalPrice(order, prices ?? undefined);
      } catch {
        throw new PaymentError(
          409,
          "The note price changed or is unavailable. Please retry after this checkout expires.",
        );
      }
      cartPrices = {
        original_price: prices!.original_price,
        discounted_price: prices!.discounted_price,
      };
    }
    // Reservation + provider idempotency protect repeated checkout requests.
    // The status-polling cooldown must not gate checkout or signed webhooks.
    const provider = await openProviderOrder(order, input.phone, cartPrices);
    // Persist only non-sensitive provider identifiers. Retry uses the same order/idempotency key.
    const { error: updateError } = await db
      .from("orders")
      .update({ cashfree_order_id: String(provider.cf_order_id) })
      .eq("id", order.id)
      .is("cashfree_order_id", null);
    if (updateError) throw new Error("Unable to bind provider order");
    if (provider.order_status === "PAID")
      return paymentJson({
        order_id: order.merchant_order_id,
        check_status: true,
      });
    if (provider.order_status !== "ACTIVE" || !provider.payment_session_id)
      throw new PaymentError(
        409,
        "This checkout has expired. Please try again after its expiry.",
      );
    return paymentJson({
      order_id: order.merchant_order_id,
      payment_session_id: provider.payment_session_id,
      mode: config.mode,
    });
  } catch (error) {
    return paymentFailure(error);
  }
}
