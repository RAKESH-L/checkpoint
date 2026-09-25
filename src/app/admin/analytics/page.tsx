import { requireAdmin } from "@/lib/auth";
import { PaymentMetrics } from "@/components/admin/payment-metrics";
export default async function Analytics() {
  await requireAdmin();
  return (
    <>
      <h1 className="text-3xl font-semibold">Payment analytics</h1>
      <PaymentMetrics />
    </>
  );
}
