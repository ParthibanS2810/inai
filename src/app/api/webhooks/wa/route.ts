import { isNotNull, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { channels } from "@/db/schema";
import { decryptSecret, timingSafeEqualText } from "@/lib/crypto";
import { getInboundWebhookQueue } from "@/lib/queue/queues";
import { readCappedBody, verifyMetaWebhookSignature } from "@/lib/whatsapp/signature";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");

  if (mode !== "subscribe" || !token || !challenge) {
    return NextResponse.json({ error: "Invalid verification request" }, { status: 400 });
  }

  const db = getDb();
  const rows = await db
    .select({ encryptedVerifyToken: channels.encryptedVerifyToken })
    .from(channels)
    .where(isNotNull(channels.encryptedVerifyToken));

  const matched = rows.some((row) => {
    if (!row.encryptedVerifyToken) return false;
    try {
      return timingSafeEqualText(decryptSecret(row.encryptedVerifyToken), token);
    } catch {
      return false;
    }
  });

  if (!matched) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  return new NextResponse(challenge, {
    status: 200,
    headers: { "Content-Type": "text/plain" },
  });
}

export async function POST(request: Request) {
  const body = await readCappedBody(request);
  if (!body) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  const signature = request.headers.get("x-hub-signature-256");
  if (!verifyMetaWebhookSignature(body.raw, signature)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(body.text);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  await getInboundWebhookQueue().add("meta-webhook", {
    provider: "meta_cloud",
    payload,
    receivedAt: Date.now(),
  });

  return NextResponse.json({ status: "queued" }, { status: 200 });
}

// Unused import guard for drizzle eq if needed later
void eq;
