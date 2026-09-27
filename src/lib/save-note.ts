import {
  requireCreator,
  getCreatorNote,
  getCreatorUploadLimit,
} from "@/lib/creators";
import "server-only";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { getPdfUploadSettings } from "@/lib/upload-settings";
import { getAdminNote } from "@/lib/admin";
import { validateNoteForm } from "@/lib/validation";
import {
  buckets,
  allowedMimeTypes,
  getUploadLimitBytes,
  type UploadKind,
} from "@/lib/storage";
import type { ActionState, Preview } from "@/types/marketplace";
function refresh() {
  revalidatePath("/", "layout");
}
export async function saveNoteForWorkspace(
  form: FormData,
  workspace: "admin" | "creator",
): Promise<ActionState> {
  const { supabase, user } = await (workspace === "creator"
    ? requireCreator()
    : requireAdmin());
  if (workspace === "creator") {
    form.delete("published");
    form.delete("featured");
    form.delete("popular");
  }
  let values: ReturnType<typeof validateNoteForm>;
  try {
    values = validateNoteForm(form);
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Check the form fields.",
      safeToCleanup: true,
    };
  }
  const id = String(form.get("id") || "") || null;
  const previous = id
    ? await (workspace === "creator" ? getCreatorNote(id) : getAdminNote(id))
    : null;
  if (
    workspace === "creator" &&
    previous &&
    !["pending_review", "rejected"].includes(previous.moderation_status || "")
  )
    return {
      error: "Approved notes cannot be edited. Contact support.",
      safeToCleanup: true,
    };
  if (id && !previous)
    return { error: "This note no longer exists.", safeToCleanup: true };
  const pdf_path = String(form.get("pdf_path") || "") || null,
    cover_path = String(form.get("cover_path") || "") || null;
  const cover_source = cover_path
    ? String(form.get("cover_source") || "")
    : null;
  if (cover_path && !["uploaded", "generated"].includes(cover_source!))
    return { error: "Choose a valid cover source.", safeToCleanup: true };
  let previews: Pick<
    Preview,
    "storage_path" | "page_number" | "preview_type"
  >[];
  try {
    const parsed: unknown = JSON.parse(String(form.get("previews") || "[]"));
    if (
      !Array.isArray(parsed) ||
      parsed.length !==
        values.public_preview_page_count + values.locked_preview_page_count ||
      parsed.length > 100
    )
      throw new Error();
    previews = parsed;
    if (
      previews.some(
        (p, i) =>
          !p ||
          typeof p.storage_path !== "string" ||
          p.page_number !== i + 1 ||
          p.preview_type !==
            (i < values.public_preview_page_count ? "public" : "locked") ||
          (p.preview_type === "locked" &&
            !p.storage_path.endsWith("-locked.webp")),
      )
    )
      throw new Error();
    if (new Set(previews.map((p) => p.storage_path)).size !== previews.length)
      throw new Error();
  } catch {
    return {
      error:
        "Regenerate the customer previews to match the selected page counts.",
      safeToCleanup: true,
    };
  }
  if (
    cover_source === "generated" &&
    values.public_preview_page_count === 0 &&
    !cover_path?.endsWith("-locked.webp")
  )
    return {
      error: "With no readable previews, regenerate an obscured cover.",
      safeToCleanup: true,
    };
  if (values.published && !pdf_path && !previous?.published)
    return {
      error: "Upload a private PDF before publishing this note.",
      safeToCleanup: true,
    };
  if (workspace === "creator" && !pdf_path)
    return {
      error: "Upload a private PDF before submitting.",
      safeToCleanup: true,
    };
  const { limitMb } = await (workspace === "creator"
    ? getCreatorUploadLimit()
    : getPdfUploadSettings());
  const files: { kind: UploadKind; path: string }[] = [];
  if (pdf_path) files.push({ kind: "pdf", path: pdf_path });
  if (cover_path) files.push({ kind: "cover", path: cover_path });
  previews.forEach((p) =>
    files.push({ kind: "preview", path: p.storage_path }),
  );
  for (const { kind, path } of files) {
    const existing =
      kind === "pdf"
        ? previous?.pdf_path === path
        : kind === "cover"
          ? previous?.cover_path === path
          : previous?.previews.some((p) => p.storage_path === path);
    if (existing) continue;
    if (
      !path.startsWith(user.id + "/") ||
      !new RegExp(
        "^" + user.id + "/[0-9a-f-]{36}(-locked)?\\.(pdf|jpg|png|webp)$",
      ).test(path)
    )
      return {
        error: "Invalid upload reference. Please upload the file again.",
        safeToCleanup: true,
      };
    const { data, error } = await supabase.storage
      .from(buckets[kind])
      .info(path);
    if (
      error ||
      !data ||
      !data.contentType ||
      typeof data.size !== "number" ||
      !allowedMimeTypes[kind].includes(data.contentType) ||
      data.size > getUploadLimitBytes(kind, limitMb) ||
      data.size === 0
    )
      return {
        error:
          "An upload could not be verified. Check its format and size, then try again.",
        safeToCleanup: true,
      };
  }
  const { data, error } = await supabase.rpc(
    workspace === "creator" ? "save_creator_note" : "save_marketplace_note",
    {
      p_id: id,
      p_note: { ...values, pdf_path, cover_path, cover_source },
      p_previews: previews,
    },
  );
  if (error)
    return {
      safeToCleanup: ["23505", "23514", "23503", "22P02", "42501"].includes(
        error.code,
      ),
      error:
        error.code === "23505"
          ? "That slug is already in use. Choose another."
          : "We couldn’t save the note. Check the fields and database setup, then try again.",
    };
  let cleanupWarning = false;
  const cleanup: { kind: UploadKind; paths: string[] }[] = [
    {
      kind: "pdf",
      paths:
        previous?.pdf_path && previous.pdf_path !== pdf_path
          ? [previous.pdf_path]
          : [],
    },
    {
      kind: "cover",
      paths:
        previous?.cover_path && previous.cover_path !== cover_path
          ? [previous.cover_path]
          : [],
    },
    {
      kind: "preview",
      paths:
        previous?.previews
          .filter(
            (p) =>
              !previews.some((next) => next.storage_path === p.storage_path),
          )
          .map((p) => p.storage_path) || [],
    },
  ];
  for (const item of cleanup)
    if (item.paths.length) {
      const { error: cleanupError } = await supabase.storage
        .from(buckets[item.kind])
        .remove(item.paths);
      if (cleanupError) cleanupWarning = true;
    }
  refresh();
  return {
    id: String(data),
    success: cleanupWarning
      ? "Note saved. Some replaced files need manual cleanup in Storage."
      : "Note saved successfully.",
  };
}
