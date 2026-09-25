import { getViewer } from "@/lib/auth";
import { paymentEnvironment } from "@/lib/payments/config";
import { validSlug } from "@/lib/payments/validation";
import { PaymentError, paymentFailure } from "@/lib/payments/http";
import { createServiceClient } from "@/utils/supabase/service";
import { buckets } from "@/lib/storage";
export const runtime = "nodejs";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ note: string }> },
) {
  try {
    const viewer = await getViewer();
    if (!viewer) throw new PaymentError(401, "Sign in to open your PDF.");
    const { note } = await params;
    if (!validSlug(note)) throw new PaymentError(404, "PDF not found.");
    const environment = paymentEnvironment();
    if (!environment)
      throw new PaymentError(503, "Your library is temporarily unavailable.");
    const db = createServiceClient();
    if (!viewer.isAdmin) {
      const { data, error } = await db
        .from("purchases")
        .select("id,orders!inner(status)")
        .eq("user_id", viewer.user.id)
        .eq("note_slug", note)
        .eq("environment", environment)
        .eq("orders.status", "paid")
        .maybeSingle();
      if (error) throw new Error("Entitlement lookup failed");
      if (!data)
        throw new PaymentError(403, "Purchase these notes to access the PDF.");
    }
    const { data, error } = await db
      .from("notes")
      .select("pdf_path")
      .eq("slug", note)
      .maybeSingle();
    if (error)
      throw new PaymentError(
        503,
        "PDF access is temporarily unavailable. Please contact support.",
      );
    if (!data?.pdf_path)
      throw new PaymentError(404, "PDF unavailable. Please contact support.");
    const { data: signed, error: signError } = await db.storage
      .from(buckets.pdf)
      .createSignedUrl(data.pdf_path, 180, {
        download: new URL(request.url).searchParams.get("download") === "1",
      });
    if (signError || !signed?.signedUrl) throw new Error("Unable to open PDF");
    return new Response(null, {
      status: 302,
      headers: {
        Location: signed.signedUrl,
        "Cache-Control": "private, no-store",
        "Referrer-Policy": "no-referrer",
      },
    });
  } catch (error) {
    return paymentFailure(error);
  }
}
