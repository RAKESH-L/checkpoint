export type CommissionMode = "fixed" | "percentage";

// Parse decimal text exactly; do not multiply floating-point currency by 100.
export function parseCommission(
  mode: unknown,
  input: unknown,
): { mode: CommissionMode; value: number } {
  if (mode !== "fixed" && mode !== "percentage")
    throw new Error("Choose a commission type");
  if (typeof input !== "string" || !/^\d+(?:\.\d{1,2})?$/.test(input.trim()))
    throw new Error("Enter a non-negative amount with at most two decimals");
  const [whole, fraction = ""] = input.trim().split(".");
  const scaled = BigInt(whole) * BigInt(100) + BigInt(fraction.padEnd(2, "0"));
  if (
    scaled > BigInt(Number.MAX_SAFE_INTEGER) ||
    (mode === "percentage" && scaled > BigInt(10000))
  )
    throw new Error("Commission is out of range");
  return { mode, value: Number(scaled) };
}

export function commissionInput(value: number): string {
  const scaled = BigInt(value);
  const fraction = String(scaled % BigInt(100))
    .padStart(2, "0")
    .replace(/0+$/, "");
  return String(scaled / BigInt(100)) + (fraction ? `.${fraction}` : "");
}

export function commissionSummary(
  mode: CommissionMode | null,
  value: number | null,
) {
  if (mode === null || value === null) return "Commission is not configured.";
  const amount = commissionInput(value);
  return mode === "fixed"
    ? `Fixed ₹${amount} per sale. Creator receives sale amount minus ₹${amount}, never below ₹0.`
    : `${amount}% platform commission. Creator receives ${commissionInput(10000 - value)}%.`;
}
