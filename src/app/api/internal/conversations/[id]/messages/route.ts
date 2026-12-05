import { and, desc, eq, lt, or, type SQL } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { messages } from "@/db/schema";
import { decodeCursor, encodeCursor } from "@/lib/pagination";
import { ForbiddenError, requireWorkspaceRole, UnauthorizedError } from "@/lib/workspace";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireWorkspaceRole("viewer");
    const { id: conversationId } = await context.params;
    const { searchParams } = new URL(request.url);
    const limit = Math.min(Math.max(Number(searchParams.get("limit") ?? 50), 1), 100);
    const cursor = decodeCursor(searchParams.get("cursor"));

    const conditions: SQL[] = [
      eq(messages.workspaceId, ctx.workspaceId),
      eq(messages.conversationId, conversationId),
    ];

    if (cursor) {
      conditions.push(
        or(
          lt(messages.createdAt, cursor.ts),
          and(eq(messages.createdAt, cursor.ts), lt(messages.id, cursor.id)),
        )!,
      );
    }

    const db = getDb();
    const rows = await db
      .select()
      .from(messages)
      .where(and(...conditions))
      .orderBy(desc(messages.createdAt), desc(messages.id))
      .limit(limit + 1);

    const hasMore = rows.length > limit;
    const slice = hasMore ? rows.slice(0, limit) : rows;
    const oldest = slice[slice.length - 1];
    const nextCursor = hasMore && oldest ? encodeCursor(oldest.createdAt, oldest.id) : null;

    // Return in chronological order for chat rendering
    return NextResponse.json({
      messages: slice.reverse(),
      nextCursor,
    });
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
