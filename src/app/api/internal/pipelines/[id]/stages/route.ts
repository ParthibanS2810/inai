import { and, asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { pipelines, pipelineStages } from "@/db/schema";
import { handleInternalApiError, isValidUuid } from "@/lib/api-error";
import { requireWorkspaceRole } from "@/lib/workspace";

const createStageSchema = z.object({
  name: z.string().trim().min(1).max(60),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .default("#10b981"),
});

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requireWorkspaceRole("admin");
    const { id: pipelineId } = await context.params;
    if (!isValidUuid(pipelineId)) {
      return NextResponse.json({ error: "Invalid pipeline ID" }, { status: 400 });
    }

    const body = await request.json().catch(() => null);
    const parsed = createStageSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid stage payload" }, { status: 400 });
    }

    const db = getDb();
    const [pipeline] = await db
      .select({ id: pipelines.id })
      .from(pipelines)
      .where(and(eq(pipelines.id, pipelineId), eq(pipelines.workspaceId, ctx.workspaceId)))
      .limit(1);

    if (!pipeline) {
      return NextResponse.json({ error: "Pipeline not found" }, { status: 404 });
    }

    const existingStages = await db
      .select({ position: pipelineStages.position })
      .from(pipelineStages)
      .where(eq(pipelineStages.pipelineId, pipelineId))
      .orderBy(asc(pipelineStages.position));

    const nextPosition =
      existingStages.length > 0 ? existingStages[existingStages.length - 1].position + 1 : 0;

    const [created] = await db
      .insert(pipelineStages)
      .values({
        workspaceId: ctx.workspaceId,
        pipelineId,
        name: parsed.data.name,
        color: parsed.data.color,
        position: nextPosition,
      })
      .returning();

    return NextResponse.json({ stage: created }, { status: 201 });
  } catch (error) {
    return handleInternalApiError(error);
  }
}
