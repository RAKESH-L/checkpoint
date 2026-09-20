"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icon";

const steps = [
  {
    title: "Picture the concept",
    short: "See it",
    icon: "book",
    text: "A distinctive layout, a sketch, a highlighted connection. Give yourself visual cues to recall when the question comes up.",
    takeaway: "Recall the shape of the page, then rebuild the idea.",
  },
  {
    title: "Connect the dots",
    short: "Connect it",
    icon: "layers",
    text: "Mind maps bring the definition, example, and trade-off into one picture. Practise following the connections instead of memorising isolated lines.",
    takeaway: "Connect a definition to how it behaves in a real system.",
  },
  {
    title: "Make your answer count",
    short: "Explain it",
    icon: "spark",
    text: "Use focused details to go beyond a textbook answer. Explain the why, share an example, and discuss a trade-off—the kind of depth an interviewer can explore with you.",
    takeaway:
      "Turn a familiar concept into a clear, specific interview answer.",
  },
] as const;

export function HandwrittenBenefits() {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const step = steps[active];

  return (
    <section
      id="why-handwritten"
      aria-labelledby="handwritten-heading"
      className="relative overflow-hidden border-y border-indigo-100 bg-white"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-40 top-20 size-[500px] rounded-full bg-indigo-100/60 blur-3xl"
      />
      <div className="site-container section-space relative">
        <div className="mb-12 max-w-3xl">
          <p className="eyebrow mb-4">Why handwritten notes?</p>
          <h2
            id="handwritten-heading"
            className="text-3xl font-semibold leading-tight tracking-tight sm:text-5xl"
          >
            Don’t just read the answer.
            <br />
            <span className="text-indigo-600">
              Build a picture you can recall.
            </span>
          </h2>
          <p className="mt-6 max-w-2xl text-base leading-8 text-slate-600">
            Make a concept feel familiar before you need to explain it.
            Handwritten pages, mind maps, and focused examples can give your
            revision a more memorable shape.
          </p>
        </div>
        <div className="grid items-center gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
          <div>
            <div aria-label="Explore the learning steps" className="space-y-3">
              {steps.map((item, index) => (
                <button
                  type="button"
                  key={item.title}
                  aria-pressed={active === index}
                  aria-controls="learning-example"
                  onClick={() => setActive(index)}
                  className={`group flex w-full items-start gap-4 rounded-2xl border p-5 text-left transition ${active === index ? "border-indigo-200 bg-indigo-50/80 shadow-sm" : "border-transparent hover:border-slate-200 hover:bg-slate-50"}`}
                >
                  <span
                    className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${active === index ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-500"}`}
                  >
                    <Icon name={item.icon} />
                  </span>
                  <span>
                    <span className="mb-1 block font-mono text-[10px] uppercase tracking-widest text-indigo-600">
                      0{index + 1} / {item.short}
                    </span>
                    <span className="block text-lg font-semibold tracking-tight">
                      {item.title}
                    </span>
                    <span className="mt-2 block text-sm leading-7 text-slate-600">
                      {item.text}
                    </span>
                  </span>
                </button>
              ))}
            </div>
            <div className="mt-6 flex items-start gap-3 rounded-2xl border border-amber-200/70 bg-amber-50/70 p-4">
              <Icon name="code" className="mt-1 shrink-0 text-amber-700" />
              <p className="text-xs leading-6 text-slate-600">
                <span className="font-semibold text-slate-800">
                  A useful revision habit:
                </span>{" "}
                close the notes, redraw the map, then explain the concept out
                loud in your own words.
              </p>
            </div>
          </div>
          <div
            id="learning-example"
            className={`mindmap-scene ${paused ? "mindmap-paused" : ""}`}
          >
            <div className="relative rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl shadow-indigo-950/10 sm:p-8">
              <div className="mb-6 flex items-center justify-between gap-3">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-slate-500">
                    Inside a clearer answer
                  </p>
                  <p className="mt-1 text-sm font-semibold">
                    One concept. A few useful connections.
                  </p>
                </div>
                <span className="hidden rounded-full bg-amber-100 px-3 py-1.5 text-[10px] font-semibold text-amber-800 sm:block">
                  Illustrative study map
                </span>
              </div>
              <div
                key={active}
                className={`mindmap-board relative rounded-2xl border border-indigo-100 bg-[#fafaff] p-4 sm:p-6 mindmap-step-${active}`}
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 400 320"
                  preserveAspectRatio="none"
                  className="pointer-events-none absolute inset-0 size-full text-indigo-300"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                >
                  <path
                    className="mindmap-line"
                    d="M200 156 C200 90 100 90 100 62 M200 156 C200 90 300 90 300 62 M200 164 C200 232 100 232 100 266 M200 164 C200 232 300 232 300 266"
                    strokeDasharray="5 5"
                  />
                </svg>
                <div className="relative grid grid-cols-2 gap-x-5 gap-y-8 sm:gap-x-10">
                  <div className="mindmap-node rounded-xl border border-indigo-200 bg-white p-3 shadow-sm">
                    <p className="text-[9px] font-bold uppercase tracking-widest text-indigo-600">
                      The idea
                    </p>
                    <p className="mt-1.5 text-xs font-semibold sm:text-sm">
                      Idempotency
                    </p>
                    <p className="mt-1 text-[11px] leading-5 text-slate-500">
                      Repeat a request.
                      <br />
                      Same intended effect.
                    </p>
                  </div>
                  <div className="mindmap-node rounded-xl border border-purple-200 bg-white p-3 shadow-sm [animation-delay:120ms]">
                    <p className="text-[9px] font-bold uppercase tracking-widest text-purple-600">
                      An example
                    </p>
                    <p className="mt-1.5 text-xs font-semibold sm:text-sm">
                      PUT /profile
                    </p>
                    <p className="mt-1 text-[11px] leading-5 text-slate-500">
                      Set the same values.
                      <br />
                      The state stays the same.
                    </p>
                  </div>
                  <div className="col-span-2 flex justify-center">
                    <div className="mindmap-center rounded-2xl bg-indigo-600 px-8 py-4 text-center text-white shadow-lg shadow-indigo-600/25">
                      <Icon
                        name="layers"
                        className="mx-auto mb-2 size-5 text-indigo-200"
                      />
                      <p className="text-lg font-semibold tracking-tight">
                        REST APIs
                      </p>
                      <p className="mt-1 text-[10px] text-indigo-100">
                        An idea you can explain
                      </p>
                    </div>
                  </div>
                  <div className="mindmap-node rounded-xl border border-emerald-200 bg-white p-3 shadow-sm [animation-delay:240ms]">
                    <p className="text-[9px] font-bold uppercase tracking-widest text-emerald-700">
                      Why it matters
                    </p>
                    <p className="mt-1.5 text-xs font-semibold sm:text-sm">
                      Safer retries
                    </p>
                    <p className="mt-1 text-[11px] leading-5 text-slate-500">
                      Handle a lost response
                      <br />
                      without repeating effects.
                    </p>
                  </div>
                  <div className="mindmap-node rounded-xl border border-amber-200 bg-white p-3 shadow-sm [animation-delay:360ms]">
                    <p className="text-[9px] font-bold uppercase tracking-widest text-amber-700">
                      The nuance
                    </p>
                    <p className="mt-1.5 text-xs font-semibold sm:text-sm">
                      Effect ≠ response
                    </p>
                    <p className="mt-1 text-[11px] leading-5 text-slate-500">
                      Status codes may differ.
                      <br />
                      The intended effect doesn’t.
                    </p>
                  </div>
                </div>
              </div>
              <div
                aria-live="polite"
                aria-atomic="true"
                className="mt-5 rounded-xl bg-slate-950 p-4 text-sm leading-7 text-slate-200"
              >
                <p className="mb-1 text-[10px] font-semibold uppercase tracking-widest text-indigo-300">
                  {active === 2 ? "Try explaining it" : step.short}
                </p>
                <p>
                  {active === 2
                    ? "“An idempotent request has the same intended effect when repeated. That makes retries safer, even if the response code changes.”"
                    : step.takeaway}
                </p>
              </div>
              <div className="mt-4 flex items-center justify-between gap-4">
                <span className="text-[10px] text-slate-500">
                  Visual cues → connected ideas → clearer answers
                </span>
                <button
                  type="button"
                  onClick={() => setPaused(!paused)}
                  aria-pressed={paused}
                  className="min-h-11 shrink-0 text-xs font-medium text-indigo-600 motion-reduce:hidden"
                >
                  {paused ? "Play animation" : "Pause animation"}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
