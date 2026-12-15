import { and, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { contacts, deals } from "@/db/schema";
import { ForbiddenError, requireWorkspaceRole, UnauthorizedError } from "@/lib/workspace";

const createDealSchema = z.object({
  pipelineId: z.string().uuid(),
  stageId: z.string().uuid(),
  title: z.string().trim().min(1).max(160),
  value: z.coerce.number().min(0).max(999_999_999).default(0),
  currency: z.string().trim().min(3).max(6).default("USD"),
  contactId: z.string().uuid().optional().nullable(),
  conversationId: z.string().uuid().optional().nullable(),
  notes: z.string().max(2000).optional().nullable(),
});

export async function GET(request: Request) {
  try {
    const ctx = await requireWorkspaceRole("viewer");
    const { searchParams } = new URL(request.url);
    const pipelineId = searchParams.get("pipelineId");

    const db = getDb();
    const rows = await db
      .select({
        id: deals.id,
        pipelineId: deals.pipelineId,
        stageId: deals.stageId,
        title: deals.title,
        value: deals.value,
        currency: deals.currency,
        status: deals.status,
        notes: deals.notes,
        contactId: deals.contactId,
        conversationId: deals.conversationId,
        contactName: contacts.name,
        contactPhone: contacts.phone,
        closedAt: deals.closedAt,
        createdAt: deals.createdAt,
        updatedAt: deals.updatedAt,
      })
      .from(deals)
      .leftJoin(contacts, eq(deals.contactId, contacts.id))
      .where(
        pipelineId
          ? and(eq(deals.workspaceId, ctx.workspaceId), eq(deals.pipelineId, pipelineId))
          : eq(deals.workspaceId, ctx.workspaceId),
      )
      .orderBy(desc(deals.createdAt))
      .limit(250);

    return NextResponse.json({ deals: rows });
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

export async function POST(request: Request) {
  try {
    const ctx = await requireWorkspaceRole("agent");
    const body = await request.json().catch(() => null);
    const parsed = createDealSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid deal payload", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const db = getDb();
    const [created] = await db
      .insert(deals)
      .values({
        workspaceId: ctx.workspaceId,
        pipelineId: parsed.data.pipelineId,
        stageId: parsed.data.stageId,
        title: parsed.data.title,
        value: parsed.data.value.toFixed(2),
        currency: parsed.data.currency.toUpperCase(),
        contactId: parsed.data.contactId ?? null,
        conversationId: parsed.data.conversationId ?? null,
        notes: parsed.data.notes ?? null,
        assignedToUserId: ctx.userId,
      })
      .returning();

    return NextResponse.json({ deal: created }, { status: 201 });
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
