import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { deals } from "@/db/schema";
import { ForbiddenError, requireWorkspaceRole, UnauthorizedError } from "@/lib/workspace";

const patchDealSchema = z.object({
  stageId: z.string().uuid().optional(),
  status: z.enum(["open", "won", "lost"]).optional(),
  title: z.string().trim().min(1).max(160).optional(),
  value: z.coerce.number().min(0).max(999_999_999).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireWorkspaceRole("agent");
    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = patchDealSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid deal update" }, { status: 400 });
    }

    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (parsed.data.stageId !== undefined) updates.stageId = parsed.data.stageId;
    if (parsed.data.title !== undefined) updates.title = parsed.data.title;
    if (parsed.data.value !== undefined) updates.value = parsed.data.value.toFixed(2);
    if (parsed.data.status !== undefined) {
      updates.status = parsed.data.status;
      updates.closedAt = parsed.data.status === "open" ? null : new Date();
    }

    const db = getDb();
    const [updated] = await db
      .update(deals)
      .set(updates)
      .where(and(eq(deals.id, id), eq(deals.workspaceId, ctx.workspaceId)))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "Deal not found" }, { status: 404 });
    }

    return NextResponse.json({ deal: updated });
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

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireWorkspaceRole("agent");
    const { id } = await context.params;
    const db = getDb();

    const deleted = await db
      .delete(deals)
      .where(and(eq(deals.id, id), eq(deals.workspaceId, ctx.workspaceId)))
      .returning({ id: deals.id });

    if (deleted.length === 0) {
      return NextResponse.json({ error: "Deal not found" }, { status: 404 });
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
