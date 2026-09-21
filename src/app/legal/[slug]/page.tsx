import { notFound, permanentRedirect } from "next/navigation";
const routes: Record<string, string> = {
  terms: "/terms",
  privacy: "/privacy",
  refund: "/refund-policy",
  disclaimer: "/disclaimer",
  delivery: "/delivery-policy",
};
export default async function Legal({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (!routes[slug]) notFound();
  permanentRedirect(routes[slug]);
}
