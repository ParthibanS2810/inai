import { and, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { broadcastRecipients, broadcasts, channels, contacts } from "@/db/schema";
import { getBroadcastQueue } from "@/lib/queue/queues";
import { normalizePhone } from "@/lib/whatsapp/phone";
import { ForbiddenError, requireWorkspaceRole, UnauthorizedError } from "@/lib/workspace";

const createBroadcastSchema = z.object({
  channelId: z.string().uuid(),
  name: z.string().trim().min(1).max(120),
  templateName: z.string().trim().min(1).max(120),
  templateLanguage: z.string().trim().min(2).max(16).default("en_US"),
  audienceMode: z.enum(["all_contacts", "custom_phones"]).default("all_contacts"),
  phones: z.array(z.string()).max(5000).optional(),
});

export async function GET() {
  try {
    const ctx = await requireWorkspaceRole("viewer");
    const db = getDb();

    const rows = await db
      .select()
      .from(broadcasts)
      .where(eq(broadcasts.workspaceId, ctx.workspaceId))
      .orderBy(desc(broadcasts.createdAt))
      .limit(100);

    return NextResponse.json({ broadcasts: rows });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    throw error;
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireWorkspaceRole("agent");
    const body = await request.json().catch(() => null);
    const parsed = createBroadcastSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid broadcast payload", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const db = getDb();
    const [ch] = await db
      .select({ id: channels.id })
      .from(channels)
      .where(
        and(eq(channels.id, parsed.data.channelId), eq(channels.workspaceId, ctx.workspaceId)),
      )
      .limit(1);

    if (!ch) {
      return NextResponse.json({ error: "Channel not found" }, { status: 404 });
    }

    let recipientRows: Array<{ contactId: string | null; phone: string }> = [];

    if (parsed.data.audienceMode === "all_contacts") {
      const allContacts = await db
        .select({ id: contacts.id, phoneNormalized: contacts.phoneNormalized })
        .from(contacts)
        .where(eq(contacts.workspaceId, ctx.workspaceId))
        .limit(5000);

      recipientRows = allContacts
        .filter((c) => c.phoneNormalized.length > 0)
        .map((c) => ({ contactId: c.id, phone: c.phoneNormalized }));
    } else {
      const dedup = new Set<string>();
      for (const raw of parsed.data.phones ?? []) {
        const norm = normalizePhone(raw);
        if (norm) dedup.add(norm);
      }
      recipientRows = Array.from(dedup).map((phone) => ({ contactId: null, phone }));
    }

    if (recipientRows.length === 0) {
      return NextResponse.json({ error: "No valid recipients found" }, { status: 400 });
    }

    const [created] = await db
      .insert(broadcasts)
      .values({
        workspaceId: ctx.workspaceId,
        channelId: ch.id,
        createdBy: ctx.userId,
        name: parsed.data.name,
        templateName: parsed.data.templateName,
        templateLanguage: parsed.data.templateLanguage,
        status: "queued",
        totalRecipients: recipientRows.length,
      })
      .returning();

    await db.insert(broadcastRecipients).values(
      recipientRows.map((r) => ({
        workspaceId: ctx.workspaceId,
        broadcastId: created.id,
        contactId: r.contactId,
        phone: r.phone,
        status: "pending",
      })),
    );

    await getBroadcastQueue().add("deliver-broadcast", {
      workspaceId: ctx.workspaceId,
      broadcastId: created.id,
    });

    return NextResponse.json({ broadcast: created }, { status: 202 });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    throw error;
  }
}
