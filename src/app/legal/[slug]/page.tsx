import { notFound } from "next/navigation";
const titles: Record<string, string> = {
  privacy: "Privacy Policy",
  terms: "Terms",
  refund: "Refund Policy",
  disclaimer: "Disclaimer",
};
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return {
    title: titles[slug] || "Page not found",
    robots: { index: false, follow: true },
  };
}
export default async function Legal({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (!titles[slug]) notFound();
  return (
    <div className="site-container section-space">
      <div className="max-w-2xl">
        <p className="eyebrow">Launch information</p>
        <h1 className="mt-4 text-4xl font-semibold">{titles[slug]}</h1>
        <div className="panel mt-8">
          <h2 className="text-lg font-semibold">
            Policy publication coming soon
          </h2>
          <p className="mt-4 leading-8 text-slate-600">
            This is a placeholder, not the final policy. The complete terms and
            policies will be published before purchases launch. Payments and
            paid downloads are not available.
          </p>
          {slug === "disclaimer" && (
            <p className="mt-4 leading-8 text-slate-600">
              Notes are independent educational resources. They do not guarantee
              interview outcomes or imply affiliation with any employer.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
