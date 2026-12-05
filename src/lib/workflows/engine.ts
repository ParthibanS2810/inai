import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import {
  contacts,
  conversations,
  messages,
  workflowRuns,
  workflows,
  type WorkflowEdgeDef,
  type WorkflowNodeDef,
} from "@/db/schema";
import { getOutboundMessageQueue, getWorkflowQueue } from "@/lib/queue/queues";

const MAX_STEPS_PER_ADVANCE = 20;

export function validateWorkflowGraph(
  nodes: WorkflowNodeDef[],
  edges: WorkflowEdgeDef[],
): string[] {
  const errors: string[] = [];
  const triggers = nodes.filter((n) => n.type === "trigger");
  if (triggers.length !== 1) {
    errors.push("Workflow must have exactly one trigger node.");
  }

  const nodeIds = new Set(nodes.map((n) => n.id));
  for (const edge of edges) {
    if (!nodeIds.has(edge.source) || !nodeIds.has(edge.target)) {
      errors.push(`Edge ${edge.id} references a missing node.`);
    }
    if (edge.source === edge.target) {
      errors.push(`Self-loop detected on node ${edge.source}.`);
    }
  }
  return errors;
}

export function evaluateConditionNode(
  config: Record<string, unknown>,
  inboundText: string,
): boolean {
  const keyword = typeof config.keyword === "string" ? config.keyword.trim().toLowerCase() : "";
  if (!keyword) return true;
  return inboundText.toLowerCase().includes(keyword);
}

function findNextNodeId(
  edges: WorkflowEdgeDef[],
  sourceId: string,
  handle?: string,
): string | null {
  const match = edges.find(
    (e) => e.source === sourceId && (handle ? e.sourceHandle === handle : true),
  );
  return match?.target ?? null;
}

/**
 * Triggers matching active workflows for an inbound message and advances
 * the state machine until completion or a delayed `wait` node.
 */
export async function dispatchInboundToWorkflow(params: {
  workspaceId: string;
  conversationId: string;
  contactId: string;
  inboundText: string;
}): Promise<boolean> {
  const db = getDb();

  // Check if contact already has an active workflow run
  const [activeRun] = await db
    .select()
    .from(workflowRuns)
    .where(
      and(
        eq(workflowRuns.workspaceId, params.workspaceId),
        eq(workflowRuns.contactId, params.contactId),
        eq(workflowRuns.status, "active"),
      ),
    )
    .limit(1);

  if (activeRun) {
    await advanceWorkflowRun(activeRun.id, params.inboundText);
    return true;
  }

  const activeWorkflows = await db
    .select()
    .from(workflows)
    .where(
      and(
        eq(workflows.workspaceId, params.workspaceId),
        eq(workflows.isActive, true),
        eq(workflows.triggerType, "inbound_message"),
      ),
    );

  const matched = activeWorkflows.find((wf) => {
    const kw =
      typeof wf.triggerConfig?.keyword === "string"
        ? wf.triggerConfig.keyword.trim().toLowerCase()
        : "";
    if (!kw) return true;
    return params.inboundText.toLowerCase().includes(kw);
  });

  if (!matched) return false;

  const triggerNode = matched.nodes.find((n) => n.type === "trigger");
  if (!triggerNode) return false;

  const firstNodeId = findNextNodeId(matched.edges, triggerNode.id);
  if (!firstNodeId) return false;

  const [createdRun] = await db
    .insert(workflowRuns)
    .values({
      workspaceId: params.workspaceId,
      workflowId: matched.id,
      contactId: params.contactId,
      conversationId: params.conversationId,
      status: "active",
      currentNodeId: firstNodeId,
    })
    .onConflictDoNothing()
    .returning();

  if (!createdRun) return false;

  await db
    .update(workflows)
    .set({ executionCount: sql`${workflows.executionCount} + 1` })
    .where(eq(workflows.id, matched.id));

  await advanceWorkflowRun(createdRun.id, params.inboundText);
  return true;
}

/**
 * Advances a workflow run from its `currentNodeId` until it finishes or parks
 * on a BullMQ delayed `wait` step.
 */
export async function advanceWorkflowRun(
  runId: string,
  inboundText: string = "",
  expectedNodeId?: string,
): Promise<void> {
  const db = getDb();
  const [run] = await db.select().from(workflowRuns).where(eq(workflowRuns.id, runId)).limit(1);
  if (!run || run.status !== "active" || !run.currentNodeId) return;
  if (expectedNodeId && run.currentNodeId !== expectedNodeId) return;

  const [wf] = await db.select().from(workflows).where(eq(workflows.id, run.workflowId)).limit(1);
  if (!wf) return;

  let currentId: string | null = run.currentNodeId;
  let steps = 0;

  while (currentId && steps < MAX_STEPS_PER_ADVANCE) {
    steps += 1;
    const node = wf.nodes.find((n) => n.id === currentId);
    if (!node) {
      currentId = null;
      break;
    }

    if (node.type === "send_text") {
      const text = typeof node.config.text === "string" ? node.config.text : "";
      if (text) {
        await enqueueWorkflowText(run.workspaceId, run.conversationId, run.contactId, text);
      }
      currentId = findNextNodeId(wf.edges, node.id);
      continue;
    }

    if (node.type === "condition") {
      const passed = evaluateConditionNode(node.config, inboundText);
      currentId = findNextNodeId(wf.edges, node.id, passed ? "true" : "false");
      continue;
    }

    if (node.type === "wait") {
      const delaySec = Math.max(Number(node.config.delaySeconds ?? 60), 1);
      const nextId = findNextNodeId(wf.edges, node.id);
      if (!nextId) {
        currentId = null;
        break;
      }

      await db
        .update(workflowRuns)
        .set({ currentNodeId: nextId })
        .where(eq(workflowRuns.id, run.id));

      await getWorkflowQueue().add(
        "resume-wait",
        { runId: run.id, expectedNodeId: nextId },
        { delay: delaySec * 1000 },
      );
      return;
    }

    if (node.type === "handoff") {
      await db
        .update(conversations)
        .set({ aiAutoReplyDisabled: true, updatedAt: new Date() })
        .where(eq(conversations.id, run.conversationId));
      currentId = null;
      break;
    }

    currentId = findNextNodeId(wf.edges, node.id);
  }

  await db
    .update(workflowRuns)
    .set({ status: "completed", currentNodeId: null, endedAt: new Date() })
    .where(eq(workflowRuns.id, run.id));
}

async function enqueueWorkflowText(
  workspaceId: string,
  conversationId: string,
  contactId: string,
  text: string,
) {
  const db = getDb();
  const [conv] = await db
    .select({ channelId: conversations.channelId })
    .from(conversations)
    .where(eq(conversations.id, conversationId))
    .limit(1);

  const [contact] = await db
    .select({ phone: contacts.phone, waUserId: contacts.waUserId })
    .from(contacts)
    .where(eq(contacts.id, contactId))
    .limit(1);

  const to = contact?.phone || contact?.waUserId;
  if (!conv || !to) return;

  const [msgRow] = await db
    .insert(messages)
    .values({
      workspaceId,
      conversationId,
      channelId: conv.channelId,
      direction: "outbound",
      senderType: "workflow",
      contentType: "text",
      contentText: text,
      status: "queued",
    })
    .returning({ id: messages.id });

  await getOutboundMessageQueue().add("workflow-send", {
    workspaceId,
    channelId: conv.channelId,
    conversationId,
    messageRowId: msgRow.id,
    input: { to, type: "text", text },
  });
}
