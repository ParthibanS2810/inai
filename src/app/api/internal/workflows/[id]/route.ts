import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { workflows, type WorkflowEdgeDef, type WorkflowNodeDef } from "@/db/schema";
import { validateWorkflowGraph } from "@/lib/workflows/engine";
import { ForbiddenError, requireWorkspaceRole, UnauthorizedError } from "@/lib/workspace";

const updateSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  isActive: z.boolean().optional(),
  nodes: z.array(z.record(z.unknown())).optional(),
  edges: z.array(z.record(z.unknown())).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireWorkspaceRole("agent");
    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = updateSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid workflow update" }, { status: 400 });
    }

    if (parsed.data.nodes && parsed.data.edges) {
      const errors = validateWorkflowGraph(
        parsed.data.nodes as unknown as WorkflowNodeDef[],
        parsed.data.edges as unknown as WorkflowEdgeDef[],
      );
      if (errors.length > 0) {
        return NextResponse.json({ error: errors.join(" ") }, { status: 400 });
      }
    }

    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (parsed.data.name !== undefined) updates.name = parsed.data.name;
    if (parsed.data.isActive !== undefined) updates.isActive = parsed.data.isActive;
    if (parsed.data.nodes !== undefined) updates.nodes = parsed.data.nodes;
    if (parsed.data.edges !== undefined) updates.edges = parsed.data.edges;

    const db = getDb();
    const [updated] = await db
      .update(workflows)
      .set(updates)
      .where(and(eq(workflows.id, id), eq(workflows.workspaceId, ctx.workspaceId)))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "Workflow not found" }, { status: 404 });
    }

    return NextResponse.json({ workflow: updated });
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
      .delete(workflows)
      .where(and(eq(workflows.id, id), eq(workflows.workspaceId, ctx.workspaceId)))
      .returning({ id: workflows.id });

    if (deleted.length === 0) {
      return NextResponse.json({ error: "Workflow not found" }, { status: 404 });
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
