import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { contacts, deals, pipelineStages } from "@/db/schema";
import { handleInternalApiError, isValidUuid } from "@/lib/api-error";
import { requireWorkspaceRole } from "@/lib/workspace";

const patchDealSchema = z.object({
  stageId: z.string().uuid().optional(),
  status: z.enum(["open", "won", "lost"]).optional(),
  title: z.string().trim().min(1).max(160).optional(),
  value: z.coerce.number().min(0).max(999_999_999).optional(),
  currency: z.string().trim().min(3).max(6).optional(),
  notes: z.string().max(2000).nullable().optional(),
  contactId: z.string().uuid().nullable().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireWorkspaceRole("agent");
    const { id } = await context.params;
    if (!isValidUuid(id)) {
      return NextResponse.json({ error: "Invalid deal ID" }, { status: 400 });
    }

    const body = await request.json().catch(() => null);
    const parsed = patchDealSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid deal update" }, { status: 400 });
    }

    const db = getDb();

    if (parsed.data.stageId !== undefined) {
      const [stage] = await db
        .select({ id: pipelineStages.id })
        .from(pipelineStages)
        .where(
          and(
            eq(pipelineStages.id, parsed.data.stageId),
            eq(pipelineStages.workspaceId, ctx.workspaceId),
          ),
        )
        .limit(1);
      if (!stage) {
        return NextResponse.json({ error: "Stage not found" }, { status: 404 });
      }
    }

    if (parsed.data.contactId) {
      const [contact] = await db
        .select({ id: contacts.id })
        .from(contacts)
        .where(
          and(
            eq(contacts.id, parsed.data.contactId),
            eq(contacts.workspaceId, ctx.workspaceId),
          ),
        )
        .limit(1);
      if (!contact) {
        return NextResponse.json({ error: "Contact not found" }, { status: 404 });
      }
    }

    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (parsed.data.stageId !== undefined) updates.stageId = parsed.data.stageId;
    if (parsed.data.title !== undefined) updates.title = parsed.data.title;
    if (parsed.data.value !== undefined) updates.value = parsed.data.value.toFixed(2);
    if (parsed.data.currency !== undefined) updates.currency = parsed.data.currency.toUpperCase();
    if (parsed.data.notes !== undefined) updates.notes = parsed.data.notes;
    if (parsed.data.contactId !== undefined) updates.contactId = parsed.data.contactId;
    if (parsed.data.status !== undefined) {
      updates.status = parsed.data.status;
      updates.closedAt = parsed.data.status === "open" ? null : new Date();
    }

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
    return handleInternalApiError(error);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireWorkspaceRole("agent");
    const { id } = await context.params;
    if (!isValidUuid(id)) {
      return NextResponse.json({ error: "Invalid deal ID" }, { status: 400 });
    }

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
    return handleInternalApiError(error);
  }
}
