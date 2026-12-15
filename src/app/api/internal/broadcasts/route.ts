import { and, desc, eq, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { broadcastRecipients, broadcasts, channels, contacts, contactTags } from "@/db/schema";
import { computeBroadcastSchedule, deduplicateRecipients } from "@/lib/broadcasts";
import { getBroadcastQueue } from "@/lib/queue/queues";
import { normalizePhone } from "@/lib/whatsapp/phone";
import { ForbiddenError, requireWorkspaceRole, UnauthorizedError } from "@/lib/workspace";

const createBroadcastSchema = z.object({
  channelId: z.string().uuid(),
  name: z.string().trim().min(1).max(120),
  templateName: z.string().trim().min(1).max(120),
  templateLanguage: z.string().trim().min(2).max(16).default("en_US"),
  audienceMode: z.enum(["all_contacts", "custom_phones", "tag"]).default("all_contacts"),
  phones: z.array(z.string()).max(5000).optional(),
  tagIds: z.array(z.string().uuid()).max(50).optional(),
  scheduledAt: z.string().optional().nullable(),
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

    let schedule;
    try {
      schedule = computeBroadcastSchedule(parsed.data.scheduledAt);
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Invalid schedule time" },
        { status: 400 },
      );
    }

    let recipientRows: Array<{ contactId: string | null; phone: string }> = [];

    if (parsed.data.audienceMode === "all_contacts") {
      const allContacts = await db
        .select({ id: contacts.id, phoneNormalized: contacts.phoneNormalized })
        .from(contacts)
        .where(eq(contacts.workspaceId, ctx.workspaceId))
        .limit(5000);

      recipientRows = deduplicateRecipients(
        allContacts
          .filter((c) => c.phoneNormalized.length > 0)
          .map((c) => ({ contactId: c.id, phone: c.phoneNormalized })),
      );
    } else if (parsed.data.audienceMode === "tag") {
      const tagIds = parsed.data.tagIds ?? [];
      if (tagIds.length === 0) {
        return NextResponse.json(
          { error: "Select at least one tag for tag-based broadcasts" },
          { status: 400 },
        );
      }

      const taggedContacts = await db
        .select({ id: contacts.id, phoneNormalized: contacts.phoneNormalized })
        .from(contactTags)
        .innerJoin(contacts, eq(contactTags.contactId, contacts.id))
        .where(
          and(eq(contacts.workspaceId, ctx.workspaceId), inArray(contactTags.tagId, tagIds)),
        )
        .limit(5000);

      recipientRows = deduplicateRecipients(
        taggedContacts
          .filter((c) => c.phoneNormalized.length > 0)
          .map((c) => ({ contactId: c.id, phone: c.phoneNormalized })),
      );
    } else {
      const rawSeeds = (parsed.data.phones ?? [])
        .map((raw) => normalizePhone(raw))
        .filter((phone): phone is string => Boolean(phone))
        .map((phone) => ({ contactId: null, phone }));
      recipientRows = deduplicateRecipients(rawSeeds);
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
        status: schedule.initialStatus,
        scheduledAt: schedule.scheduledAt,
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

    await getBroadcastQueue().add(
      "deliver-broadcast",
      {
        workspaceId: ctx.workspaceId,
        broadcastId: created.id,
      },
      schedule.delayMs > 0 ? { delay: schedule.delayMs } : undefined,
    );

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
