import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { organization, user } from "./auth";
import { contacts } from "./crm";
import { conversations } from "./messaging";

export interface WorkflowNodeDef {
  id: string;
  type: "trigger" | "send_text" | "condition" | "wait" | "add_tag" | "handoff";
  label: string;
  config: Record<string, unknown>;
  position: { x: number; y: number };
}

export interface WorkflowEdgeDef {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
}

/**
 * Unified workflow graph replacing separate rule-automations and chatbot flows.
 */
export const workflows = pgTable(
  "workflows",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    triggerType: text("trigger_type").notNull().default("inbound_message"),
    triggerConfig: jsonb("trigger_config").$type<Record<string, unknown>>().default({}),
    nodes: jsonb("nodes").$type<WorkflowNodeDef[]>().notNull().default([]),
    edges: jsonb("edges").$type<WorkflowEdgeDef[]>().notNull().default([]),
    isActive: boolean("is_active").notNull().default(false),
    executionCount: integer("execution_count").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_workflows_workspace_active").on(
      table.workspaceId,
      table.isActive,
      table.triggerType,
    ),
  ],
);

export const workflowRuns = pgTable(
  "workflow_runs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    workflowId: uuid("workflow_id")
      .notNull()
      .references(() => workflows.id, { onDelete: "cascade" }),
    contactId: uuid("contact_id")
      .notNull()
      .references(() => contacts.id, { onDelete: "cascade" }),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("active"),
    currentNodeId: text("current_node_id"),
    vars: jsonb("vars").$type<Record<string, unknown>>().default({}),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("idx_workflow_runs_one_active")
      .on(table.workspaceId, table.contactId)
      .where(sql`${table.status} = 'active'`),
    index("idx_workflow_runs_workflow").on(table.workflowId, table.startedAt),
    index("idx_workflow_runs_conversation").on(table.conversationId),
  ],
);
