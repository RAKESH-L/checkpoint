import "server-only";
import { cache } from "react";
import { getViewer, requireAdmin } from "@/lib/auth";
import { createClient } from "@/utils/supabase/server";
import { createServiceClient } from "@/utils/supabase/service";
import type { Note } from "@/types/marketplace";
import { paymentConfigStatus, paymentEnvironment } from "./config";
import type { CheckoutContext } from "./validation";
export const paymentReadiness = cache(async () => {
  const status = paymentConfigStatus();
  if (!status.enabled) return { ...status, ready: false };
  const { error } = await createServiceClient()
    .from("orders")
    .select("id", { head: true, count: "exact" })
    .limit(1);
  return { ...status, ready: !error };
});
export async function checkoutContext(
  noteSlug: string,
  note: Pick<Note, "title" | "price"> &
    Partial<Pick<Note, "original_price" | "discounted_price">>,
): Promise<CheckoutContext> {
  const [status, viewer] = await Promise.all([paymentReadiness(), getViewer()]);
  let purchased = false;
  if (viewer && status.mode) {
    const db = await createClient();
    const { data } = await db
      .from("purchases")
      .select("id")
      .eq("user_id", viewer.user.id)
      .eq("note_slug", noteSlug)
      .eq("environment", status.mode)
      .maybeSingle();
    purchased = !!data;
  }
  return {
    enabled: status.ready,
    mode: status.mode,
    signedIn: !!viewer,
    purchased,
    noteSlug,
      noteTitle: note.title,
      originalPrice: note.original_price ?? note.price,
      discountedPrice: note.discounted_price ?? note.price,
  };
}
export type RevenueReport = {
  revenue: number;
  paid: number;
  pending: number;
  failed: number;
  customers: number;
  average: number;
  products: number;
  notes: {
    note_slug: string;
    title: string;
    quantity: number;
    revenue: number;
  }[];
  daily: { day: string; revenue: number }[];
};
export const adminPaymentReport = cache(async () => {
  const { supabase } = await requireAdmin();
  const mode = paymentEnvironment();
  if (!mode) return { mode, report: null };
  const { data, error } = await supabase.rpc("payment_admin_report", {
    p_environment: mode,
  });
  return { mode, report: error ? null : (data as RevenueReport) };
});
