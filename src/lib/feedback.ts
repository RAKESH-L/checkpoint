export const feedbackTypes = [
  {
    value: "note_request",
    label: "Request notes",
    hint: "A topic you want to prepare for",
    icon: "book",
  },
  {
    value: "website",
    label: "Improve the website",
    hint: "Make your experience better",
    icon: "spark",
  },
  {
    value: "other",
    label: "Something else",
    hint: "An idea, a correction, a little feedback",
    icon: "layers",
  },
] as const;

export type FeedbackType = (typeof feedbackTypes)[number]["value"];
export type FeedbackState = {
  status: "idle" | "success" | "error";
  message?: string;
  errors?: Partial<Record<"category" | "name" | "email" | "message", string>>;
};

export function validateFeedback(form: FormData) {
  const value = (key: string) =>
    typeof form.get(key) === "string" ? String(form.get(key)).trim() : "";
  const category = value("category"),
    name = value("name"),
    email = value("email"),
    message = value("message");
  const errors: NonNullable<FeedbackState["errors"]> = {};
  if (!feedbackTypes.some((type) => type.value === category))
    errors.category = "Choose what you’d like to share.";
  if (name.length > 100) errors.name = "Use 100 characters or fewer.";
  if (
    email &&
    (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
  )
    errors.email = "Enter a valid email, or leave it blank.";
  if (message.length < 10 || message.length > 2000)
    errors.message =
      "Tell us a little more: use between 10 and 2,000 characters.";
  return {
    data: { category, name, email: email.toLowerCase(), message },
    errors,
    valid: Object.keys(errors).length === 0,
  };
}
