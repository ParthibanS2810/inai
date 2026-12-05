import crypto from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { webhookEndpoints } from "@/db/schema";
import { decryptSecret } from "@/lib/crypto";
import { getWebhookDeliveryQueue, type WebhookDeliveryJobData } from "@/lib/queue/queues";
import { isSafeWebhookUrl } from "./ssrf";

const MAX_CONSECUTIVE_FAILURES = 15;
const DELIVERY_TIMEOUT_MS = 5000;

export function signWebhookPayload(secret: string, timestampSec: number, rawBody: string): string {
  const mac = crypto
    .createHmac("sha256", secret)
    .update(`${timestampSec}.${rawBody}`, "utf8")
    .digest("hex");
  return `t=${timestampSec},v1=${mac}`;
}

export async function enqueueWorkspaceWebhooks(
  workspaceId: string,
  event: string,
  payload: Record<string, unknown>,
): Promise<void> {
  const db = getDb();
  const endpoints = await db
    .select({ id: webhookEndpoints.id, events: webhookEndpoints.events })
    .from(webhookEndpoints)
    .where(
      and(eq(webhookEndpoints.workspaceId, workspaceId), eq(webhookEndpoints.isActive, true)),
    );

  const matching = endpoints.filter(
    (ep) => ep.events.length === 0 || ep.events.includes(event) || ep.events.includes("*"),
  );

  for (const ep of matching) {
    await getWebhookDeliveryQueue().add("deliver-webhook", {
      workspaceId,
      endpointId: ep.id,
      event,
      payload,
    });
  }
}

export async function processWebhookDelivery(data: WebhookDeliveryJobData): Promise<void> {
  const db = getDb();
  const [endpoint] = await db
    .select()
    .from(webhookEndpoints)
    .where(
      and(
        eq(webhookEndpoints.id, data.endpointId),
        eq(webhookEndpoints.workspaceId, data.workspaceId),
        eq(webhookEndpoints.isActive, true),
      ),
    )
    .limit(1);

  if (!endpoint) return;
  if (!isSafeWebhookUrl(endpoint.url)) {
    await recordFailure(endpoint.id);
    return;
  }

  const secret = decryptSecret(endpoint.encryptedSecret);
  const rawBody = JSON.stringify({
    event: data.event,
    workspaceId: data.workspaceId,
    data: data.payload,
  });
  const ts = Math.floor(Date.now() / 1000);
  const signature = signWebhookPayload(secret, ts, rawBody);

  try {
    const res = await fetch(endpoint.url, {
      method: "POST",
      redirect: "manual",
      signal: AbortSignal.timeout(DELIVERY_TIMEOUT_MS),
      headers: {
        "Content-Type": "application/json",
        "X-Inai-Event": data.event,
        "X-Inai-Signature": signature,
      },
      body: rawBody,
    });

    if (res.ok) {
      await db
        .update(webhookEndpoints)
        .set({ failureCount: 0, lastDeliveryAt: new Date() })
        .where(eq(webhookEndpoints.id, endpoint.id));
      return;
    }

    await recordFailure(endpoint.id);
    if (res.status >= 500 || res.status === 429) {
      throw new Error(`Webhook endpoint returned ${res.status}`);
    }
  } catch (err) {
    await recordFailure(endpoint.id);
    throw err;
  }
}

async function recordFailure(endpointId: string) {
  const db = getDb();
  await db
    .update(webhookEndpoints)
    .set({
      failureCount: sql`${webhookEndpoints.failureCount} + 1`,
      isActive: sql`CASE WHEN ${webhookEndpoints.failureCount} + 1 >= ${MAX_CONSECUTIVE_FAILURES} THEN false ELSE ${webhookEndpoints.isActive} END`,
    })
    .where(eq(webhookEndpoints.id, endpointId));
}
