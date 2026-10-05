export const PAYOUT_TERMS_VERSION = "2026-09-28-v1";
export type PayoutMethod = "easy_split" | "pg_payouts";
export function payoutMethod(value: unknown): PayoutMethod {
  if (value !== "easy_split" && value !== "pg_payouts")
    throw new Error("Choose a payout method.");
  return value;
}
export function recordId(value: unknown): string {
  if (
    typeof value !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value,
    )
  )
    throw new Error("Invalid record.");
  return value;
}
export function beneficiaryInput(form: FormData) {
  for (const key of form.keys()) {
    if (
      !key.startsWith("$ACTION_") &&
      !["name", "account", "ifsc"].includes(key)
    )
      throw new Error("Unexpected beneficiary field.");
  }
  const name = String(form.get("name") || "").trim();
  const account = String(form.get("account") || "").trim();
  const ifsc = String(form.get("ifsc") || "")
    .trim()
    .toUpperCase();
  if (
    !/^[A-Za-z ]{2,100}$/.test(name) ||
    !/^[A-Za-z0-9]{4,25}$/.test(account) ||
    !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)
  )
    throw new Error("Check the account holder name, account number and IFSC.");
  return {
    beneficiary_name: name,
    beneficiary_instrument_details: {
      bank_account_number: account,
      bank_ifsc: ifsc,
    },
  };
}
export function minorUnits(value: unknown): number {
  const text = String(value);
  if (!/^\d+(\.\d{1,2})?$/.test(text)) throw new Error("Invalid money amount.");
  const [whole, fraction = ""] = text.split(".");
  const result = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(result) || result < 0)
    throw new Error("Invalid money amount.");
  return result;
}
