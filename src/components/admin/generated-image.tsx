/* eslint-disable @next/next/no-img-element -- Local blob previews do not use the image optimizer. */
"use client";
import { useEffect, useRef } from "react";
export function GeneratedImage({ file, label }: { file: File; label: string }) {
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    if (ref.current) ref.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);
  // Local blob URLs are managed by the effect, not the remote image optimizer.
  return (
    <img
      ref={ref}
      alt={label}
      className="absolute inset-0 size-full object-contain"
    />
  );
}
