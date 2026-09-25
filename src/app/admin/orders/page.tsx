import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { paymentEnvironment } from "@/lib/payments/config";
import { paymentStatuses } from "@/lib/payments/validation";
import { formatDate, formatPrice } from "@/lib/format";
export default async function Orders({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; page?: string }>;
}) {
  const { supabase } = await requireAdmin();
  const params = await searchParams;
  const mode = paymentEnvironment();
  const page = Math.floor(
    Math.min(10000, Math.max(1, Number(params.page) || 1)),
  );
  const q = (params.q || "")
    .slice(0, 120)
    .replace(/[^a-zA-Z0-9@. _-]/g, "")
    .trim();
  const status = paymentStatuses.find((s) => s === params.status);
  let query = supabase
    .from("orders")
    .select(
      "id,merchant_order_id,cashfree_order_id,note_title,customer_email,amount,status,created_at,paid_at,payments(cashfree_payment_id)",
    )
    .eq("environment", mode || "disabled")
    .order("created_at", { ascending: false })
    .range((page - 1) * 50, page * 50 - 1);
  if (status === "pending") query = query.in("status", ["created", "pending"]);
  else if (status) query = query.eq("status", status);
  if (q)
    query = query.or(
      `merchant_order_id.ilike.%${q}%,cashfree_order_id.ilike.%${q}%,customer_email.ilike.%${q}%,note_title.ilike.%${q}%`,
    );
  const { data: orders, error } = await query;
  const url = (p: number) =>
    `?${new URLSearchParams({ q, status: status || "", page: String(p) })}`;
  return (
    <>
      <h1 className="text-3xl font-semibold">Orders</h1>
      <p className="mt-3 text-sm text-slate-500">
        {mode === "sandbox" ? "TEST DATA · Sandbox" : "Production"} · Verified
        payment records
      </p>
      <form className="panel mt-8 flex flex-wrap gap-3">
        <label className="min-w-0 flex-1">
          <span className="sr-only">Search orders</span>
          <input
            className="field"
            name="q"
            defaultValue={q}
            placeholder="Order reference, email or note"
            maxLength={120}
          />
        </label>
        <label>
          <span className="sr-only">Order status</span>
          <select className="field" name="status" defaultValue={status || ""}>
            <option value="">All statuses</option>
            {paymentStatuses
              .filter((s) => s !== "created")
              .map((s) => (
                <option value={s} key={s}>
                  {s[0].toUpperCase() + s.slice(1)}
                </option>
              ))}
          </select>
        </label>
        <button className="btn-primary">Filter</button>
      </form>
      {error ? (
        <p className="panel mt-6">
          Orders are unavailable. Check payment configuration and migration 006.
        </p>
      ) : (
        <div className="mt-6 space-y-4">
          {orders?.map((order) => (
            <article key={order.id} className="panel">
              <div className="flex flex-wrap justify-between gap-3">
                <h2 className="font-semibold">{order.note_title}</h2>
                <span className="badge">{order.status}</span>
              </div>
              <p className="mt-3 break-all text-sm">
                {order.customer_email} · {formatPrice(order.amount)}
              </p>
              <dl className="mt-4 grid gap-4 text-sm md:grid-cols-2">
                <div>
                  <dt className="text-slate-500">Checkpoint order</dt>
                  <dd className="break-all">{order.merchant_order_id}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">
                    Cashfree order / Payment references
                  </dt>
                  <dd className="break-all">
                    {order.cashfree_order_id || "Awaiting provider"} /{" "}
                    {order.payments
                      .map((p) => p.cashfree_payment_id)
                      .join(", ") || "No payment yet"}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Created</dt>
                  <dd>{formatDate(order.created_at)}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Paid</dt>
                  <dd>{order.paid_at ? formatDate(order.paid_at) : "—"}</dd>
                </div>
              </dl>
            </article>
          ))}
          {!orders?.length && <p className="panel">No matching orders.</p>}
        </div>
      )}
      <div className="mt-6 flex gap-3">
        {page > 1 && (
          <Link href={url(page - 1)} className="btn-secondary">
            Previous
          </Link>
        )}
        {orders?.length === 50 && (
          <Link href={url(page + 1)} className="btn-secondary">
            Next
          </Link>
        )}
      </div>
    </>
  );
}
