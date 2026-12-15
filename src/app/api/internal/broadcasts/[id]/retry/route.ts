import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { broadcastRecipients, broadcasts } from "@/db/schema";
import { handleInternalApiError, isValidUuid } from "@/lib/api-error";
import { getBroadcastQueue } from "@/lib/queue/queues";
import { publishWorkspaceEvent } from "@/lib/realtime/publish";
import { requireWorkspaceRole } from "@/lib/workspace";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireWorkspaceRole("agent");
    const { id } = await context.params;
    if (!isValidUuid(id)) {
      return NextResponse.json({ error: "Invalid broadcast ID" }, { status: 400 });
    }

    const db = getDb();
    const [campaign] = await db
      .select()
      .from(broadcasts)
      .where(and(eq(broadcasts.id, id), eq(broadcasts.workspaceId, ctx.workspaceId)))
      .limit(1);

    if (!campaign) {
      return NextResponse.json({ error: "Broadcast not found" }, { status: 404 });
    }

    const resetRows = await db
      .update(broadcastRecipients)
      .set({ status: "pending", errorMessage: null })
      .where(
        and(
          eq(broadcastRecipients.broadcastId, campaign.id),
          eq(broadcastRecipients.workspaceId, ctx.workspaceId),
          eq(broadcastRecipients.status, "failed"),
        ),
      )
      .returning({ id: broadcastRecipients.id });

    if (resetRows.length === 0) {
      return NextResponse.json(
        { error: "No failed recipients to retry" },
        { status: 400 },
      );
    }

    const [updated] = await db
      .update(broadcasts)
      .set({
        status: "queued",
        failedCount: 0,
        completedAt: null,
      })
      .where(eq(broadcasts.id, campaign.id))
      .returning();

    await getBroadcastQueue().add("deliver-broadcast", {
      workspaceId: ctx.workspaceId,
      broadcastId: campaign.id,
    });

    await publishWorkspaceEvent(ctx.workspaceId, {
      type: "broadcast.progress",
      broadcastId: campaign.id,
      status: "queued",
      sentCount: updated.sentCount,
      failedCount: 0,
    });

    return NextResponse.json({ broadcast: updated, retriedCount: resetRows.length }, { status: 202 });
  } catch (error) {
    return handleInternalApiError(error);
  }
}
