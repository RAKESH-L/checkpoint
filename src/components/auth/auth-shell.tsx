import Link from "next/link";
import { BrandLogo } from "@/components/brand/brand-logo";
import { authLink } from "@/lib/auth-input";
export function AuthShell({
  title,
  description,
  mode,
  next = "",
  children,
}: {
  title: string;
  description: string;
  mode?: "signin" | "signup";
  next?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="section-space bg-gradient-to-br from-indigo-50/70 via-white to-violet-50/60">
      <div className="site-container">
        <div className="mx-auto max-w-md">
          <Link href="/" aria-label="Checkpoint home">
            <BrandLogo className="mb-8 w-56" />
          </Link>
          <p className="eyebrow">Your next opportunity starts here</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950">
            {title}
          </h1>
          <p className="mb-7 mt-3 text-sm leading-7 text-slate-600">
            {description}
          </p>
          <div className="panel border border-indigo-100 bg-white shadow-xl shadow-indigo-100/40">
            {mode && (
              <nav
                aria-label="Account access"
                className="mb-6 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1"
              >
                {(
                  [
                    ["signin", "/login", "Sign In"],
                    ["signup", "/signup", "Create Account"],
                  ] as const
                ).map(([key, href, label]) => (
                  <Link
                    key={key}
                    href={authLink(href, next)}
                    aria-current={mode === key ? "page" : undefined}
                    className={`rounded-lg px-3 py-3 text-center text-sm font-semibold focus-visible:outline-2 focus-visible:outline-indigo-600 ${mode === key ? "bg-white text-indigo-700 shadow-sm" : "text-slate-600 hover:text-indigo-700"}`}
                  >
                    {label}
                  </Link>
                ))}
              </nav>
            )}
            {children}
          </div>
          <p className="mt-6 text-center text-xs leading-6 text-slate-500">
            Your notes and purchases stay with your account.{" "}
            <Link className="underline" href="/privacy">
              Privacy Policy
            </Link>{" "}
            |{" "}
            <Link className="underline" href="/terms">
              Terms
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
}
