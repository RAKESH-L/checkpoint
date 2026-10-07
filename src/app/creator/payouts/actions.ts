"use server";
import { revalidatePath } from "next/cache";
import { requireCreator } from "@/lib/creators";
import { createServiceClient } from "@/utils/supabase/service";
import { payoutReconciliationConfig } from "@/lib/payouts/config";
import {
  beneficiaryInput,
  payoutMethod,
  PAYOUT_TERMS_VERSION,
} from "@/lib/payouts/validation";
import { cashfreePayoutProvider } from "@/lib/payouts/provider";
import { payoutRpc } from "@/lib/payouts/service";
import type { ActionState } from "@/types/marketplace";

export async function savePayoutMethod(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { supabase } = await requireCreator();
  try {
    for (const key of form.keys())
      if (
        !key.startsWith("$ACTION_") &&
        !["method", "accept", "version"].includes(key)
      )
        throw new Error("Unexpected field");
    if (
      form.get("accept") !== "on" ||
      form.get("version") !== PAYOUT_TERMS_VERSION
    )
      return { error: "Accept the current terms for your selected method." };
    const { error } = await supabase.rpc("save_payout_method", {
      p_method: payoutMethod(form.get("method")),
      p_version: PAYOUT_TERMS_VERSION,
      p_accept: true,
    });
    if (error) throw new Error("Unavailable");
    revalidatePath("/creator/payouts");
    return {
      success:
        "Preference and terms saved. Existing transfers keep their original destination and method.",
    };
  } catch {
    return {
      error:
        "Could not save payout preference. Check your creator status and try again.",
    };
  }
}
export async function onboardBeneficiary(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { user } = await requireCreator();
  try {
    const config = payoutReconciliationConfig();
    const input = beneficiaryInput(form);
    const db = createServiceClient();
    const b = await payoutRpc<{
      id: string;
      provider_id: string;
      environment: string;
    }>(db, "begin_creator_beneficiary_v2", {
      p_creator: user.id,
      p_environment: config.environment,
      p_last_four:
        input.beneficiary_instrument_details.bank_account_number.slice(-4),
    });
    if (b.environment !== config.environment)
      throw new Error("Beneficiary environment mismatch");
    try {
      const result = await cashfreePayoutProvider.createBeneficiary({
        beneficiary_id: b.provider_id,
        ...input,
      });
      if (result.beneficiary_id !== b.provider_id)
        throw new Error("Beneficiary mismatch");
      await payoutRpc(db, "record_creator_beneficiary", {
        p_id: b.id,
        p_status: result.beneficiary_status,
      });
    } catch {
      await payoutRpc(db, "record_creator_beneficiary", {
        p_id: b.id,
        p_status: "UNKNOWN",
      });
      return {
        error:
          "Beneficiary setup needs reconciliation. Use Check verification before submitting again.",
      };
    }
    revalidatePath("/creator/payouts");
    return {
      success:
        "Beneficiary submitted. Payouts require Cashfree to report VERIFIED.",
    };
  } catch {
    return {
      error:
        "Setup is unavailable. Check payout configuration, terms, or pending beneficiary/transfer reconciliation.",
    };
  }
}
export async function refreshBeneficiary(): Promise<ActionState> {
  const { user } = await requireCreator();
  try {
    const config = payoutReconciliationConfig();
    const db = createServiceClient();
    const { data, error } = await db
      .from("creator_beneficiaries")
      .select("id,provider_id")
      .eq("creator_id", user.id)
      .eq("environment", config.environment)
      .order("created_at", { ascending: false })
      .limit(1)
      .single();
    if (error || !data) throw new Error("Beneficiary unavailable");
    const result = await cashfreePayoutProvider.getBeneficiary(
      data.provider_id,
    );
    if (result.beneficiary_id !== data.provider_id)
      throw new Error("Beneficiary mismatch");
    await payoutRpc(db, "record_creator_beneficiary", {
      p_id: data.id,
      p_status: result.beneficiary_status,
    });
    revalidatePath("/creator/payouts");
    return { success: "Verification status refreshed." };
  } catch {
    return {
      error:
        "Verification could not be confirmed. No beneficiary was recreated.",
    };
  }
}
