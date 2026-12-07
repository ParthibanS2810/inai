import { and, desc, eq, ilike, lt, or, type SQL } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { channels, contacts, conversations } from "@/db/schema";
import { handleInternalApiError } from "@/lib/api-error";
import { decodeCursor, encodeCursor } from "@/lib/pagination";
import { requireWorkspaceRole } from "@/lib/workspace";

export async function GET(request: Request) {
  try {
    const ctx = await requireWorkspaceRole("viewer");
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const q = searchParams.get("q")?.trim();
    const limit = Math.min(Math.max(Number(searchParams.get("limit") ?? 30), 1), 100);
    const cursor = decodeCursor(searchParams.get("cursor"));

    const conditions: SQL[] = [eq(conversations.workspaceId, ctx.workspaceId)];

    if (status && ["open", "pending", "closed"].includes(status)) {
      conditions.push(eq(conversations.status, status));
    }
    if (q) {
      const pattern = `%${q}%`;
      conditions.push(
        or(
          ilike(contacts.name, pattern),
          ilike(contacts.phone, pattern),
          ilike(conversations.lastMessageText, pattern),
        )!,
      );
    }
    if (cursor) {
      conditions.push(
        or(
          lt(conversations.updatedAt, cursor.ts),
          and(eq(conversations.updatedAt, cursor.ts), lt(conversations.id, cursor.id)),
        )!,
      );
    }

    const db = getDb();
    const rows = await db
      .select({
        id: conversations.id,
        status: conversations.status,
        unreadCount: conversations.unreadCount,
        assignedToUserId: conversations.assignedToUserId,
        lastMessageText: conversations.lastMessageText,
        lastMessageAt: conversations.lastMessageAt,
        updatedAt: conversations.updatedAt,
        channelId: channels.id,
        channelName: channels.name,
        contactId: contacts.id,
        contactName: contacts.name,
        contactPhone: contacts.phone,
        contactEmail: contacts.email,
      })
      .from(conversations)
      .innerJoin(contacts, eq(conversations.contactId, contacts.id))
      .innerJoin(channels, eq(conversations.channelId, channels.id))
      .where(and(...conditions))
      .orderBy(desc(conversations.updatedAt), desc(conversations.id))
      .limit(limit + 1);

    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;
    const last = items[items.length - 1];
    const nextCursor = hasMore && last ? encodeCursor(last.updatedAt, last.id) : null;

    return NextResponse.json({ conversations: items, nextCursor });
  } catch (error) {
    return handleInternalApiError(error);
  }
}

const createConvSchema = z.object({
  contactId: z.string().uuid(),
  channelId: z.string().uuid().optional(),
});

/**
 * Finds or creates a conversation for a contact on a workspace channel.
 */
export async function POST(request: Request) {
  try {
    const ctx = await requireWorkspaceRole("agent");
    const body = await request.json().catch(() => null);
    const parsed = createConvSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid conversation payload" }, { status: 400 });
    }

    const db = getDb();
    const [contact] = await db
      .select({ id: contacts.id })
      .from(contacts)
      .where(and(eq(contacts.id, parsed.data.contactId), eq(contacts.workspaceId, ctx.workspaceId)))
      .limit(1);

    if (!contact) {
      return NextResponse.json({ error: "Contact not found" }, { status: 404 });
    }

    const [channel] = await db
      .select({ id: channels.id })
      .from(channels)
      .where(
        parsed.data.channelId
          ? and(eq(channels.id, parsed.data.channelId), eq(channels.workspaceId, ctx.workspaceId))
          : eq(channels.workspaceId, ctx.workspaceId),
      )
      .limit(1);

    if (!channel) {
      return NextResponse.json(
        { error: "Connect a WhatsApp channel in Settings first" },
        { status: 400 },
      );
    }

    const [existing] = await db
      .select()
      .from(conversations)
      .where(
        and(
          eq(conversations.workspaceId, ctx.workspaceId),
          eq(conversations.channelId, channel.id),
          eq(conversations.contactId, contact.id),
        ),
      )
      .limit(1);

    if (existing) {
      return NextResponse.json({ conversation: existing });
    }

    const [created] = await db
      .insert(conversations)
      .values({
        workspaceId: ctx.workspaceId,
        channelId: channel.id,
        contactId: contact.id,
      })
      .returning();

    return NextResponse.json({ conversation: created }, { status: 201 });
  } catch (error) {
    return handleInternalApiError(error);
  }
}
