import crypto from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { webhookEndpoints } from "@/db/schema";
import { ApiAuthError, requireApiKey } from "@/lib/api-keys";
import { encryptSecret } from "@/lib/crypto";
import { isSafeWebhookUrl } from "@/lib/webhooks/ssrf";

const createWebhookSchema = z.object({
  url: z.string().url(),
  events: z.array(z.string().min(1)).default(["*"]),
});

export async function GET(request: Request) {
  try {
    const ctx = await requireApiKey(request, "webhooks:manage");
    const db = getDb();

    const rows = await db
      .select({
        id: webhookEndpoints.id,
        url: webhookEndpoints.url,
        events: webhookEndpoints.events,
        isActive: webhookEndpoints.isActive,
        failureCount: webhookEndpoints.failureCount,
        lastDeliveryAt: webhookEndpoints.lastDeliveryAt,
        createdAt: webhookEndpoints.createdAt,
      })
      .from(webhookEndpoints)
      .where(eq(webhookEndpoints.workspaceId, ctx.workspaceId))
      .orderBy(desc(webhookEndpoints.createdAt));

    return NextResponse.json({ webhooks: rows });
  } catch (error) {
    if (error instanceof ApiAuthError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    throw error;
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireApiKey(request, "webhooks:manage");
    const body = await request.json().catch(() => null);
    const parsed = createWebhookSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid webhook payload" }, { status: 400 });
    }

    if (!isSafeWebhookUrl(parsed.data.url)) {
      return NextResponse.json(
        { error: "Webhook URL must be a public HTTPS endpoint" },
        { status: 400 },
      );
    }

    const rawSecret = `whsec_${crypto.randomBytes(24).toString("hex")}`;
    const db = getDb();
    const [created] = await db
      .insert(webhookEndpoints)
      .values({
        workspaceId: ctx.workspaceId,
        url: parsed.data.url,
        encryptedSecret: encryptSecret(rawSecret),
        events: parsed.data.events,
      })
      .returning({
        id: webhookEndpoints.id,
        url: webhookEndpoints.url,
        events: webhookEndpoints.events,
        isActive: webhookEndpoints.isActive,
        createdAt: webhookEndpoints.createdAt,
      });

    return NextResponse.json({ webhook: created, signingSecret: rawSecret }, { status: 201 });
  } catch (error) {
    if (error instanceof ApiAuthError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    throw error;
  }
}
