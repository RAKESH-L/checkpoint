export function creatorInput(form: FormData) {
  const values = {
    p_display_name: String(form.get("display_name") || "").trim(),
    p_bio: String(form.get("bio") || "").trim(),
    p_expertise: String(form.get("expertise") || "").trim(),
    p_experience: String(form.get("experience") || "").trim(),
  };
  if (
    values.p_display_name.length < 2 ||
    values.p_display_name.length > 80 ||
    values.p_bio.length < 10 ||
    values.p_bio.length > 1000 ||
    values.p_expertise.length < 2 ||
    values.p_expertise.length > 500 ||
    values.p_experience.length > 2000
  )
    throw new Error(
      "Check the field lengths and include a short bio and your topics.",
    );
  return values;
}
