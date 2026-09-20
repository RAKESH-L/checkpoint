import Link from "next/link";
import { Icon } from "./icon";
export function EmptyState({
  title = "Your next read is on its way.",
  description = "There are no published notes here yet. Check back soon.",
  error = false,
}: {
  title?: string;
  description?: string;
  error?: boolean;
}) {
  return (
    <div
      role={error ? "alert" : "status"}
      className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center"
    >
      <span className="mx-auto mb-4 flex size-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
        <Icon name="book" />
      </span>
      <h3 className="text-lg font-semibold">{title}</h3>
      <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-600">
        {description}
      </p>
      {error && (
        <Link href="/notes" className="btn-secondary mt-5">
          Try again
        </Link>
      )}
    </div>
  );
}
