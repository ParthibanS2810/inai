import crypto from "node:crypto";
import { getEnv } from "@/lib/env";

export const MAX_WEBHOOK_BODY_BYTES = 4 * 1024 * 1024; // 4 MB

/**
 * Reads a request body up to `maxBytes`, returning null if the payload exceeds the limit.
 */
export async function readCappedBody(
  request: Request,
  maxBytes: number = MAX_WEBHOOK_BODY_BYTES,
): Promise<{ raw: Buffer; text: string } | null> {
  const contentLength = request.headers.get("content-length");
  if (contentLength && Number(contentLength) > maxBytes) {
    return null;
  }

  const arrayBuffer = await request.arrayBuffer();
  if (arrayBuffer.byteLength > maxBytes) {
    return null;
  }

  const raw = Buffer.from(arrayBuffer);
  return { raw, text: raw.toString("utf8") };
}

/**
 * Verifies Meta's `x-hub-signature-256` header (`sha256=<hex>`) using
 * constant-time comparison. Fails closed if `META_APP_SECRET` is unset.
 * Supports comma-separated multi-app secrets.
 */
export function verifyMetaWebhookSignature(
  rawBody: Buffer,
  signatureHeader: string | null,
  secretsOverride?: string,
): boolean {
  const rawSecrets = secretsOverride ?? getEnv().META_APP_SECRET;
  const secrets = rawSecrets
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  if (secrets.length === 0 || !signatureHeader) {
    return false;
  }

  const prefix = "sha256=";
  if (!signatureHeader.startsWith(prefix)) {
    return false;
  }

  const providedHex = signatureHeader.slice(prefix.length).trim();
  if (!/^[0-9a-fA-F]{64}$/.test(providedHex)) {
    return false;
  }
  const providedBuf = Buffer.from(providedHex, "hex");

  return secrets.some((secret) => {
    const expectedBuf = crypto.createHmac("sha256", secret).update(rawBody).digest();
    return (
      expectedBuf.length === providedBuf.length &&
      crypto.timingSafeEqual(expectedBuf, providedBuf)
    );
  });
}
