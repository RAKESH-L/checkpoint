import Link from "next/link";
import { adminPaymentReport } from "@/lib/payments/queries";
import { formatPrice } from "@/lib/format";
export async function PaymentMetrics({
  compact = false,
}: {
  compact?: boolean;
}) {
  const { mode, report } = await adminPaymentReport();
  if (!report)
    return (
      <div className="panel">
        <h2 className="font-semibold">Sales &amp; revenue</h2>
        <p className="mt-3 text-sm text-slate-500">
          Payment reporting is unavailable until payment configuration and
          migration 006 are ready.
        </p>
      </div>
    );
  const metrics = [
    ["Revenue", formatPrice(report.revenue)],
    ["Paid Orders", report.paid],
    ["Pending Orders", report.pending],
    ["Failed Orders", report.failed],
    ["Paying Customers", report.customers],
    ["Products Sold", report.products],
    ["Average Order Value", formatPrice(report.average)],
  ];
  if (compact)
    return (
      <div className="panel">
        <p className="text-sm text-slate-500">
          Sales &amp; revenue {mode === "sandbox" ? "· TEST DATA" : ""}
        </p>
        <p className="mt-3 text-3xl font-semibold">
          {formatPrice(report.revenue)}
        </p>
        <Link
          href="/admin/analytics"
          className="mt-3 inline-block text-sm text-indigo-600"
        >
          {report.paid} paid orders · View analytics
        </Link>
      </div>
    );
  return (
    <>
      <p className="my-5 text-sm text-amber-800">
        {mode === "sandbox"
          ? "TEST DATA · Sandbox only"
          : "Production payments"}{" "}
        · Revenue includes paid orders only.
      </p>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {metrics.map(([label, value]) => (
          <div className="panel" key={label}>
            <p className="text-sm text-slate-500">{label}</p>
            <p className="mt-3 text-3xl font-semibold">{value}</p>
          </div>
        ))}
      </div>
      <section className="panel mt-8">
        <h2 className="text-xl font-semibold">Top selling notes</h2>
        {report.notes.length ? (
          report.notes.map((note) => (
            <div
              key={note.note_slug}
              className="mt-4 flex flex-wrap justify-between gap-3 border-b border-slate-100 pb-3"
            >
              <p>{note.title}</p>
              <p>
                {note.quantity} orders · {formatPrice(note.revenue)}
              </p>
            </div>
          ))
        ) : (
          <p className="mt-4 text-slate-500">No paid orders yet.</p>
        )}
      </section>
      <section className="panel mt-8">
        <h2 className="text-xl font-semibold">
          Revenue over time · Last 90 days
        </h2>
        <p className="mt-2 text-sm text-slate-500">
          Dates use Indian Standard Time.
        </p>
        {report.daily.length ? (
          report.daily.map((day) => (
            <div key={day.day} className="mt-4 flex justify-between gap-4">
              <span>{day.day}</span>
              <span>{formatPrice(day.revenue)}</span>
            </div>
          ))
        ) : (
          <p className="mt-4 text-slate-500">No revenue recorded yet.</p>
        )}
      </section>
    </>
  );
}
