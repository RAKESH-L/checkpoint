"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { BrandLogo } from "@/components/brand/brand-logo";
import { Icon } from "@/components/ui/icon";
import { AccountLinks } from "@/components/auth/account-links";
const links = [
  ["/", "Home"],
  ["/notes", "Explore Notes"],
  ["/categories", "Categories"],
  ["/about", "About"],
];
export function Navbar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-xl">
      <nav
        aria-label="Main navigation"
        className="site-container flex min-h-20 items-center justify-between gap-6"
      >
        <Link
          href="/"
          onClick={() => setOpen(false)}
          className="flex items-center gap-2.5 text-xl font-bold tracking-tight"
        >
          <BrandLogo priority className="w-[168px] sm:w-[190px]" />
        </Link>
        <div className="hidden items-center gap-7 lg:flex">
          {links.map(([href, label]) => (
            <Link
              key={href}
              href={href}
              aria-current={pathname === href ? "page" : undefined}
              className={`text-sm font-medium transition hover:text-indigo-600 ${pathname === href ? "text-indigo-600" : "text-slate-600"}`}
            >
              {label}
            </Link>
          ))}
        </div>
        <div className="hidden items-center gap-5 lg:flex">
          <AccountLinks />
        </div>
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-controls="mobile-navigation"
          aria-label={open ? "Close navigation" : "Open navigation"}
          className="rounded-xl border border-slate-200 p-3 lg:hidden"
        >
          <Icon name={open ? "close" : "menu"} />
        </button>
      </nav>
      {open && (
        <nav
          id="mobile-navigation"
          aria-label="Mobile navigation"
          className="site-container grid gap-1 border-t border-slate-100 py-4 lg:hidden"
        >
          {links.map(([href, label]) => (
            <Link
              key={href}
              href={href}
              onClick={() => setOpen(false)}
              className="rounded-xl px-4 py-3 text-sm font-medium hover:bg-indigo-50"
            >
              {label}
            </Link>
          ))}
          <AccountLinks close={() => setOpen(false)} />
        </nav>
      )}
    </header>
  );
}
