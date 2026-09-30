import Link from "next/link";
import { requireCreator } from "@/lib/creators";
export const metadata = {
  title: "Creator workspace",
  robots: { index: false, follow: false },
};
export default async function CreatorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireCreator();
  return (
    <div className="site-container grid items-start gap-8 py-10 lg:grid-cols-[230px_1fr]">
      <aside className="panel">
        <p className="eyebrow mb-5">Creator workspace</p>
        <nav
          aria-label="Creator navigation"
          className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1"
        >
          {[
            ["/creator", "Dashboard"],
            ["/creator/notes", "My Notes"],
            ["/creator/notes/new", "Upload Note"],
            ["/creator/profile", "Profile"],
            ["/creator/payouts", "Earnings & Payouts"],
            ["/library", "My Library"],
          ].map(([href, label]) => (
            <Link
              key={href}
              href={href}
              className="rounded-xl px-3 py-3 text-sm font-medium hover:bg-indigo-50"
            >
              {label}
            </Link>
          ))}
        </nav>
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
