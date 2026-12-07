import crypto from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { webhookEndpoints } from "@/db/schema";
import { handleInternalApiError, isValidUuid } from "@/lib/api-error";
import { encryptSecret } from "@/lib/crypto";
import { isSafeWebhookUrl } from "@/lib/webhooks/ssrf";
import { requireWorkspaceRole } from "@/lib/workspace";

const createSchema = z.object({
  url: z.string().url(),
  events: z.array(z.string().min(1)).default(["*"]),
});

const toggleSchema = z.object({
  id: z.string().uuid(),
  isActive: z.boolean(),
});

export async function GET() {
  try {
    const ctx = await requireWorkspaceRole("admin");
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
    return handleInternalApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireWorkspaceRole("admin");
    const body = await request.json().catch(() => null);
    const parsed = createSchema.safeParse(body);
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
        createdBy: ctx.userId,
        url: parsed.data.url,
        encryptedSecret: encryptSecret(rawSecret),
        events: parsed.data.events,
      })
      .returning({
        id: webhookEndpoints.id,
        url: webhookEndpoints.url,
        events: webhookEndpoints.events,
        isActive: webhookEndpoints.isActive,
        failureCount: webhookEndpoints.failureCount,
        createdAt: webhookEndpoints.createdAt,
      });

    return NextResponse.json({ webhook: created, signingSecret: rawSecret }, { status: 201 });
  } catch (error) {
    return handleInternalApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const ctx = await requireWorkspaceRole("admin");
    const body = await request.json().catch(() => null);
    const parsed = toggleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid webhook update" }, { status: 400 });
    }

    const db = getDb();
    const [updated] = await db
      .update(webhookEndpoints)
      .set({ isActive: parsed.data.isActive, failureCount: parsed.data.isActive ? 0 : undefined })
      .where(
        and(
          eq(webhookEndpoints.id, parsed.data.id),
          eq(webhookEndpoints.workspaceId, ctx.workspaceId),
        ),
      )
      .returning({
        id: webhookEndpoints.id,
        isActive: webhookEndpoints.isActive,
        failureCount: webhookEndpoints.failureCount,
      });

    if (!updated) {
      return NextResponse.json({ error: "Webhook not found" }, { status: 404 });
    }

    return NextResponse.json({ webhook: updated });
  } catch (error) {
    return handleInternalApiError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const ctx = await requireWorkspaceRole("admin");
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!isValidUuid(id)) {
      return NextResponse.json({ error: "Invalid webhook ID" }, { status: 400 });
    }

    const db = getDb();
    await db
      .delete(webhookEndpoints)
      .where(and(eq(webhookEndpoints.id, id), eq(webhookEndpoints.workspaceId, ctx.workspaceId)));

    return NextResponse.json({ deleted: true });
  } catch (error) {
    return handleInternalApiError(error);
  }
}
