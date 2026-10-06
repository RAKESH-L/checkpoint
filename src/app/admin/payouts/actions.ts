"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { payoutConfig, requireFinanceEnvironment } from "@/lib/payouts/config";
import { recordId } from "@/lib/payouts/validation";
import { parseCommission, commissionSummary } from "@/lib/payouts/commission";
import {
  executeCreatorEarning,
  reconcilePayout,
  submitReservedPayout,
} from "@/lib/payouts/service";
import { reconcileCreatorRefunds } from "@/lib/payouts/refunds";
import { createServiceClient } from "@/utils/supabase/service";
import { reconcile } from "@/lib/payments/service";
import type { InternalOrder } from "@/lib/payments/provider";
import type { ActionState } from "@/types/marketplace";

export async function manageCreatorPayout(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  try {
    const environment = requireFinanceEnvironment();
    const operation = form.get("operation");
    const allowed =
      operation === "policy"
        ? ["operation", "mode", "commission", "hold"]
        : ["operation", "id", "reason"];
    for (const key of form.keys())
      if (!key.startsWith("$ACTION_") && !allowed.includes(key))
        throw new Error("Unexpected field");
    if (operation === "policy") {
      const integer = (key: string) => {
        const value = String(form.get(key) ?? "").trim();
        if (value === "") return null;
        if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value)))
          throw new Error("Invalid policy");
        return Number(value);
      };
      const commission = parseCommission(
        form.get("mode"),
        form.get("commission"),
      );
      const hold = integer("hold");
      if (hold !== null && hold > 31536000) throw new Error("Invalid hold");
      const { error } = await supabase.rpc("set_creator_payout_policy_v2", {
        p_mode: commission.mode,
        p_value: commission.value,
        p_hold: hold,
      });
      if (error) throw new Error("Policy unavailable");
      revalidatePath("/admin/payouts");
      revalidatePath("/creator/payouts");
      return {
        success: `Policy saved. ${commissionSummary(commission.mode, commission.value)}`,
      };
    } else {
      const id = recordId(form.get("id"));
      if (operation === "calculate") {
        const { error } = await supabase.rpc("reconcile_creator_calculation", {
          p_earning: id,
          p_reason: String(form.get("reason") || ""),
        });
        if (error) throw new Error("Calculation unavailable");
      } else if (operation === "hold" || operation === "release-hold") {
        const { error } = await supabase.rpc("set_creator_earning_hold", {
          p_earning: id,
          p_hold: operation === "hold",
          p_reason: String(form.get("reason") || ""),
        });
        if (error) throw new Error("Hold unavailable");
      } else if (operation === "execute") {
        payoutConfig();
        const db = createServiceClient();
        const { data: earning, error: earningError } = await db
          .from("creator_earnings")
          .select("order_id")
          .eq("id", id)
          .eq("environment", environment)
          .single();
        if (earningError || !earning) throw new Error("Earning unavailable");
        await refreshOrder(earning.order_id);
        if (!(await executeCreatorEarning(id)))
          return {
            error:
              "No payout initiated. The earning is held or already reserved; inspect its status.",
          };
      } else if (operation === "reconcile") await reconcilePayout(id);
      else if (operation === "submit") {
        payoutConfig();
        const db = createServiceClient();
        const { data: payout, error } = await db
          .from("creator_payouts")
          .select("earning_id")
          .eq("id", id)
          .eq("environment", environment)
          .single();
        if (error || !payout) throw new Error("Payout unavailable");
        const { data: earning, error: earningError } = await db
          .from("creator_earnings")
          .select("order_id")
          .eq("id", payout.earning_id)
          .single();
        if (earningError || !earning) throw new Error("Earning unavailable");
        await refreshOrder(earning.order_id);
        await submitReservedPayout(createServiceClient(), id);
      } else if (operation === "refunds") {
        await refreshOrder(id);
      } else throw new Error("Unknown operation");
    }
    revalidatePath("/admin/payouts");
    revalidatePath("/creator/payouts");
    return {
      success: "Operation recorded. Review the updated financial state.",
    };
  } catch {
    return {
      error:
        "Operation blocked or reconciliation incomplete. Check configuration and the record state. No blind transfer retry was performed.",
    };
  }
}

async function refreshOrder(id: string) {
  const environment = requireFinanceEnvironment();
  const { data, error } = await createServiceClient()
    .from("orders")
    .select("*")
    .eq("id", id)
    .eq("environment", environment)
    .single();
  if (error || !data) throw new Error("Order unavailable");
  await reconcile(data as InternalOrder);
  await reconcileCreatorRefunds(data as InternalOrder);
}
