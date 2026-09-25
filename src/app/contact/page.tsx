import { brand } from "@/lib/brand";
import { legalOwnershipStatement } from "@/lib/site-config";
import { ContactForm } from "@/components/contact/contact-form";
export const metadata = {
  title: "Contact",
  description:
    "Contact Checkpoint for note questions, technical help, account support, and future payment or access issues.",
  alternates: { canonical: "/contact" },
};
export default function Contact() {
  return (
    <div className="site-container section-space">
      <div className="grid items-start gap-12 lg:grid-cols-[0.85fr_1.15fr]">
        <div>
          <p className="eyebrow">A little help, a clearer next step</p>
          <h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">
            Contact Us
          </h1>
          <p className="mt-6 text-lg leading-8 text-slate-600">
            A question about a topic, a correction in the notes, or something
            that is not working? Let us know.
          </p>
          <p className="mt-4 text-base leading-7 text-slate-600">
            {legalOwnershipStatement}
          </p>
          <div className="mt-8 rounded-2xl border border-indigo-100 bg-indigo-50/60 p-6">
            <h2 className="font-semibold">Support email</h2>
            <a
              href={`mailto:${brand.contactEmail}`}
              className="mt-3 inline-block break-all text-indigo-700 underline underline-offset-4"
            >
              {brand.contactEmail}
            </a>
            <p className="mt-4 text-sm leading-7 text-slate-600">
              Independently operated in India. Your message goes to the
              Checkpoint owner.
            </p>
          </div>
          <p className="mt-6 text-sm leading-7 text-slate-600">
            For payment, refund or access-related requests, please include your
            registered email address and order/payment reference if available.
          </p>
          <p className="mt-4 text-sm leading-7 text-slate-500">
            For account, purchase, or download help, contact support. Please do
            not send payment to any account claiming to activate an order.
          </p>
        </div>
        <ContactForm />
      </div>
    </div>
  );
}
