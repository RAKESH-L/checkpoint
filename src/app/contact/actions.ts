"use server";
import { submitFeedback } from "@/app/feedback/actions";
import { contactSubjects } from "@/lib/contact";
import type { FeedbackState } from "@/lib/feedback";
export async function submitContact(
  _previous: FeedbackState,
  form: FormData,
): Promise<FeedbackState> {
  const subject = String(form.get("subject") || "");
  const name = String(form.get("name") || "").trim();
  const email = String(form.get("email") || "").trim();
  const message = String(form.get("message") || "").trim();
  if (
    !contactSubjects.some((value) => value === subject) ||
    !name ||
    !email ||
    message.length < 10 ||
    message.length > 1900
  )
    return {
      status: "error",
      message:
        "Enter your name, a valid email, a subject, and a message of 10–1,900 characters.",
    };
  const feedback = new FormData();
  feedback.set("name", name);
  feedback.set("email", email);
  feedback.set("category", "other");
  feedback.set("message", `[Contact: ${subject}]\n${message}`);
  feedback.set("website_url", String(form.get("website_url") || ""));
  const result = await submitFeedback({ status: "idle" }, feedback);
  return result.status === "success"
    ? {
        status: "success",
        message:
          "Your message has been saved for the Checkpoint owner to review.",
      }
    : result;
}
