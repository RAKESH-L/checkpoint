import { FeedbackForm } from "./feedback-form";
import { Icon } from "@/components/ui/icon";
import { feedbackTypes } from "@/lib/feedback";

export function FeedbackSection() {
  return (
    <section
      id="feedback"
      aria-labelledby="feedback-heading"
      className="scroll-mt-24 border-t border-slate-200 bg-[radial-gradient(ellipse_at_bottom_left,#e0e7ff,transparent_55%)]"
    >
      <div className="site-container section-space grid items-start gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
        <div>
          <span className="mb-6 inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700">
            <Icon name="spark" className="size-3.5" />
            Built with your ideas
          </span>
          <h2
            id="feedback-heading"
            className="text-3xl font-semibold leading-tight tracking-tight sm:text-4xl"
          >
            Your next great idea.
            <br />
            <span className="text-indigo-600">
              Our next little improvement.
            </span>
          </h2>
          <p className="mt-5 max-w-md leading-8 text-slate-600">
            Missing a topic? Found a rough edge? This study shelf gets better
            when you help shape it.
          </p>
          <ul className="mt-8 space-y-5">
            {feedbackTypes.map((type) => (
              <li key={type.value} className="flex gap-4">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-indigo-100 bg-white text-indigo-600">
                  <Icon name={type.icon} className="size-5" />
                </span>
                <div>
                  <p className="text-sm font-semibold">{type.label}</p>
                  <p className="mt-1 text-xs leading-6 text-slate-500">
                    {type.hint}
                  </p>
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-8 text-sm font-medium text-slate-500">
            No account needed. Just a little thought.
          </p>
        </div>
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xl shadow-indigo-950/5 sm:p-8">
          <FeedbackForm />
        </div>
      </div>
    </section>
  );
}
