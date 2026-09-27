import Link from "next/link";
import { BrandLogo } from "@/components/brand/brand-logo";
import { legalOwnershipStatement, policyLinks } from "@/lib/site-config";
import { brand } from "@/lib/brand";
import { AccountWorkspaceLink } from "@/components/auth/account-navigation-provider";
export function Footer() {
  return (
    <footer className="mt-auto border-t border-slate-200 bg-white">
      <div className="site-container grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1.3fr]">
        <div>
          <Link href="/" className="inline-block">
            <BrandLogo className="w-52" />
          </Link>
          <p className="mt-3 max-w-xs text-sm leading-6 text-slate-500">
            {brand.tagline}
            <br />
            Handwritten notes. A clearer next step.
          </p>
          <p className="mt-3 max-w-xs text-sm leading-6 text-slate-600">
            {legalOwnershipStatement}
          </p>
          <a
            href={`mailto:${brand.contactEmail}`}
            className="mt-4 inline-block break-all text-sm text-indigo-700 underline underline-offset-4"
          >
            {brand.contactEmail}
          </a>
          <AccountWorkspaceLink
            publicCta
            className="mt-5 block text-sm font-medium text-indigo-700"
          />
          <p className="mt-5 text-xs text-slate-500">
            Check each note for purchase availability.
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
          <h2 className="footer-title">Checkpoint</h2>
          <Link className="footer-link" href="/about">
            About
          </Link>
          <Link className="footer-link" href="/contact">
            Contact Us
          </Link>
          <Link className="footer-link" href="/#feedback">
            Share feedback
          </Link>
        </div>
        <div>
          <h2 className="footer-title">The details</h2>
          {policyLinks.map(([href, label]) => (
            <Link key={href} className="footer-link" href={href}>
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
