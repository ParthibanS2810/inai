import { and, desc, eq, lt, or, type SQL } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { contacts, conversations } from "@/db/schema";
import { ApiAuthError, requireApiKey } from "@/lib/api-keys";
import { decodeCursor, encodeCursor } from "@/lib/pagination";

export async function GET(request: Request) {
  try {
    const ctx = await requireApiKey(request, "conversations:read");
    const { searchParams } = new URL(request.url);
    const limit = Math.min(Math.max(Number(searchParams.get("limit") ?? 30), 1), 100);
    const cursor = decodeCursor(searchParams.get("cursor"));

    const conditions: SQL[] = [eq(conversations.workspaceId, ctx.workspaceId)];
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
        lastMessageText: conversations.lastMessageText,
        lastMessageAt: conversations.lastMessageAt,
        updatedAt: conversations.updatedAt,
        contactId: contacts.id,
        contactName: contacts.name,
        contactPhone: contacts.phone,
      })
      .from(conversations)
      .innerJoin(contacts, eq(conversations.contactId, contacts.id))
      .where(and(...conditions))
      .orderBy(desc(conversations.updatedAt), desc(conversations.id))
      .limit(limit + 1);

    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;
    const last = items[items.length - 1];
    const nextCursor = hasMore && last ? encodeCursor(last.updatedAt, last.id) : null;

    return NextResponse.json({ conversations: items, nextCursor });
  } catch (error) {
    if (error instanceof ApiAuthError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    throw error;
  }
}
