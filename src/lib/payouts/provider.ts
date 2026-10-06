import "server-only";
import { constants, publicEncrypt } from "node:crypto";
import { payoutConfig, payoutReconciliationConfig } from "./config";
import { minorUnits } from "./validation";

export type Payout = {
  id: string;
  earning_id: string;
  creator_id: string;
  environment: string;
  transfer_reference: string;
  beneficiary_reference: string;
  amount_minor: number | string;
  status: string;
  provider_transfer_id: string | null;
};
export type Transfer = {
  transfer_id: string;
  cf_transfer_id: string;
  status: string;
  status_code: string;
  transfer_amount: number;
  beneficiary_details: { beneficiary_id: string };
};
export type Beneficiary = {
  beneficiary_id: string;
  beneficiary_status: string;
};
export interface PayoutProvider {
  createBeneficiary(body: unknown): Promise<Beneficiary>;
  getBeneficiary(id: string): Promise<Beneficiary>;
  transfer(payout: Payout): Promise<Transfer>;
  getTransfer(reference: string): Promise<Transfer>;
}

async function request<T>(path: string, body?: unknown): Promise<T> {
  // Beneficiary setup and status queries do not move money.
  const config = payoutReconciliationConfig();
  const signature = config.publicKey
    ? publicEncrypt(
        {
          key: config.publicKey.replace(/\\n/g, "\n"),
          padding: constants.RSA_PKCS1_OAEP_PADDING,
          oaepHash: "sha1",
        },
        Buffer.from(`${config.clientId}.${Math.floor(Date.now() / 1000)}`),
      ).toString("base64")
    : null;
  const response = await fetch(config.baseUrl + path, {
    method: body ? "POST" : "GET",
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(12000),
    headers: {
      "Content-Type": "application/json",
      "x-api-version": config.apiVersion,
      "x-client-id": config.clientId,
      "x-client-secret": config.clientSecret,
      ...(signature ? { "x-cf-signature": signature } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  // No response body, bank details or credentials enter logs/errors.
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error("Provider reconciliation required.");
  }
  return (await response.json()) as T;
}
export const cashfreePayoutProvider: PayoutProvider = {
  createBeneficiary: (body) => request("/beneficiary", body),
  getBeneficiary: (id) =>
    request("/beneficiary?beneficiary_id=" + encodeURIComponent(id)),
  transfer: (payout) => {
    const config = payoutConfig(); // Mandatory even when the transfer client is called directly.
    const minor = Number(payout.amount_minor);
    if (
      payout.environment !== config.environment ||
      !Number.isSafeInteger(minor) ||
      minor < 100
    )
      throw new Error("Invalid payout.");
    return request("/transfers", {
      transfer_id: payout.transfer_reference,
      transfer_amount: minor / 100,
      transfer_currency: "INR",
      transfer_mode: "banktransfer",
      beneficiary_details: { beneficiary_id: payout.beneficiary_reference },
    });
  },
  getTransfer: (id) =>
    request("/transfers?transfer_id=" + encodeURIComponent(id)),
};
export function verifyTransfer(payout: Payout, value: Transfer) {
  if (
    !value ||
    value.transfer_id !== payout.transfer_reference ||
    value.beneficiary_details?.beneficiary_id !==
      payout.beneficiary_reference ||
    minorUnits(value.transfer_amount) !== Number(payout.amount_minor) ||
    !value.cf_transfer_id ||
    !/^[A-Za-z0-9_-]{1,100}$/.test(String(value.cf_transfer_id)) ||
    (payout.provider_transfer_id &&
      String(value.cf_transfer_id) !== payout.provider_transfer_id) ||
    typeof value.status !== "string" ||
    !/^[A-Z_]{1,80}$/.test(value.status) ||
    typeof value.status_code !== "string" ||
    !/^[A-Z0-9_]{1,100}$/.test(value.status_code)
  )
    throw new Error("Transfer verification mismatch.");
  return value;
}
