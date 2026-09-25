import { redirect, notFound } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { validOrderId } from "@/lib/payments/validation";
import { PaymentStatus } from "@/components/payments/payment-status";
export const metadata = {
  title: "Payment status",
  robots: { index: false, follow: false },
};
export default async function StatusPage({
  searchParams,
}: {
  searchParams: Promise<{ order_id?: string }>;
}) {
  const { order_id } = await searchParams;
  if (!validOrderId(order_id)) notFound();
  if (!(await getViewer()))
    redirect(
      `/login?next=${encodeURIComponent(`/payment/status?order_id=${order_id}`)}`,
    );
  return (
    <div className="site-container section-space">
      <PaymentStatus orderId={order_id} />
    </div>
  );
}
