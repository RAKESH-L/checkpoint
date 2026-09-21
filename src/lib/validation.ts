import { difficulties, experienceLevels } from "@/types/marketplace";
export function validateNoteForm(form: FormData) {
  const text = (key: string) => String(form.get(key) || "").trim();
  const title = text("title"),
    slug = text("slug"),
    short_description = text("short_description"),
    description = text("description");
  const original = text("original_price"),
    discounted = text("discounted_price"),
    pagesText = text("page_count");
  const difficulty = text("difficulty"),
    experience_level = text("experience_level"),
    category_id = text("category_id");
  if (!title || title.length > 180)
    throw new Error("Enter a title between 1 and 180 characters.");
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length > 180)
    throw new Error(
      "Use a slug with lowercase letters, numbers, and single hyphens.",
    );
  if (short_description.length > 300 || description.length > 20000)
    throw new Error(
      "Keep the summary under 300 characters and description under 20,000.",
    );
  for (const price of [original, discounted]) {
    if (
      !/^\d+(\.\d{1,2})?$/.test(price) ||
      Number(price) <= 0 ||
      Number(price) > 9999999999.99
    )
      throw new Error("Enter positive prices with up to two decimal places.");
  }
  if (Number(discounted) > Number(original))
    throw new Error("Discounted price cannot exceed original price.");
  const publicCount = text("public_preview_page_count"),
    lockedCount = text("locked_preview_page_count");
  if (
    ![publicCount, lockedCount].every((v) => /^\d+$/.test(v)) ||
    Number(publicCount) + Number(lockedCount) > Math.min(100, Number(pagesText))
  )
    throw new Error(
      "Preview counts must be whole numbers, fit within the PDF page count, and total at most 100.",
    );
  if (
    !/^\d+$/.test(pagesText) ||
    Number(pagesText) < 1 ||
    Number(pagesText) > 100000
  )
    throw new Error("Enter a page count between 1 and 100,000.");
  if (
    !difficulties.some((v) => v === difficulty) ||
    !experienceLevels.some((v) => v === experience_level)
  )
    throw new Error("Choose a valid difficulty and experience level.");
  if (!/^[0-9a-f-]{36}$/i.test(category_id))
    throw new Error("Choose a category.");
  const topics = [
    ...new Set(
      text("topics")
        .split(/[,\n]/)
        .map((t) => t.trim())
        .filter(Boolean),
    ),
  ];
  if (topics.length > 40 || topics.some((t) => t.length > 100))
    throw new Error("Use up to 40 topics, each under 100 characters.");
  return {
    title,
    slug,
    short_description,
    description,
    price: Number(discounted),
    original_price: Number(original),
    discounted_price: Number(discounted),
    public_preview_page_count: Number(publicCount),
    locked_preview_page_count: Number(lockedCount),
    page_count: Number(pagesText),
    difficulty,
    experience_level,
    category_id,
    topics,
    published: form.get("published") === "on",
    featured: form.get("featured") === "on",
    popular: form.get("popular") === "on",
  };
}
