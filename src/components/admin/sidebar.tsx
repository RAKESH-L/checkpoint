import Link from "next/link";
import { signOut } from "@/app/login/actions";
export function AdminSidebar() {
  return (
    <aside className="rounded-2xl border border-slate-200 bg-white p-5">
      <p className="eyebrow mb-5">Creator workspace</p>
      <nav
        aria-label="Admin navigation"
        className="grid gap-1 sm:grid-cols-2 lg:grid-cols-1"
      >
        {[
          ["/admin", "Dashboard"],
          ["/admin/notes", "Notes"],
          ["/admin/notes/new", "Add Note"],
          ["/admin/categories", "Categories"],
          ["/admin/feedback", "Feedback"],
          ["/admin/settings", "Settings"],
        ].map(([href, label]) => (
          <Link
            key={href}
            href={href}
            className="rounded-xl px-3 py-3 text-sm font-medium hover:bg-indigo-50 hover:text-indigo-600"
          >
            {label}
          </Link>
        ))}
        {["Orders", "Customers", "Analytics"].map((label) => (
          <span key={label} className="px-3 py-3 text-sm text-slate-400">
            {label}
            <span className="ml-2 text-[10px]">Coming Soon</span>
          </span>
        ))}
      </nav>
      <form action={signOut} className="mt-5 border-t border-slate-100 pt-5">
        <button className="btn-secondary w-full">Sign out</button>
      </form>
    </aside>
  );
}
