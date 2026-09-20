import Link from "next/link";
export const metadata = {
  title: "Access restricted",
  robots: { index: false, follow: false },
};
export default function AccessDenied() {
  return (
    <div className="site-container section-space text-center">
      <h1 className="text-3xl font-semibold">
        This area is for the content owner.
      </h1>
      <p className="mt-4 text-slate-600">
        Your account does not have permission to manage the marketplace.
      </p>
      <Link href="/notes" className="btn-primary mt-7">
        Explore notes
      </Link>
    </div>
  );
}
