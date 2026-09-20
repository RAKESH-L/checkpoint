import Link from "next/link";
export default function NotFound() {
  return (
    <div className="site-container section-space text-center">
      <p className="eyebrow">404 · A different chapter</p>
      <h1 className="mt-4 text-4xl font-semibold tracking-tight">
        This page isn’t on the shelf.
      </h1>
      <p className="mt-4 text-slate-500">
        It may have moved, or the note may no longer be published.
      </p>
      <Link href="/notes" className="btn-primary mt-7">
        Explore available notes
      </Link>
    </div>
  );
}
