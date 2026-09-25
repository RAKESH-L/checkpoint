import "server-only";
export class PaymentError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export function paymentJson(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
export function paymentFailure(error: unknown) {
  return paymentJson(
    {
      error:
        error instanceof PaymentError
          ? error.message
          : "Payments are temporarily unavailable. Please try again shortly.",
    },
    error instanceof PaymentError ? error.status : 503,
  );
}
export async function limitedBody(
  request: Request,
  limit = 8192,
): Promise<Buffer> {
  if (Number(request.headers.get("content-length") || 0) > limit)
    throw new PaymentError(413, "Request too large.");
  const reader = request.body?.getReader();
  if (!reader) throw new PaymentError(400, "Request body required.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > limit) {
        await reader.cancel();
        throw new PaymentError(413, "Request too large.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks);
}
export function requireSameOrigin(request: Request, configuredOrigin: string) {
  const origin = request.headers.get("origin");
  if (!origin || origin !== configuredOrigin)
    throw new PaymentError(403, "Checkout must start from this website.");
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    throw new PaymentError(415, "JSON required.");
}
