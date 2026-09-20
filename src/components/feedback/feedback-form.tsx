"use client";

import { useActionState, useState } from "react";
import { submitFeedback } from "@/app/feedback/actions";
import {
  feedbackTypes,
  type FeedbackState,
  type FeedbackType,
} from "@/lib/feedback";
import { Icon } from "@/components/ui/icon";

function FeedbackFields({ onReset }: { onReset: () => void }) {
  const [state, action, pending] = useActionState(submitFeedback, {
    status: "idle",
  } as FeedbackState);
  const [category, setCategory] = useState<FeedbackType>("note_request");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");

  if (state.status === "success")
    return (
      <div className="flex min-h-[460px] flex-col items-center justify-center px-5 text-center">
        <span className="mb-6 flex size-16 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
          <Icon name="check" className="size-8" />
        </span>
        <h3 className="text-2xl font-semibold tracking-tight">
          A better next chapter, thanks to you.
        </h3>
        <p
          role="status"
          className="mt-4 max-w-sm text-sm leading-7 text-slate-600"
        >
          {state.message} Thanks for helping shape what comes next.
        </p>
        <button type="button" onClick={onReset} className="btn-secondary mt-7">
          Share another idea
        </button>
      </div>
    );

  return (
    <form
      action={action}
      aria-label="Share feedback"
      aria-busy={pending}
      className="space-y-6"
    >
      <fieldset disabled={pending}>
        <legend className="mb-3 text-sm font-semibold">
          What’s on your mind?
        </legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {feedbackTypes.map((type) => (
            <label
              key={type.value}
              className={`relative flex cursor-pointer flex-col gap-3 rounded-2xl border p-4 transition focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-indigo-500 ${category === type.value ? "border-indigo-500 bg-indigo-50 text-indigo-800 shadow-sm" : "border-slate-200 bg-white text-slate-600 hover:border-indigo-300"}`}
            >
              <input
                type="radio"
                name="category"
                value={type.value}
                checked={category === type.value}
                onChange={() => setCategory(type.value)}
                className="sr-only"
              />
              <Icon name={type.icon} />
              <span className="text-xs font-semibold leading-5">
                {type.label}
              </span>
            </label>
          ))}
        </div>
        {state.errors?.category && (
          <p className="mt-2 text-xs text-red-700">{state.errors.category}</p>
        )}
      </fieldset>
      <div>
        <label htmlFor="feedback-message" className="field-label">
          {category === "note_request"
            ? "Which notes would help you next?"
            : category === "website"
              ? "What could we make better?"
              : "Tell us about your idea"}
        </label>
        <textarea
          id="feedback-message"
          name="message"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          minLength={10}
          maxLength={2000}
          required
          rows={5}
          disabled={pending}
          aria-invalid={!!state.errors?.message}
          aria-describedby="feedback-message-hint feedback-message-error"
          placeholder={
            category === "note_request"
              ? "I’d love notes on Java concurrency, with examples for a backend interview…"
              : category === "website"
                ? "It would be easier to find notes if…"
                : "An idea, a correction, or anything you’d like us to know…"
          }
          className="field resize-y leading-7"
        />
        <div
          id="feedback-message-hint"
          className="mt-2 flex justify-between gap-3 text-xs text-slate-500"
        >
          <span>
            A little context helps. Please leave out sensitive information.
          </span>
          <span className="shrink-0 tabular-nums">{message.length}/2,000</span>
        </div>
        <p id="feedback-message-error" className="mt-1 text-xs text-red-700">
          {state.errors?.message}
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="feedback-name" className="field-label">
            Name <span className="font-normal text-slate-500">(optional)</span>
          </label>
          <input
            id="feedback-name"
            name="name"
            autoComplete="name"
            maxLength={100}
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={pending}
            aria-invalid={!!state.errors?.name}
            aria-describedby="feedback-name-error"
            className="field"
            placeholder="Your name"
          />
          <p id="feedback-name-error" className="mt-1 text-xs text-red-700">
            {state.errors?.name}
          </p>
        </div>
        <div>
          <label htmlFor="feedback-email" className="field-label">
            Email <span className="font-normal text-slate-500">(optional)</span>
          </label>
          <input
            id="feedback-email"
            name="email"
            type="email"
            autoComplete="email"
            maxLength={254}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={pending}
            aria-invalid={!!state.errors?.email}
            aria-describedby="feedback-email-error"
            className="field"
            placeholder="For a follow-up, if needed"
          />
          <p id="feedback-email-error" className="mt-1 text-xs text-red-700">
            {state.errors?.email}
          </p>
        </div>
      </div>
      <div hidden aria-hidden="true">
        <label>
          Leave this field empty
          <input name="website_url" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      {state.status === "error" && (
        <p
          role="alert"
          className="rounded-xl border border-red-100 bg-red-50 p-4 text-sm leading-6 text-red-700"
        >
          {state.message}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-5">
        <p className="max-w-xs text-xs leading-6 text-slate-500">
          Only the creator can read your feedback. Email is used only to follow
          up on your message.
        </p>
        <button disabled={pending} className="btn-primary w-full sm:w-auto">
          {pending ? "Sending…" : "Send feedback"}
          <Icon name="arrow" className="size-4" />
        </button>
      </div>
    </form>
  );
}

export function FeedbackForm() {
  const [version, setVersion] = useState(0);
  return (
    <FeedbackFields key={version} onReset={() => setVersion((v) => v + 1)} />
  );
}
