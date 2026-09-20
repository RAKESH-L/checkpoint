import Link from "next/link";
import { brand } from "@/lib/brand";
import { Icon } from "@/components/ui/icon";
export function Hero() {
  return (
    <section className="overflow-hidden border-b border-slate-200 bg-[radial-gradient(ellipse_at_90%_20%,#e0e7ff,transparent_55%)]">
      <div className="site-container grid items-center gap-14 py-16 lg:grid-cols-[1.1fr_1fr] lg:py-24">
        <div className="hero-enter">
          <span className="mb-7 inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700">
            <span className="size-1.5 rounded-full bg-indigo-500" />A clearer
            path to your next opportunity
          </span>
          <h1 className="text-4xl font-semibold leading-[1.1] tracking-[-0.04em] sm:text-6xl lg:text-[4.1rem]">
            Big ambitions.
            <br />
            Better preparation.
            <br />
            <span className="text-indigo-600">One note at a time.</span>
          </h1>
          <p className="mt-7 max-w-lg text-base leading-8 text-slate-600 sm:text-lg">
            Handwritten interview notes that make the complex feel clear. Built
            for your first interview, your next role, and everything in between.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/notes" className="btn-primary">
              Explore Notes <Icon name="arrow" />
            </Link>
            <Link href="/categories" className="btn-secondary">
              Browse Categories
            </Link>
          </div>
          <div className="mt-8 flex flex-wrap gap-x-5 gap-y-3 text-xs font-medium text-slate-500">
            {[
              "Interview-focused",
              "Quick revision",
              "For every career stage",
            ].map((text) => (
              <span key={text} className="flex items-center gap-1.5">
                <Icon name="check" className="size-3.5 text-indigo-600" />
                {text}
              </span>
            ))}
          </div>
        </div>
        <div
          className="relative mx-auto w-full max-w-md px-4 pb-8 pt-4"
          aria-label="Illustration of handwritten study notes"
        >
          <div className="absolute inset-5 rounded-full bg-indigo-200/40 blur-3xl" />
          <div className="hero-float relative rounded-2xl border border-slate-200 bg-white p-7 shadow-2xl shadow-indigo-950/10 sm:p-9">
            <div className="flex items-center justify-between border-b border-slate-100 pb-5">
              <span className="font-mono text-[10px] uppercase tracking-widest">
                {brand.name} / study journal
              </span>
              <span className="size-3 rounded-full bg-amber-300" />
            </div>
            <div className="mt-6 font-serif">
              <p className="text-sm italic text-indigo-600">
                A concept worth remembering
              </p>
              <p className="mt-3 text-3xl leading-tight">
                Understand it.
                <br />
                <span className="bg-amber-100">Explain it simply.</span>
              </p>
            </div>
            <div className="mt-7 space-y-4" aria-hidden="true">
              <div className="h-1 rounded bg-slate-100" />
              <div className="h-1 w-4/5 rounded bg-slate-100" />
              <div className="h-1 w-11/12 rounded bg-slate-100" />
            </div>
            <div className="my-7 flex items-center justify-between gap-2 text-xs text-indigo-700">
              <span className="rounded-lg border border-indigo-200 bg-indigo-50 p-3">
                Learn
              </span>
              <Icon name="arrow" className="size-4" />
              <span className="rounded-lg border border-indigo-200 bg-indigo-50 p-3">
                Connect
              </span>
              <Icon name="arrow" className="size-4" />
              <span className="rounded-lg border border-indigo-200 bg-indigo-50 p-3">
                Recall
              </span>
            </div>
            <p className="border-t border-slate-100 pt-4 font-serif text-sm italic text-slate-500">
              Less noise. More “now I get it.”
            </p>
          </div>
          <div className="absolute -left-1 bottom-0 flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-lg">
            <span className="flex size-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <Icon name="book" />
            </span>
            <div>
              <p className="text-sm font-semibold">Made by hand.</p>
              <p className="text-xs text-slate-500">Built for understanding.</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
