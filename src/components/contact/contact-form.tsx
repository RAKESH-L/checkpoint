"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { submitContact } from "@/app/contact/actions";
import { contactSubjects } from "@/lib/contact";
import type { FeedbackState } from "@/lib/feedback";
export function ContactForm() {
  const [state, action, pending] = useActionState(submitContact, {
    status: "idle",
  } as FeedbackState);
  const [fields, setFields] = useState({
    name: "",
    email: "",
    subject: "",
    message: "",
  });
  if (state.status === "success")
    return (
      <div className="panel" role="status">
        <h2 className="text-2xl font-semibold">Message received.</h2>
        <p className="mt-4 leading-7 text-slate-600">
          {state.message} Thank you for getting in touch.
        </p>
      </div>
    );
  return (
    <form
      action={action}
      aria-label="Contact Checkpoint"
      aria-busy={pending}
      className="panel space-y-5"
    >
      <h2 className="text-2xl font-semibold tracking-tight">
        How can we help?
      </h2>
      <fieldset disabled={pending} className="space-y-5">
        <legend className="sr-only">Your contact details and message</legend>
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label className="field-label" htmlFor="contact-name">
              Name
            </label>
            <input
              id="contact-name"
              name="name"
              autoComplete="name"
              required
              maxLength={100}
              className="field"
              value={fields.name}
              onChange={(e) => setFields({ ...fields, name: e.target.value })}
            />
          </div>
          <div>
            <label className="field-label" htmlFor="contact-email">
              Email
            </label>
            <input
              id="contact-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              maxLength={254}
              className="field"
              value={fields.email}
              onChange={(e) => setFields({ ...fields, email: e.target.value })}
            />
          </div>
        </div>
        <div>
          <label className="field-label" htmlFor="contact-subject">
            Subject
          </label>
          <select
            id="contact-subject"
            name="subject"
            required
            className="field"
            value={fields.subject}
            onChange={(e) => setFields({ ...fields, subject: e.target.value })}
          >
            <option value="" disabled>
              Choose a subject
            </option>
            {contactSubjects.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="field-label" htmlFor="contact-message">
            Message
          </label>
          <textarea
            id="contact-message"
            name="message"
            required
            minLength={10}
            maxLength={1900}
            rows={7}
            className="field resize-y"
            value={fields.message}
            onChange={(e) => setFields({ ...fields, message: e.target.value })}
            aria-describedby="contact-hint"
          />
          <p
            id="contact-hint"
            className="mt-2 text-xs leading-6 text-slate-500"
          >
            10–1,900 characters. Do not include passwords, OTPs, or card
            details.
          </p>
        </div>
        <div hidden aria-hidden="true">
          <label>
            Leave this empty
            <input name="website_url" tabIndex={-1} autoComplete="off" />
          </label>
        </div>
        {state.status === "error" && (
          <p
            role="alert"
            className="rounded-xl bg-red-50 p-4 text-sm text-red-800"
          >
            {state.message} {state.errors?.email} {state.errors?.name}
          </p>
        )}
        <p className="text-xs leading-6 text-slate-500">
          Your message is stored privately for the owner to review, not posted
          publicly. See our{" "}
          <Link href="/privacy" className="text-indigo-700 underline">
            Privacy Policy
          </Link>
          .
        </p>
        <button className="btn-primary w-full sm:w-auto" disabled={pending}>
          {pending ? "Sending…" : "Send message"}
        </button>
      </fieldset>
    </form>
  );
}
