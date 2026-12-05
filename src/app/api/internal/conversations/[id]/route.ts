import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { conversations } from "@/db/schema";
import { publishWorkspaceEvent } from "@/lib/realtime/publish";
import { ForbiddenError, requireWorkspaceRole, UnauthorizedError } from "@/lib/workspace";

const patchSchema = z.object({
  status: z.enum(["open", "pending", "closed"]).optional(),
  assignedToUserId: z.string().nullable().optional(),
  markRead: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireWorkspaceRole("agent");
    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = patchSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid update payload" }, { status: 400 });
    }

    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (parsed.data.status !== undefined) {
      updates.status = parsed.data.status;
      updates.closedAt = parsed.data.status === "closed" ? new Date() : null;
    }
    if (parsed.data.assignedToUserId !== undefined) {
      updates.assignedToUserId = parsed.data.assignedToUserId;
    }
    if (parsed.data.markRead) {
      updates.unreadCount = 0;
    }

    const db = getDb();
    const [updated] = await db
      .update(conversations)
      .set(updates)
      .where(and(eq(conversations.id, id), eq(conversations.workspaceId, ctx.workspaceId)))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
    }

    await publishWorkspaceEvent(ctx.workspaceId, {
      type: "conversation.updated",
      conversationId: id,
    });

    return NextResponse.json({ conversation: updated });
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
