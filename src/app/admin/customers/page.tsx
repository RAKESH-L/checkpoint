import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { paymentEnvironment } from "@/lib/payments/config";
import { formatDate, formatPrice } from "@/lib/format";
type Customer = {
  user_id: string;
  email: string;
  name: string | null;
  first_purchase: string;
  last_purchase: string;
  purchases: number;
  spend: number;
};
export default async function Customers({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const { supabase } = await requireAdmin();
  const mode = paymentEnvironment();
  const page = Math.floor(
    Math.min(10000, Math.max(1, Number((await searchParams).page) || 1)),
  );
  const { data, error } = mode
    ? await supabase.rpc("payment_customers", {
        p_environment: mode,
        p_offset: (page - 1) * 50,
      })
    : { data: null, error: true };
  const customers = (data ?? []) as Customer[];
  return (
    <>
      <h1 className="text-3xl font-semibold">Customers</h1>
      <p className="mt-3 text-sm text-slate-500">
        {mode === "sandbox" ? "TEST DATA · Sandbox" : "Production"} · Customers
        with paid orders
      </p>
      {error ? (
        <p className="panel mt-8">
          Customer reporting is unavailable. Check payment configuration and
          migration 006.
        </p>
      ) : (
        <div className="mt-8 space-y-4">
          {customers.map((customer) => (
            <article className="panel" key={customer.user_id}>
              <h2 className="break-all font-semibold">{customer.email}</h2>
              {customer.name && <p className="mt-2">{customer.name}</p>}
              <dl className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <dt className="text-sm text-slate-500">
                    Paid purchases / Total spend
                  </dt>
                  <dd>
                    {customer.purchases} / {formatPrice(customer.spend)}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-slate-500">
                    First / Last purchase
                  </dt>
                  <dd>
                    {formatDate(customer.first_purchase)} /{" "}
                    {formatDate(customer.last_purchase)}
                  </dd>
                </div>
              </dl>
              <Link
                href={`/admin/orders?q=${encodeURIComponent(customer.email)}`}
                className="mt-4 inline-block text-indigo-600"
              >
                View orders
              </Link>
            </article>
          ))}
          {!customers.length && (
            <p className="panel">No paying customers yet.</p>
          )}
        </div>
      )}
      <div className="mt-6 flex gap-4">
        {page > 1 && (
          <Link href={`?page=${page - 1}`} className="btn-secondary">
            Previous
          </Link>
        )}
        {customers.length === 50 && (
          <Link href={`?page=${page + 1}`} className="btn-secondary">
            Next
          </Link>
        )}
      </div>
    </>
  );
}
