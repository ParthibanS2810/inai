import { asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { pipelines, pipelineStages } from "@/db/schema";
import { ForbiddenError, requireWorkspaceRole, UnauthorizedError } from "@/lib/workspace";

const createPipelineSchema = z.object({
  name: z.string().trim().min(1).max(80),
  stages: z.array(z.string().trim().min(1).max(60)).min(1).max(12).optional(),
});

const DEFAULT_STAGES = [
  { name: "New Lead", color: "#64748b" },
  { name: "Qualified", color: "#0284c7" },
  { name: "Proposal", color: "#d97706" },
  { name: "Won", color: "#10b981" },
];

export async function GET() {
  try {
    const ctx = await requireWorkspaceRole("viewer");
    const db = getDb();

    let pipelineRows = await db
      .select()
      .from(pipelines)
      .where(eq(pipelines.workspaceId, ctx.workspaceId))
      .orderBy(asc(pipelines.createdAt));

    if (pipelineRows.length === 0) {
      const [created] = await db
        .insert(pipelines)
        .values({
          workspaceId: ctx.workspaceId,
          name: "Sales Pipeline",
          createdBy: ctx.userId,
        })
        .returning();

      await db.insert(pipelineStages).values(
        DEFAULT_STAGES.map((st, idx) => ({
          workspaceId: ctx.workspaceId,
          pipelineId: created.id,
          name: st.name,
          position: idx,
          color: st.color,
        })),
      );

      pipelineRows = [created];
    }

    const stages = await db
      .select()
      .from(pipelineStages)
      .where(eq(pipelineStages.workspaceId, ctx.workspaceId))
      .orderBy(asc(pipelineStages.position));

    return NextResponse.json({ pipelines: pipelineRows, stages });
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
    const ctx = await requireWorkspaceRole("admin");
    const body = await request.json().catch(() => null);
    const parsed = createPipelineSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid pipeline payload" }, { status: 400 });
    }

    const db = getDb();
    const [created] = await db
      .insert(pipelines)
      .values({
        workspaceId: ctx.workspaceId,
        name: parsed.data.name,
        createdBy: ctx.userId,
      })
      .returning();

    const stageNames = parsed.data.stages ?? DEFAULT_STAGES.map((s) => s.name);
    const createdStages = await db
      .insert(pipelineStages)
      .values(
        stageNames.map((name, idx) => ({
          workspaceId: ctx.workspaceId,
          pipelineId: created.id,
          name,
          position: idx,
          color: DEFAULT_STAGES[idx % DEFAULT_STAGES.length].color,
        })),
      )
      .returning();

    return NextResponse.json({ pipeline: created, stages: createdStages }, { status: 201 });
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
