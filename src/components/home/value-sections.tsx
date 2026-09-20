import Link from "next/link";
import { SectionHeader } from "@/components/ui/section-header";
import { Icon } from "@/components/ui/icon";
import { HandwrittenBenefits } from "./handwritten-benefits";
export function ValueSections() {
  return (
    <>
      <HandwrittenBenefits />
      <section className="site-container section-space reveal">
        <SectionHeader
          eyebrow="For the chapter you’re in"
          title="Your experience. Your next step."
        />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["01", "Freshers", "Build strong interview fundamentals."],
            [
              "02",
              "Students",
              "Give your placement preparation a little structure.",
            ],
            [
              "03",
              "Experienced professionals",
              "Reconnect with concepts before your next opportunity.",
            ],
            [
              "04",
              "Developers switching companies",
              "Turn what you know into answers you can explain.",
            ],
          ].map(([n, title, text]) => (
            <div
              key={n}
              className="rounded-2xl border border-slate-200 bg-white p-6"
            >
              <span className="font-mono text-xs text-indigo-500">{n} /</span>
              <h3 className="mt-6 font-semibold">{title}</h3>
              <p className="mt-3 text-sm leading-6 text-slate-500">{text}</p>
            </div>
          ))}
        </div>
      </section>
      <section className="border-y border-slate-200 bg-indigo-50/50">
        <div className="site-container section-space reveal">
          <SectionHeader
            eyebrow="A simple path forward"
            title="From finding to understanding."
          />
          <ol className="grid gap-8 md:grid-cols-3">
            {[
              [
                "Choose your notes",
                "Browse topics, read the details, and explore sample pages.",
              ],
              [
                "Purchase securely · Coming Soon",
                "Online purchases are coming soon. No payments are accepted yet.",
              ],
              [
                "Download and prepare · Coming Soon",
                "Private PDF access will be available after verified purchases launch.",
              ],
            ].map(([title, text], i) => (
              <li key={title}>
                <span className="flex size-10 items-center justify-center rounded-full bg-white text-sm font-semibold text-indigo-600">
                  {i + 1}
                </span>
                <h3 className="mt-5 font-semibold">{title}</h3>
                <p className="mt-3 text-sm leading-7 text-slate-600">{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </>
  );
}
export function HomeCTA() {
  return (
    <section className="site-container py-20">
      <div className="overflow-hidden rounded-3xl bg-slate-950 px-7 py-14 text-center sm:px-16">
        <p className="text-xs font-semibold uppercase tracking-widest text-indigo-300">
          One small step today
        </p>
        <h2 className="mx-auto mt-4 max-w-2xl text-3xl font-semibold tracking-tight text-white sm:text-4xl">
          Your next interview starts with better preparation.
        </h2>
        <Link href="/notes" className="btn-primary mt-7">
          Explore Interview Notes <Icon name="arrow" />
        </Link>
      </div>
    </section>
  );
}
