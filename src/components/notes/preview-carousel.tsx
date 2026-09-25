"use client";
import { useState } from "react";
import Image from "next/image";
import { Icon } from "@/components/ui/icon";
import type { Note, Preview } from "@/types/marketplace";
import { publicImage } from "@/lib/storage";
import { NoteCover } from "./note-cover";
import { NotePrice } from "./note-price";
import { PurchaseButton } from "./purchase-button";
import type { CheckoutContext } from "@/lib/payments/validation";
export type PreviewSlide = { src: string; label: string; locked: boolean };
export function noteSlides(
  note: Note,
  previews: Preview[] = note.previews ?? [],
): PreviewSlide[] {
  const slides: PreviewSlide[] = [];
  const cover = publicImage(note.cover_path);
  const sorted = [...previews].sort((a, b) => a.position - b.position);
  if (
    cover &&
    (note.cover_source !== "generated" ||
      !sorted.some((p) => p.page_number === 1))
  )
    slides.push({
      src: cover,
      label: note.cover_source === "generated" ? "Page 1" : "Cover",
      locked:
        note.cover_source === "generated" &&
        (note.public_preview_page_count ?? 0) === 0,
    });
  for (const p of sorted) {
    const src = publicImage(p.storage_path, "preview");
    if (src)
      slides.push({
        src,
        label: `Page ${p.page_number}`,
        locked: p.preview_type === "locked",
      });
  }
  return slides;
}
export function PreviewCarousel({
  note,
  previews,
  large = false,
  slides: provided,
  checkout,
  purchaseHref,
}: {
  note: Note;
  previews?: Preview[];
  large?: boolean;
  slides?: PreviewSlide[];
  checkout?: CheckoutContext;
  purchaseHref?: string;
}) {
  const slides = provided ?? noteSlides(note, previews);
  const [active, setActive] = useState(0);
  const index = Math.min(active, Math.max(0, slides.length - 1));
  const slide = slides[index];
  if (!slide) return <NoteCover path={null} title={note.title} large={large} />;
  function move(delta: number) {
    setActive((i) => Math.max(0, Math.min(slides.length - 1, i + delta)));
  }
  return (
    <div
      role="region"
      aria-label={`Preview of ${note.title}`}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          e.preventDefault();
          move(e.key === "ArrowRight" ? 1 : -1);
        }
      }}
      className="relative overflow-hidden bg-indigo-50 focus-visible:outline-2 focus-visible:outline-indigo-600"
    >
      <div
        className={`relative ${large ? "aspect-[3/4] max-h-[760px]" : "h-80"}`}
      >
        <Image
          src={slide.src}
          alt={`${slide.locked ? "Locked preview page: " : ""}${slide.label} of ${note.title}`}
          fill
          sizes={
            large
              ? "(max-width: 768px) 100vw, 50vw"
              : "(max-width: 768px) 100vw, 33vw"
          }
          className="object-contain p-3"
          unoptimized={slide.src.startsWith("blob:")}
        />
        {slide.locked && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-950/15 px-12 py-3">
            <div className="w-full max-w-sm rounded-2xl border border-white/80 bg-white/95 p-3 text-center shadow-lg sm:p-4">
              <Icon name="lock" className="mx-auto mb-2 text-indigo-600" />
              <p className="font-semibold text-indigo-900">
                Locked preview page
              </p>
              <p className="mt-2 text-xs leading-5 text-slate-600">
                Purchase these notes to unlock the complete PDF.
              </p>
              <div className="mt-2 flex justify-center">
                <NotePrice {...note} />
              </div>
              <PurchaseButton
                context={checkout}
                href={purchaseHref}
                className="mt-3 w-full px-2 text-xs"
              />
            </div>
          </div>
        )}
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-indigo-100 bg-white px-2 py-1">
        <button
          type="button"
          aria-label="Previous preview"
          disabled={index === 0}
          onClick={() => move(-1)}
          className="min-h-11 min-w-11 rounded-lg bg-white/95 text-indigo-700 disabled:opacity-30 sm:absolute sm:top-1/2 sm:-translate-y-1/2 sm:left-2"
        >
          &larr;
        </button>
        <p
          aria-live="polite"
          aria-atomic="true"
          className="text-center text-xs text-slate-600 sm:mx-auto sm:py-3"
        >
          {slide.label}
          {slide.locked ? " - Locked" : ""}{" "}
          <span className="ml-2 font-mono">
            {index + 1} / {slides.length}
          </span>
        </p>
        <button
          type="button"
          aria-label="Next preview"
          disabled={index === slides.length - 1}
          onClick={() => move(1)}
          className="min-h-11 min-w-11 rounded-lg bg-white/95 text-indigo-700 disabled:opacity-30 sm:absolute sm:top-1/2 sm:-translate-y-1/2 sm:right-2"
        >
          &rarr;
        </button>
      </div>
    </div>
  );
}
