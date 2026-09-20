import Link from "next/link";
import { getViewer } from "@/lib/auth";
import { signOut } from "@/app/login/actions";
export const metadata = {
  title: "My Library",
  robots: { index: false, follow: false },
};
export default async function Library() {
  const viewer = await getViewer();
  return (
    <div className="site-container section-space">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="eyebrow">Your study space</p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight">
            My Library
          </h1>
        </div>
        {viewer ? (
          <form action={signOut}>
            <button className="btn-secondary">Sign out</button>
          </form>
        ) : (
          <Link href="/login" className="btn-secondary">
            Sign in
          </Link>
        )}
      </div>
      <div className="panel mt-10 py-16 text-center">
        <h2 className="text-xl font-semibold">
          Your purchased interview notes will appear here.
        </h2>
        <p className="mt-4 text-slate-600">Online purchases are Coming Soon.</p>
        <Link href="/notes" className="btn-primary mt-7">
          Explore notes
        </Link>
      </div>
    </div>
  );
}
