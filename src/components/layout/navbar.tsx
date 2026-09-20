"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { brand } from "@/lib/brand";
import { Icon } from "@/components/ui/icon";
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
          <span className="flex size-9 items-center justify-center rounded-xl bg-indigo-600 text-white">
            <Icon name="check" />
          </span>
          {brand.name}
          <span className="-ml-2 text-indigo-600">.</span>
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
          <Link href="/library" className="text-sm font-medium text-slate-600">
            My Library
          </Link>
          <Link href="/login" className="btn-primary">
            Login <Icon name="arrow" className="size-4" />
          </Link>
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
          {[...links, ["/library", "My Library"], ["/login", "Login"]].map(
            ([href, label]) => (
              <Link
                key={href}
                href={href}
                onClick={() => setOpen(false)}
                className="rounded-xl px-4 py-3 text-sm font-medium hover:bg-indigo-50"
              >
                {label}
              </Link>
            ),
          )}
        </nav>
      )}
    </header>
  );
}
