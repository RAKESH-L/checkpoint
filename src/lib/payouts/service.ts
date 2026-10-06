import "server-only";
import { createHash } from "node:crypto";
import { createServiceClient } from "@/utils/supabase/service";
import { payoutConfig, payoutReconciliationConfig } from "./config";
import {
  cashfreePayoutProvider,
  verifyTransfer,
  type Payout,
  type PayoutProvider,
  type Transfer,
} from "./provider";

type RpcClient = Pick<ReturnType<typeof createServiceClient>, "rpc">;
export async function payoutRpc<T>(
  db: RpcClient,
  name: string,
  args: Record<string, unknown>,
): Promise<T> {
  const { data, error } = await db.rpc(name, args);
  if (error) throw new Error("Financial operation could not be recorded.");
  return data as T;
}
export async function recordTransfer(
  db: RpcClient,
  payout: Payout,
  value: Transfer,
  event?: string,
) {
  verifyTransfer(payout, value);
  return payoutRpc(db, "record_creator_transfer", {
    p_reference: payout.transfer_reference,
    p_provider_id: String(value.cf_transfer_id),
    p_status: value.status,
    p_code: value.status_code,
    p_event:
      event ||
      createHash("sha256")
        .update(
          [
            payout.id,
            value.cf_transfer_id,
            value.status,
            value.status_code,
          ].join(":"),
        )
        .digest("hex"),
  });
}
// A duplicate request cannot reclaim a submitting/unknown payout, including after restart.
export async function submitReservedPayout(
  db: RpcClient,
  id: string,
  provider: PayoutProvider = cashfreePayoutProvider,
) {
  const config = payoutConfig();
  const payout = await payoutRpc<Payout | null>(db, "claim_creator_payout_v2", {
    p_id: id,
    p_environment: config.environment,
  });
  if (!payout) return false;
  try {
    await recordTransfer(db, payout, await provider.transfer(payout));
  } catch {
    await payoutRpc(db, "record_creator_transfer", {
      p_reference: payout.transfer_reference,
      p_provider_id: null,
      p_status: "UNKNOWN",
      p_code: "RECONCILE_REQUIRED",
      p_event: "uncertain:" + payout.id,
    });
  }
  return true;
}
export async function executeCreatorEarning(id: string) {
  const config = payoutConfig();
  const db = createServiceClient();
  const payout = await payoutRpc<Payout | null>(
    db,
    "reserve_creator_payout_v2",
    {
      p_earning: id,
      p_environment: config.environment,
    },
  );
  if (payout) await submitReservedPayout(db, payout.id);
  return !!payout;
}
export async function reconcilePayout(id: string) {
  const config = payoutReconciliationConfig();
  const db = createServiceClient();
  const { data, error } = await db
    .from("creator_payouts")
    .select("*")
    .eq("id", id)
    .eq("environment", config.environment)
    .single();
  if (error || !data) throw new Error("Payout not found.");
  // Read only at the provider; neither not-found nor timeout causes resubmission.
  await recordTransfer(
    db,
    data as Payout,
    await cashfreePayoutProvider.getTransfer(data.transfer_reference),
  );
}
