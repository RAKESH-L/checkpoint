import "server-only";
import { CASHFREE_API_VERSION, cashfreeConfig } from "./config";
import { moneyMinor } from "./validation";
export type InternalOrder = {
  id: string;
  environment: string;
  user_id: string;
  note_slug: string;
  note_title: string;
  merchant_order_id: string;
  cashfree_order_id: string | null;
  amount: number | string;
  currency: string;
  status: string;
  customer_email: string;
  customer_name: string | null;
  expires_at: string;
};
export type ProviderOrder = {
  order_id: string;
  cf_order_id: string;
  order_amount: number;
  order_currency: string;
  order_status: string;
  customer_details: { customer_id: string };
  payment_session_id?: string;
};
export type ProviderPayment = {
  cf_payment_id: string;
  order_id: string;
  payment_amount: number;
  payment_currency: string;
  payment_status: string;
  payment_time: string;
};
export async function providerRequest<T>(
  path: string,
  body?: unknown,
  idempotencyKey?: string,
): Promise<T> {
  const config = cashfreeConfig();
  const response = await fetch(config.baseUrl + path, {
    method: body ? "POST" : "GET",
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(12000),
    headers: {
      "Content-Type": "application/json",
      "x-api-version": CASHFREE_API_VERSION,
      "x-client-id": config.appId,
      "x-client-secret": config.secret,
      ...(idempotencyKey ? { "x-idempotency-key": idempotencyKey } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  // Provider bodies and headers are deliberately never logged or returned as errors.
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error("Provider request failed");
  }
  return (await response.json()) as T;
}
export function verifyProviderOrder(
  order: InternalOrder,
  provider: ProviderOrder,
) {
  if (
    provider.order_id !== order.merchant_order_id ||
    !provider.cf_order_id ||
    String(provider.cf_order_id).length > 100 ||
    (order.cashfree_order_id &&
      String(provider.cf_order_id) !== order.cashfree_order_id) ||
    provider.customer_details?.customer_id !== order.user_id ||
    provider.order_currency !== "INR" ||
    moneyMinor(provider.order_amount) !== moneyMinor(order.amount)
  )
    throw new Error("Order verification mismatch");
}
export function verifiedPayment(
  order: InternalOrder,
  provider: ProviderOrder,
  payments: ProviderPayment[],
) {
  verifyProviderOrder(order, provider);
  if (!Array.isArray(payments)) throw new Error("Invalid payments");
  for (const payment of payments) {
    if (
      payment.order_id !== order.merchant_order_id ||
      !payment.cf_payment_id ||
      payment.payment_currency !== "INR" ||
      moneyMinor(payment.payment_amount) !== moneyMinor(order.amount)
    )
      throw new Error("Payment verification mismatch");
  }
  const success = payments.find((p) => p.payment_status === "SUCCESS");
  if (success && provider.order_status !== "PAID")
    throw new Error("Payment not settled");
  if (provider.order_status === "PAID" && !success)
    throw new Error("Successful transaction not yet available");
  return (
    success ??
    [...payments].sort(
      (a, b) => Date.parse(b.payment_time) - Date.parse(a.payment_time),
    )[0] ??
    null
  );
}
export type CartPrices = {
  original_price: number | string;
  discounted_price: number | string;
};
export function cartOriginalPrice(order: InternalOrder, prices?: CartPrices) {
  const finalMinor = moneyMinor(order.amount);
  if (!prices || moneyMinor(prices.discounted_price) !== finalMinor)
    throw new Error("Reserved price no longer matches note price");
  const originalMinor = moneyMinor(prices.original_price);
  if (originalMinor < finalMinor) throw new Error("Invalid original price");
  return originalMinor / 100;
}
export async function openProviderOrder(
  order: InternalOrder,
  phone: string,
  prices?: CartPrices,
) {
  const config = cashfreeConfig();
  const path = "/orders/" + encodeURIComponent(order.merchant_order_id);
  const orderAmount = moneyMinor(order.amount) / 100;
  const provider = order.cashfree_order_id
    ? await providerRequest<ProviderOrder>(path)
    : await providerRequest<ProviderOrder>(
        "/orders",
        {
          order_id: order.merchant_order_id,
          order_amount: orderAmount,
          order_currency: "INR",
          cart_details: {
            cart_name: "Checkpoint",
            cart_items: [
              {
                item_id: order.note_slug,
                item_name: order.note_title,
                item_original_unit_price: cartOriginalPrice(order, prices),
                item_discounted_unit_price: orderAmount,
                item_currency: "INR",
                item_quantity: 1,
              },
            ],
          },
          // Preserve the database's exact 30-minute deadline, including precision.
          order_expiry_time: order.expires_at,
          customer_details: {
            customer_id: order.user_id,
            customer_email: order.customer_email,
            customer_phone: phone,
            ...(order.customer_name
              ? { customer_name: order.customer_name }
              : {}),
          },
          order_meta: {
            return_url: `${config.siteUrl}/payment/status?order_id=${order.merchant_order_id}`,
            notify_url: `${config.siteUrl}/api/payments/cashfree/webhook`,
          },
        },
        order.id,
      );
  verifyProviderOrder(order, provider);
  return provider;
}
