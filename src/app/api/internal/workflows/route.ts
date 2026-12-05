import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { workflows, type WorkflowEdgeDef, type WorkflowNodeDef } from "@/db/schema";
import { validateWorkflowGraph } from "@/lib/workflows/engine";
import { ForbiddenError, requireWorkspaceRole, UnauthorizedError } from "@/lib/workspace";

const createWorkflowSchema = z.object({
  name: z.string().trim().min(1).max(120),
  triggerType: z.enum(["inbound_message", "new_contact"]).default("inbound_message"),
  triggerConfig: z.record(z.unknown()).optional(),
});

const DEFAULT_NODES: WorkflowNodeDef[] = [
  {
    id: "trigger-1",
    type: "trigger",
    label: "Inbound WhatsApp Message",
    config: {},
    position: { x: 80, y: 120 },
  },
  {
    id: "send-1",
    type: "send_text",
    label: "Send Welcome Reply",
    config: { text: "Vanakkam! Thanks for messaging us — an agent will be with you shortly." },
    position: { x: 380, y: 120 },
  },
];

const DEFAULT_EDGES: WorkflowEdgeDef[] = [
  { id: "e-1", source: "trigger-1", target: "send-1" },
];

export async function GET() {
  try {
    const ctx = await requireWorkspaceRole("viewer");
    const db = getDb();

    const rows = await db
      .select()
      .from(workflows)
      .where(eq(workflows.workspaceId, ctx.workspaceId))
      .orderBy(desc(workflows.updatedAt));

    return NextResponse.json({ workflows: rows });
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
    const parsed = createWorkflowSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid workflow payload" }, { status: 400 });
    }

    const errors = validateWorkflowGraph(DEFAULT_NODES, DEFAULT_EDGES);
    if (errors.length > 0) {
      return NextResponse.json({ error: errors[0] }, { status: 400 });
    }

    const db = getDb();
    const [created] = await db
      .insert(workflows)
      .values({
        workspaceId: ctx.workspaceId,
        createdBy: ctx.userId,
        name: parsed.data.name,
        triggerType: parsed.data.triggerType,
        triggerConfig: parsed.data.triggerConfig ?? {},
        nodes: DEFAULT_NODES,
        edges: DEFAULT_EDGES,
      })
      .returning();

    return NextResponse.json({ workflow: created }, { status: 201 });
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
