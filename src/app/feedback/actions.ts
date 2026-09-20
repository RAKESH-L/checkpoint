"use server";

import { createClient } from "@/utils/supabase/server";
import { validateFeedback, type FeedbackState } from "@/lib/feedback";

export async function submitFeedback(
  _previous: FeedbackState,
  form: FormData,
): Promise<FeedbackState> {
  // A honeypot complements the database's submission cap and duplicate detection.
  if (form.get("website_url"))
    return {
      status: "error",
      message: "We couldn’t send this message. Please refresh and try again.",
    };
  const { data, errors, valid } = validateFeedback(form);
  if (!valid)
    return {
      status: "error",
      message: "Please check the highlighted fields.",
      errors,
    };

  try {
    const supabase = await createClient();
    const { error } = await supabase.rpc("submit_feedback", {
      p_category: data.category,
      p_name: data.name || null,
      p_email: data.email || null,
      p_message: data.message,
    });
    if (error) {
      if (error.code === "P0001")
        return {
          status: "error",
          message:
            "We’re receiving a lot of feedback right now. Please try again in a few minutes.",
        };
      return {
        status: "error",
        message:
          "Feedback couldn’t be saved right now. Your message is still here—please try again later.",
      };
    }
    return {
      status: "success",
      message: "Your feedback has been sent to the creator.",
    };
  } catch {
    return {
      status: "error",
      message:
        "We couldn’t connect. Your message is still here—please try again in a moment.",
    };
  }
}
