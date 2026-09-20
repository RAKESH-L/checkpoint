import { brand } from "@/lib/brand";
import Link from "next/link";
export const metadata = {
  title: "Our Story",
  alternates: { canonical: "/about" },
};
export default function About() {
  return (
    <div className="site-container section-space">
      <div className="max-w-3xl">
        <p className="eyebrow">Behind the notebook</p>
        <h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">
          Good preparation starts with understanding.
        </h1>
        <div className="mt-8 space-y-6 text-lg leading-9 text-slate-600">
          <p>
            {brand.name} is an independent collection of handwritten software
            interview notes, created and maintained by one author.
          </p>
          <p>
            The aim is simple: make technical preparation easier to revisit. A
            useful explanation, a practical example, or a clear diagram can turn
            a topic you’ve seen before into something you can explain with
            confidence.
          </p>
          <p>
            Whether you’re preparing for placements or moving into your next
            role, explore the topics that matter to you. Read the details and
            sample pages before deciding what fits your learning style.
          </p>
        </div>
        <div className="panel mt-10">
          <h2 className="text-xl font-semibold">A note on expectations</h2>
          <p className="mt-3 leading-7 text-slate-600">
            These materials support independent study. They don’t promise a job,
            represent an employer, or replace hands-on practice. Online
            purchases and downloads are Coming Soon.
          </p>
        </div>
        <Link href="/notes" className="btn-primary mt-8">
          Find your next read →
        </Link>
      </div>
    </div>
  );
}
