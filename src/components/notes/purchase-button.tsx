"use client";
import Link from "next/link";
import { useState } from "react";
import { Modal } from "@/components/ui/modal";
import { CheckoutButton } from "@/components/payments/checkout-button";
import type { CheckoutContext } from "@/lib/payments/validation";
export function PurchaseButton({
  className = "",
  context,
  href,
  autoOpen = false,
}: {
  className?: string;
  context?: CheckoutContext;
  href?: string;
  autoOpen?: boolean;
}) {
  const [open, setOpen] = useState(false);
  if (context?.enabled || context?.purchased)
    return (
      <CheckoutButton
        context={context}
        className={className}
        autoOpen={autoOpen}
      />
    );
  if (href)
    return (
      <Link href={href} className={`btn-primary ${className}`}>
        Buy Now
      </Link>
    );
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`btn-secondary ${className}`}
      >
        Purchase · Coming Soon
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Online purchases are coming soon"
      >
        <p className="text-sm leading-7 text-slate-600">
          Purchases are not available right now. Please check back soon.
        </p>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="btn-primary mt-6 w-full"
        >
          Got it
        </button>
      </Modal>
    </>
  );
}
