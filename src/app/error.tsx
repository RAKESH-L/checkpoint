"use client";
export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="site-container section-space">
      <div role="alert" className="panel text-center">
        <h1 className="text-2xl font-semibold">
          A small pause in your preparation.
        </h1>
        <p className="mt-4 text-slate-600">
          We couldn’t load this page. Please try again in a moment.
        </p>
        <button type="button" onClick={reset} className="btn-primary mt-6">
          Try again
        </button>
      </div>
    </div>
  );
}
