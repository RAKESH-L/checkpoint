"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
export function PaymentStatus({ orderId }: { orderId: string }) {
  const [status, setStatus] = useState("checking");
  const [note, setNote] = useState("");
  const [mode, setMode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);
  const refresh = useCallback(
    (signal?: AbortSignal) => {
      return fetch(
        `/api/payments/cashfree/status?order_id=${encodeURIComponent(orderId)}`,
        { cache: "no-store", signal },
      )
        .then(async (response) => {
          const data = await response.json();
          if (signal?.aborted) return;
          setError("");
          if (!response.ok)
            throw new Error(data.error || "Unable to check payment.");
          setStatus(data.status);
          setNote(data.note_slug);
          setMode(data.mode);
        })
        .catch((error) => {
          if (!signal?.aborted)
            setError(
              error instanceof Error
                ? error.message
                : "Unable to check payment.",
            );
        })
        .finally(() => {
          if (!signal?.aborted) setBusy(false);
        });
    },
    [orderId],
  );
  useEffect(() => {
    const controller = new AbortController();
    void refresh(controller.signal);
    return () => controller.abort();
  }, [refresh]);
  const labels: Record<string, string> = {
    checking: "Checking your payment",
    created: "Payment pending",
    pending: "Payment pending",
    paid: "Payment successful",
    failed: "Payment failed",
    cancelled: "Payment cancelled",
    refunded: "Payment refunded",
  };
  return (
    <div className="panel mx-auto max-w-xl text-center">
      {mode === "sandbox" && (
        <p className="badge mb-5">TEST PAYMENT · Sandbox</p>
      )}
      <h1 className="text-3xl font-semibold">
        {labels[status] || "Checking your payment"}
      </h1>
      <p className="mt-5 text-sm leading-7 text-slate-600">
        {status === "paid"
          ? "Your verified purchase is now in My Library."
          : status === "failed" || status === "cancelled"
            ? "No access was granted for this attempt. You can return to the note and try again."
            : "Access is granted only after Cashfree confirms payment. If you paid, refresh the status shortly; do not pay again while confirmation is pending."}
      </p>
      <p className="mt-4 break-all text-xs text-slate-500">Order: {orderId}</p>
      {error && (
        <p role="alert" className="mt-4 text-red-700">
          {error}
        </p>
      )}
      <div className="mt-7 flex flex-wrap justify-center gap-3">
        {status === "paid" ? (
          <Link className="btn-primary" href="/library">
            Open My Library
          </Link>
        ) : (
          <button
            className="btn-primary"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              void refresh();
            }}
          >
            {busy ? "Checking…" : "Refresh payment status"}
          </button>
        )}
        {note && (
          <Link href={`/notes/${note}`} className="btn-secondary">
            Back to note
          </Link>
        )}
      </div>
    </div>
  );
}
