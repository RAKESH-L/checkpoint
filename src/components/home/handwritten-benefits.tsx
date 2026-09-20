"use client";

import { useState } from "react";
import { learningVisuals } from "./handwritten-visuals";
import { Icon } from "@/components/ui/icon";

const steps = [
  {
    title: "Picture the concept",
    short: "See it",
    visual: "see",
    heading: "Start with the concept.",
    icon: "book",
    text: "A distinctive layout, a sketch, a highlighted connection. Give yourself visual cues to recall when the question comes up.",
    takeaway:
      "Understand the shape of the concept before memorising the details.",
  },
  {
    title: "Connect the dots",
    short: "Connect it",
    visual: "connect",
    heading: "One concept. A few useful connections.",
    icon: "layers",
    text: "Mind maps bring the definition, example, and trade-off into one picture. Practise following the connections instead of memorising isolated lines.",
    takeaway: "Connect a definition to how it behaves in a real system.",
  },
  {
    title: "Make your answer count",
    short: "Explain it",
    visual: "explain",
    heading: "Turn the idea into an interview answer.",
    icon: "spark",
    text: "Use focused details to go beyond a textbook answer. Explain the why, share an example, and discuss a trade-off—the kind of depth an interviewer can explore with you.",
    takeaway: "Definition → Why → Example → Nuance.",
  },
] as const;

export function HandwrittenBenefits() {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const step = steps[active];
  const Visual = learningVisuals[step.visual];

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
              <div key={step.visual} className="handwritten-transition">
                <div className="mb-6">
                  <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-indigo-600">
                    {step.short}
                  </p>
                  <h3 className="mt-2 text-lg font-semibold">{step.heading}</h3>
                </div>
                <div className="mindmap-board relative rounded-2xl border border-indigo-100 bg-[#fafaff] p-3 sm:p-6">
                  <Visual />
                </div>
              </div>
              <div
                aria-live="polite"
                aria-atomic="true"
                className="mt-5 rounded-xl bg-slate-950 p-4 text-sm leading-7 text-slate-200"
              >
                <p className="mb-1 text-[10px] font-semibold uppercase tracking-widest text-indigo-300">
                  {step.short}
                </p>
                <p>{step.takeaway}</p>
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
