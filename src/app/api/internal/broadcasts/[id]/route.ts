import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { broadcastRecipients, broadcasts } from "@/db/schema";
import { ForbiddenError, requireWorkspaceRole, UnauthorizedError } from "@/lib/workspace";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireWorkspaceRole("viewer");
    const { id } = await context.params;
    const db = getDb();

    const [campaign] = await db
      .select()
      .from(broadcasts)
      .where(and(eq(broadcasts.id, id), eq(broadcasts.workspaceId, ctx.workspaceId)))
      .limit(1);

    if (!campaign) {
      return NextResponse.json({ error: "Broadcast not found" }, { status: 404 });
    }

    const recipients = await db
      .select()
      .from(broadcastRecipients)
      .where(eq(broadcastRecipients.broadcastId, campaign.id))
      .limit(200);

    return NextResponse.json({ broadcast: campaign, recipients });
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
