"use client";
import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Category, ActionState } from "@/types/marketplace";
import { saveCategory, deleteCategory } from "@/app/admin/categories/actions";
import { slugify } from "@/lib/format";
import { Modal } from "@/components/ui/modal";
function CategoryForm({ category }: { category?: Category }) {
  const [state, action, pending] = useActionState(saveCategory, {});
  const [slug, setSlug] = useState(category?.slug || "");
  const [custom, setCustom] = useState(Boolean(category));
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="id" value={category?.id || ""} />
      <label className="field-label">
        Name
        <input
          className="field mt-2"
          name="name"
          required
          maxLength={80}
          defaultValue={category?.name}
          onChange={(e) => {
            if (!custom) setSlug(slugify(e.target.value));
          }}
        />
      </label>
      <label className="field-label">
        Slug
        <input
          className="field mt-2"
          name="slug"
          required
          maxLength={100}
          pattern="[a-z0-9]+(-[a-z0-9]+)*"
          value={slug}
          onChange={(e) => {
            setCustom(true);
            setSlug(e.target.value);
          }}
        />
      </label>
      <label className="field-label">
        Description
        <textarea
          className="field mt-2"
          name="description"
          rows={3}
          maxLength={1000}
          defaultValue={category?.description}
        />
      </label>
      {state.error && (
        <p role="alert" className="text-sm text-red-700">
          {state.error}
        </p>
      )}
      {state.success && (
        <p role="status" className="text-sm text-emerald-700">
          {state.success}
        </p>
      )}
      <button disabled={pending} className="btn-primary">
        {pending ? "Saving…" : "Save category"}
      </button>
    </form>
  );
}
export function CategoryManager({ categories }: { categories: Category[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<Category | undefined>();
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState<Category | null>(null);
  const [pending, startTransition] = useTransition();
  const [status, setStatus] = useState<ActionState>({});
  return (
    <>
      <button
        type="button"
        className="btn-primary mb-6"
        onClick={() => {
          setEditing(undefined);
          setOpen(true);
        }}
      >
        Add category +
      </button>
      {status.error && (
        <p role="alert" className="mb-4 text-sm text-red-700">
          {status.error}
        </p>
      )}
      {status.success && (
        <p role="status" className="mb-4 text-sm text-emerald-700">
          {status.success}
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {categories.map((c) => (
          <div key={c.id} className="panel">
            <h2 className="font-semibold">{c.name}</h2>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              {c.description}
            </p>
            <div className="mt-4 flex gap-4">
              <button
                type="button"
                className="min-h-11 text-sm text-indigo-600"
                onClick={() => {
                  setEditing(c);
                  setOpen(true);
                }}
              >
                Edit
              </button>
              <button
                type="button"
                className="min-h-11 text-sm text-red-700"
                onClick={() => setDeleting(c)}
              >
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>
      <Modal
        open={open}
        onClose={() => {
          setOpen(false);
          router.refresh();
        }}
        title={editing ? "Edit category" : "Add category"}
      >
        <CategoryForm key={editing?.id || "new"} category={editing} />
      </Modal>
      <Modal
        open={!!deleting}
        onClose={() => {
          if (!pending) setDeleting(null);
        }}
        title="Delete category?"
      >
        <p className="text-sm leading-7 text-slate-600">
          Delete {deleting?.name}? Categories containing notes cannot be
          deleted.
        </p>
        <button
          type="button"
          disabled={pending}
          className="btn-primary mt-5 bg-red-700"
          onClick={() =>
            startTransition(async () => {
              if (!deleting) return;
              try {
                const result = await deleteCategory(deleting.id);
                setStatus(result);
                setDeleting(null);
                router.refresh();
              } catch {
                setStatus({
                  error: "Could not confirm deletion. Refresh and try again.",
                });
                setDeleting(null);
              }
            })
          }
        >
          {pending ? "Deleting…" : "Confirm delete"}
        </button>
      </Modal>
    </>
  );
}
