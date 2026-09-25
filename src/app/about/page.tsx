import Image from "next/image";
import Link from "next/link";
import { brand } from "@/lib/brand";
export const metadata = {
  title: "About",
  description:
    "Affordable visual, handwritten interview preparation for students, freshers, and software professionals.",
  alternates: { canonical: "/about" },
};
const benefits = [
  [
    "01",
    "See the idea",
    "Handwritten explanations and diagrams offer visual cues you can revisit. Build connections between concepts, then test what you remember.",
  ],
  [
    "02",
    "Prepare with purpose",
    "Interview-focused explanations, practical examples, and structured topics help turn a broad subject into manageable revision.",
  ],
  [
    "03",
    "Make it your own",
    "Use affordable digital resources alongside coding practice and your own notes. Understanding grows when you explain ideas in your own words.",
  ],
];
export default function About() {
  return (
    <div className="site-container section-space">
      <div className="grid items-center gap-12 lg:grid-cols-2">
        <div>
          <p className="eyebrow">About Checkpoint</p>
          <h1 className="mt-4 text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
            Good preparation starts with understanding.
          </h1>
          <p className="mt-6 text-lg leading-8 text-slate-600">
            Checkpoint helps freshers, students, software professionals, and
            experienced developers prepare for technical interviews with
            affordable, visual, handwritten learning material.
          </p>
          <p className="mt-5 leading-8 text-slate-600">
            Independently operated by an individual owner in India, this
            collection is built around a simple idea: a clear explanation, a
            practical example, and a useful diagram make revision easier to
            return to.
          </p>
          <Link href="/notes" className="btn-primary mt-8">
            Explore interview notes
          </Link>
        </div>
        <figure className="overflow-hidden rounded-3xl border border-slate-200 bg-white">
          <Image
            src="/brand/checkpoint-brand-poster.png"
            width={1254}
            height={1254}
            alt="Checkpoint. Interview notes for a brighter tomorrow. Learn, prepare, practice, succeed."
            unoptimized
            className="h-auto w-full object-contain"
          />
          <figcaption className="border-t border-slate-100 px-6 py-4 text-sm text-slate-500">
            A clearer next step in your preparation.
          </figcaption>
        </figure>
      </div>
      <section className="mt-20">
        <p className="eyebrow">Built for the way you revise</p>
        <h2 className="mt-3 text-3xl font-semibold tracking-tight">
          From a quick read to a clearer explanation.
        </h2>
        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {benefits.map(([n, title, description]) => (
            <div key={n} className="panel">
              <span className="text-sm font-semibold text-indigo-600">{n}</span>
              <h3 className="mt-4 text-xl font-semibold">{title}</h3>
              <p className="mt-4 leading-7 text-slate-600">{description}</p>
            </div>
          ))}
        </div>
      </section>
      <section className="mt-12 rounded-3xl border border-slate-200 bg-white p-7 sm:p-10">
        <h2 className="text-2xl font-semibold">
          Useful preparation. Honest expectations.
        </h2>
        <p className="mt-4 max-w-3xl leading-8 text-slate-600">
          These are digital educational PDFs, not a promise of employment or
          exact interview questions. Read the descriptions and sample pages to
          find what fits your learning style. Keep practicing, verify current
          technical details, and bring your own experience to the interview.
        </p>
        <p className="mt-4 leading-7 text-slate-600">
          Create an account to prepare for your next interview. Questions or
          corrections?{" "}
          <a
            className="break-all text-indigo-700 underline underline-offset-4"
            href={`mailto:${brand.contactEmail}`}
          >
            {brand.contactEmail}
          </a>
        </p>
      </section>
    </div>
  );
}
