import Link from "next/link";
import { brand } from "@/lib/brand";
export function Footer() {
  return (
    <footer className="mt-auto border-t border-slate-200 bg-white">
      <div className="site-container grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1.3fr]">
        <div>
          <Link href="/" className="text-xl font-bold tracking-tight">
            {brand.name}
            <span className="text-indigo-600">.</span>
          </Link>
          <p className="mt-3 max-w-xs text-sm leading-6 text-slate-500">
            {brand.tagline}
            <br />
            Handwritten notes. A clearer next step.
          </p>
          <p className="mt-5 text-xs text-slate-500">
            Online purchases are Coming Soon.
          </p>
        </div>
        <div>
          <h2 className="footer-title">Explore</h2>
          <Link className="footer-link" href="/notes">
            Interview notes
          </Link>
          <Link className="footer-link" href="/categories">
            Categories
          </Link>
          <Link className="footer-link" href="/library">
            My Library
          </Link>
        </div>
        <div>
          <h2 className="footer-title">Company</h2>
          <Link className="footer-link" href="/about">
            Our story
          </Link>
          <Link className="footer-link" href="/contact">
            Contact
          </Link>
          <Link className="footer-link" href="/#feedback">
            Share feedback
          </Link>
          <p className="mt-4 text-xs leading-6 text-slate-500">
            LinkedIn · Instagram · YouTube
            <br />
            Social profiles coming soon
          </p>
        </div>
        <div>
          <h2 className="footer-title">The details</h2>
          {[
            ["privacy", "Privacy Policy"],
            ["terms", "Terms"],
            ["refund", "Refund Policy"],
            ["disclaimer", "Disclaimer"],
          ].map(([slug, label]) => (
            <Link key={slug} className="footer-link" href={`/legal/${slug}`}>
              {label}
            </Link>
          ))}
        </div>
      </div>
      <div className="site-container border-t border-slate-100 py-6 text-xs text-slate-500">
        © {new Date().getFullYear()} {brand.name}. Made for your next
        opportunity.
      </div>
    </footer>
  );
}
