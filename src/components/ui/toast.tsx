"use client";
import { useEffect, useState } from "react";
import { Icon } from "./icon";
export function Toast({ message }: { message: string }) {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setVisible(false), 8000);
    return () => clearTimeout(timer);
  }, []);
  if (!visible) return null;
  return (
    <div
      role="status"
      className="fixed bottom-5 right-5 z-40 flex max-w-[calc(100vw-2.5rem)] items-start gap-3 rounded-2xl border border-emerald-200 bg-white p-4 text-sm text-emerald-900 shadow-xl"
    >
      <Icon name="check" className="mt-0.5 shrink-0" />
      <p className="max-w-sm leading-6">{message}</p>
      <button
        type="button"
        aria-label="Dismiss notification"
        className="rounded-lg p-1"
        onClick={() => setVisible(false)}
      >
        <Icon name="close" className="size-4" />
      </button>
    </div>
  );
}
