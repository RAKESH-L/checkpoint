import Link from "next/link";
import { BrandLogo } from "@/components/brand/brand-logo";
import { policies } from "@/lib/legal-content";
import {
  siteConfig,
  policyLinks,
  legalOwnershipStatement,
} from "@/lib/site-config";
export function policyMetadata(slug: string) {
  const policy = policies[slug];
  return {
    title: policy.title,
    description: policy.description,
    alternates: { canonical: `/${slug}` },
  };
}
export function PolicyPage({ slug }: { slug: string }) {
  const policy = policies[slug];
  return (
    <div className="site-container section-space">
      <div className="grid items-start gap-12 lg:grid-cols-[230px_minmax(0,1fr)]">
        <aside className="lg:sticky lg:top-28">
          <BrandLogo className="mb-7 w-44" />
          <p className="eyebrow mb-4">Policies & support</p>
          <nav
            aria-label="Policy navigation"
            className="flex flex-wrap gap-2 lg:grid"
          >
            {policyLinks.map(([href, label]) => (
              <Link
                key={href}
                href={href}
                aria-current={href === `/${slug}` ? "page" : undefined}
                className={`rounded-xl px-3 py-2.5 text-sm ${href === `/${slug}` ? "bg-indigo-50 font-semibold text-indigo-800" : "text-slate-600 hover:bg-slate-100"}`}
              >
                {label}
              </Link>
            ))}
          </nav>
        </aside>
        <article className="max-w-3xl">
          <p className="text-sm text-slate-500">
            Last updated:{" "}
            {slug === "terms" || slug === "privacy"
              ? "24 September 2026"
              : siteConfig.legalLastUpdated}
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-5xl">
            {policy.title}
          </h1>
          <p className="mt-5 text-lg leading-8 text-slate-600">
            {policy.description}
          </p>
          <div className="mt-7 rounded-2xl border border-indigo-100 bg-indigo-50/60 p-5 text-sm leading-7 text-indigo-950">
            {slug === "terms" || slug === "privacy"
              ? legalOwnershipStatement
              : "Checkpoint is operated by an individual owner in India."}{" "}
            Payments remain <strong>Coming Soon</strong>; paid-order information
            describes the planned service.
          </div>
          <div className="mt-10 divide-y divide-slate-200">
            {policy.sections.map((section, i) => (
              <section key={section.title} className="py-7 first:pt-0">
                <h2 className="text-xl font-semibold tracking-tight">
                  {i + 1}. {section.title}
                </h2>
                {section.paragraphs.map((p) => (
                  <p
                    key={p}
                    className="mt-4 text-base leading-8 text-slate-600"
                  >
                    {p}
                  </p>
                ))}
                {section.bullets && (
                  <ul className="mt-4 list-disc space-y-3 pl-5 leading-8 text-slate-600">
                    {section.bullets.map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
            <section className="pt-7">
              <h2 className="text-xl font-semibold">Contact Checkpoint</h2>
              <p className="mt-3 leading-8 text-slate-600">
                For support, policy questions, or a complaint, email{" "}
                <a
                  className="break-all text-indigo-700 underline underline-offset-4"
                  href={`mailto:${siteConfig.supportEmail}`}
                >
                  {siteConfig.supportEmail}
                </a>{" "}
                or use our{" "}
                <Link
                  className="text-indigo-700 underline underline-offset-4"
                  href="/contact"
                >
                  contact form
                </Link>
                .
              </p>
            </section>
          </div>
        </article>
      </div>
    </div>
  );
}
