"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useRef, useState, useTransition, type FormEvent } from "react";
import type { Category } from "@/types/marketplace";
import { difficulties, experienceLevels } from "@/types/marketplace";
import { Modal } from "@/components/ui/modal";
export function Filters({ categories }: { categories: Category[] }) {
  const params = useSearchParams();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const searchRef = useRef<HTMLInputElement>(null);
  function apply(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const next = new URLSearchParams();
    new FormData(e.currentTarget).forEach((value, key) => {
      if (typeof value === "string" && value) next.set(key, value);
    });
    const q = searchRef.current?.value.trim();
    if (q) next.set("q", q);
    setOpen(false);
    startTransition(() => router.push(`/notes?${next}`, { scroll: false }));
  }
  const fields = (
    <>
      <label className="field-label">
        Category
        <select
          className="field mt-2"
          name="category"
          defaultValue={params.get("category") || ""}
        >
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <label className="field-label">
        Difficulty
        <select
          className="field mt-2"
          name="difficulty"
          defaultValue={params.get("difficulty") || ""}
        >
          <option value="">All difficulties</option>
          {difficulties.map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
      </label>
      <label className="field-label">
        Experience
        <select
          className="field mt-2"
          name="experience"
          defaultValue={params.get("experience") || ""}
        >
          <option value="">All experience</option>
          {experienceLevels.map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="field-label">
          Min ₹
          <input
            name="min"
            type="number"
            min="0"
            step="0.01"
            className="field mt-2"
            defaultValue={params.get("min") || ""}
          />
        </label>
        <label className="field-label">
          Max ₹
          <input
            name="max"
            type="number"
            min="0"
            step="0.01"
            className="field mt-2"
            defaultValue={params.get("max") || ""}
          />
        </label>
      </div>
      <label className="field-label">
        Sort by
        <select
          className="field mt-2"
          name="sort"
          defaultValue={params.get("sort") || "newest"}
        >
          <option value="newest">Newest</option>
          <option value="price-asc">Price: low to high</option>
          <option value="price-desc">Price: high to low</option>
          <option value="popular">Most popular</option>
        </select>
      </label>
      <p className="text-xs leading-5 text-slate-500">
        Popular notes are selected by the creator.
      </p>
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <input
          type="checkbox"
          name="featured"
          value="true"
          defaultChecked={params.get("featured") === "true"}
        />
        Featured only
      </label>
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <input
          type="checkbox"
          name="popular"
          value="true"
          defaultChecked={params.get("popular") === "true"}
        />
        Popular only
      </label>
      <button disabled={pending} className="btn-primary w-full">
        {pending ? "Updating…" : "Apply filters"}
      </button>
      <button
        type="button"
        className="btn-secondary w-full"
        onClick={() => {
          if (searchRef.current) searchRef.current.value = "";
          setOpen(false);
          startTransition(() => router.push("/notes"));
        }}
      >
        Clear filters
      </button>
    </>
  );
  return (
    <aside aria-label="Search and filters" aria-busy={pending}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const next = new URLSearchParams(params);
          const q = searchRef.current?.value.trim();
          if (q) next.set("q", q);
          else next.delete("q");
          next.delete("page");
          startTransition(() =>
            router.push(`/notes?${next}`, { scroll: false }),
          );
        }}
        className="mb-5"
      >
        <label htmlFor="note-search" className="field-label">
          Search your next topic
        </label>
        <input
          ref={searchRef}
          id="note-search"
          name="q"
          type="search"
          maxLength={100}
          defaultValue={params.get("q") || ""}
          placeholder="Try Spring Boot…"
          className="field"
        />
        <button className="btn-primary mt-3 w-full" disabled={pending}>
          Search notes
        </button>
      </form>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="btn-secondary w-full lg:hidden"
      >
        Filters & sort
      </button>
      <form
        key={params.toString()}
        onSubmit={apply}
        className="hidden space-y-4 lg:block"
      >
        {fields}
      </form>
      <Modal open={open} onClose={() => setOpen(false)} title="Find your focus">
        <form key={params.toString()} onSubmit={apply} className="space-y-4">
          {fields}
        </form>
      </Modal>
    </aside>
  );
}
