export default function Loading() {
  return (
    <div
      className="site-container section-space"
      role="status"
      aria-label="Loading page"
    >
      <div className="mb-4 h-4 w-32 rounded bg-slate-200 motion-safe:animate-pulse" />
      <div className="mb-10 h-10 w-3/4 rounded bg-slate-200 motion-safe:animate-pulse" />
      <div className="grid gap-6 md:grid-cols-3">
        {[1, 2, 3].map((n) => (
          <div
            key={n}
            className="h-96 rounded-3xl border border-slate-200 bg-white p-5"
          >
            <div className="h-40 rounded-xl bg-indigo-50 motion-safe:animate-pulse" />
            <div className="mt-6 h-6 w-3/4 rounded bg-slate-100" />
            <div className="mt-4 h-16 rounded bg-slate-100" />
          </div>
        ))}
      </div>
      <span className="sr-only">Loading…</span>
    </div>
  );
}
