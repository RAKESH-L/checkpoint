import { brand } from "@/lib/brand";
export const metadata = {
  title: "Contact",
  alternates: { canonical: "/contact" },
};
export default function Contact() {
  return (
    <div className="site-container section-space">
      <div className="max-w-2xl">
        <p className="eyebrow">Let’s stay in touch</p>
        <h1 className="mt-4 text-4xl font-semibold tracking-tight">
          A question about the notes?
        </h1>
        <p className="mt-5 leading-8 text-slate-600">
          Questions, corrections, and suggestions help make this collection more
          useful.
        </p>
        <div className="panel mt-8">
          {brand.contactEmail ? (
            <>
              <h2 className="text-lg font-semibold">Email the creator</h2>
              <a
                className="mt-4 inline-block break-all text-indigo-600 underline"
                href={`mailto:${brand.contactEmail}`}
              >
                {brand.contactEmail}
              </a>
            </>
          ) : (
            <>
              <h2 className="text-lg font-semibold">
                Our contact channel is coming soon.
              </h2>
              <p className="mt-3 text-sm leading-7 text-slate-500">
                We’ll share a direct way to reach the creator here before online
                purchases launch.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
