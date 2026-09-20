"use client";
import { useState } from "react";
import { Modal } from "@/components/ui/modal";
export function PurchaseButton({ className = "" }: { className?: string }) {
  const [open, setOpen] = useState(false);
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
          We’re preparing secure payments and instant PDF access. Please check
          back soon.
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
