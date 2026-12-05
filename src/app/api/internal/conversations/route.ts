import { and, desc, eq, ilike, lt, or, type SQL } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { channels, contacts, conversations } from "@/db/schema";
import { decodeCursor, encodeCursor } from "@/lib/pagination";
import { ForbiddenError, requireWorkspaceRole, UnauthorizedError } from "@/lib/workspace";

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
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    throw error;
  }
}
