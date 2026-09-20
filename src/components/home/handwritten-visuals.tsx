import { Icon } from "@/components/ui/icon";

function SeeIt() {
  return (
    <div className="space-y-6">
      <p className="text-center text-xl font-semibold text-indigo-700">
        REST API
      </p>
      <div
        aria-label="Request to server to response"
        className="flex items-center justify-center gap-2 text-xs font-semibold sm:gap-4 sm:text-sm"
      >
        {["Request", "Server", "Response"].map((label, index) => (
          <div key={label} className="contents">
            {index > 0 && (
              <span aria-hidden="true" className="text-indigo-400">
                &rarr;
              </span>
            )}
            <span className="min-w-0 rounded-xl border border-indigo-200 bg-white px-2 py-4 shadow-sm sm:px-4">
              {label}
            </span>
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-indigo-100 bg-white p-4 text-sm leading-7 text-slate-600">
        <p>REST is an architectural style for communication between systems.</p>
        <p className="mt-4 text-xs font-semibold uppercase tracking-widest text-indigo-600">
          Example
        </p>
        <code className="mt-2 block rounded-lg bg-indigo-50 p-3 text-indigo-800">
          GET /users/42
        </code>
      </div>
    </div>
  );
}

function ConnectIt() {
  return (
    <>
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
          <p className="mt-1.5 text-xs font-semibold sm:text-sm">Idempotency</p>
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
            <p className="text-lg font-semibold tracking-tight">REST APIs</p>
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
    </>
  );
}

const answer = [
  ["Question", "What is idempotency in REST APIs?"],
  [
    "Interview answer",
    "An idempotent request has the same intended effect even when repeated.",
  ],
  [
    "Why",
    "This is important because network failures may cause a client to retry a request.",
  ],
  ["Example", "PUT /profile can safely send the same update again."],
  [
    "Trade-off / nuance",
    "The HTTP response may differ, but the final resource state should remain the same.",
  ],
] as const;

function ExplainIt() {
  return (
    <ol className="relative space-y-3 border-l-2 border-indigo-200 pl-4">
      {answer.map(([label, text]) => (
        <li
          key={label}
          className="rounded-xl border border-indigo-100 bg-white p-3 shadow-sm"
        >
          <p className="text-[10px] font-bold uppercase tracking-widest text-indigo-600">
            {label}
          </p>
          <p className="mt-1 text-sm leading-6 text-slate-700">{text}</p>
        </li>
      ))}
    </ol>
  );
}

export const learningVisuals = {
  see: SeeIt,
  connect: ConnectIt,
  explain: ExplainIt,
};
