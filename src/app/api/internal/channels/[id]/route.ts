import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { channels } from "@/db/schema";
import { ForbiddenError, requireWorkspaceRole, UnauthorizedError } from "@/lib/workspace";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireWorkspaceRole("admin");
    const { id } = await context.params;
    const db = getDb();

    const deleted = await db
      .delete(channels)
      .where(and(eq(channels.id, id), eq(channels.workspaceId, ctx.workspaceId)))
      .returning({ id: channels.id });

    if (deleted.length === 0) {
      return NextResponse.json({ error: "Channel not found" }, { status: 404 });
    }

    return NextResponse.json({ deleted: true, id });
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
