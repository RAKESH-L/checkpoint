"use client";
export default function AdminError({
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  return (
    <div role="alert" className="panel">
      <h1 className="text-xl font-semibold">The workspace couldn’t load.</h1>
      <p className="mt-4 text-sm leading-7 text-slate-600">
        Check your connection. If this is the first setup, run the marketplace
        migrations and provision the owner profile before trying again.
      </p>
      <button type="button" onClick={reset} className="btn-primary mt-6">
        Try again
      </button>
    </div>
  );
}
