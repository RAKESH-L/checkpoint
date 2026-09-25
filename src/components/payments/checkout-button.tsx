"use client";
import { useRef, useState } from "react";
import Script from "next/script";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Modal } from "@/components/ui/modal";
import type { CheckoutContext } from "@/lib/payments/validation";
declare global {
  interface Window {
    Cashfree?: (options: { mode: "sandbox" | "production" }) => {
      checkout: (options: {
        paymentSessionId: string;
        redirectTarget: "_self";
      }) => Promise<{ error?: unknown }>;
    };
  }
}
export function CheckoutButton({
  context,
  className = "",
  autoOpen = false,
}: {
  context: CheckoutContext;
  className?: string;
  autoOpen?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(
    autoOpen && context.signedIn && !context.purchased,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sdkReady, setSdkReady] = useState(false);
  const inFlight = useRef(false);
  const originalPrice = Number(context.originalPrice);
  const discountedPrice = Number(context.discountedPrice);
  const discount = Math.round((originalPrice - discountedPrice) * 100) / 100;
  const hasDiscount = discount > 0;
  const savedPercent = hasDiscount
    ? Math.round((discount / originalPrice) * 100)
    : 0;
  const formatPrice = (value: number) => `₹${value.toFixed(2)}`;
  if (context.purchased)
    return (
      <Link href="/library" className={`btn-primary ${className}`}>
        Purchased · Open in My Library
      </Link>
    );
  const next = `/notes/${context.noteSlug}?checkout=1`;
  if (!context.signedIn)
    return (
      <Link
        href={`/login?next=${encodeURIComponent(next)}`}
        className={`btn-primary ${className}`}
      >
        Buy Now{context.mode === "sandbox" ? " · TEST PAYMENT" : ""}
      </Link>
    );
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    const phone = String(new FormData(event.currentTarget).get("phone") || "");
    try {
      const response = await fetch("/api/payments/cashfree/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note_slug: context.noteSlug, phone }),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || "Checkout is temporarily unavailable.");
      if (data.purchased) {
        router.push("/library");
        return;
      }
      if (data.check_status) {
        router.push(
          `/payment/status?order_id=${encodeURIComponent(data.order_id)}`,
        );
        return;
      }
      if (
        !window.Cashfree ||
        data.mode !== context.mode ||
        typeof data.payment_session_id !== "string"
      )
        throw new Error("Secure checkout could not load. Please try again.");
      const result = await window
        .Cashfree({ mode: data.mode })
        .checkout({
          paymentSessionId: data.payment_session_id,
          redirectTarget: "_self",
        });
      if (result?.error)
        throw new Error(
          "Checkout did not open. Please try again or contact support.",
        );
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Unable to start checkout.",
      );
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  return (
    <>
      <button
        type="button"
        className={`btn-primary ${className}`}
        onClick={() => setOpen(true)}
      >
        Buy Now{context.mode === "sandbox" ? " · TEST PAYMENT" : ""}
      </button>
      {open && (
        <Script
          src="https://sdk.cashfree.com/js/v3/cashfree.js"
          onReady={() => setSdkReady(true)}
          onError={() =>
            setError(
              "Unable to load Cashfree. Check your connection and try again.",
            )
          }
        />
      )}
      <Modal
        open={open}
        onClose={() => {
          if (!busy) setOpen(false);
        }}
        title="Secure checkout"
      >
        <section aria-label="Order summary" className="mb-5 rounded-xl bg-slate-50 p-4">
          <h3 className="mb-3 break-words font-semibold text-slate-900">
            {context.noteTitle}
          </h3>
          <dl className="space-y-2 text-sm">
            {hasDiscount && (
              <>
                <div className="flex justify-between gap-4 text-slate-600">
                  <dt>Original Price</dt>
                  <dd>{formatPrice(originalPrice)}</dd>
                </div>
                <div className="flex justify-between gap-4 text-emerald-700">
                  <dt>Discount</dt>
                  <dd>-{formatPrice(discount)}</dd>
                </div>
              </>
            )}
            <div className="flex justify-between gap-4 border-t border-slate-200 pt-2 font-semibold text-slate-900">
              <dt>Total Payable</dt>
              <dd>{formatPrice(discountedPrice)}</dd>
            </div>
          </dl>
          {hasDiscount && (
            <p className="mt-2 text-sm font-semibold text-emerald-700">
              You save {savedPercent}%
            </p>
          )}
        </section>
        {context.mode === "sandbox" && (
          <p className="mb-4 rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-800">
            TEST PAYMENT — no real money. Use Cashfree sandbox test details.
          </p>
        )}
        <p className="mb-5 text-sm leading-6 text-slate-600">
          Your mobile number is sent securely to Cashfree for checkout.
          Checkpoint does not store it. Enter payment details only on Cashfree’s
          hosted page.
        </p>
        <form onSubmit={submit} className="space-y-5">
          <label className="field-label">
            Mobile number
            <input
              className="field mt-2"
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              required
              pattern="[6-9][0-9]{9}"
              maxLength={10}
              placeholder="10-digit Indian mobile number"
              disabled={busy}
            />
          </label>
          {error && (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}
          <button className="btn-primary w-full" disabled={busy || !sdkReady}>
            {busy
              ? "Preparing secure checkout…"
              : !sdkReady
                ? "Loading secure checkout…"
                : "Continue to Cashfree"}
          </button>
        </form>
      </Modal>
    </>
  );
}
