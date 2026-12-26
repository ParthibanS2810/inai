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
import { channels } from "./channels";
import { contacts } from "./crm";

export const conversations = pgTable(
  "conversations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    channelId: uuid("channel_id")
      .notNull()
      .references(() => channels.id, { onDelete: "cascade" }),
    contactId: uuid("contact_id")
      .notNull()
      .references(() => contacts.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("open"),
    assignedToUserId: text("assigned_to_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    lastMessageText: text("last_message_text"),
    lastMessageAt: timestamp("last_message_at", { withTimezone: true }),
    unreadCount: integer("unread_count").notNull().default(0),
    aiAutoReplyDisabled: boolean("ai_autoreply_disabled").notNull().default(false),
    aiReplyCount: integer("ai_reply_count").notNull().default(0),
    aiHandoffSummary: text("ai_handoff_summary"),
    firstInboundAt: timestamp("first_inbound_at", { withTimezone: true }),
    lastInboundAt: timestamp("last_inbound_at", { withTimezone: true }),
    lastReplyAt: timestamp("last_reply_at", { withTimezone: true }),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("idx_conversations_workspace_channel_contact").on(
      table.workspaceId,
      table.channelId,
      table.contactId,
    ),
    index("idx_conversations_workspace_last_msg").on(table.workspaceId, table.lastMessageAt),
    index("idx_conversations_assignee").on(table.assignedToUserId),
  ],
);

export const messages = pgTable(
  "messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    channelId: uuid("channel_id")
      .notNull()
      .references(() => channels.id, { onDelete: "cascade" }),
    /** Provider message ID (e.g. Meta wamid). */
    externalMessageId: text("external_message_id"),
    direction: text("direction").notNull(),
    senderType: text("sender_type").notNull(),
    senderId: text("sender_id"),
    contentType: text("content_type").notNull().default("text"),
    contentText: text("content_text"),
    mediaUrl: text("media_url"),
    templateName: text("template_name"),
    interactivePayload: jsonb("interactive_payload").$type<Record<string, unknown>>(),
    replyToExternalId: text("reply_to_external_id"),
    status: text("status").notNull().default("sent"),
    errorCode: text("error_code"),
    errorTitle: text("error_title"),
    errorDetails: text("error_details"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_messages_conversation_created").on(table.conversationId, table.createdAt),
    index("idx_messages_external_id").on(table.externalMessageId),
    uniqueIndex("idx_messages_conv_external_unique")
      .on(table.conversationId, table.externalMessageId)
      .where(sql`${table.externalMessageId} IS NOT NULL`),
  ],
);

export const messageReactions = pgTable(
  "message_reactions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    messageId: uuid("message_id")
      .notNull()
      .references(() => messages.id, { onDelete: "cascade" }),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    actorType: text("actor_type").notNull(),
    actorId: text("actor_id").notNull(),
    emoji: text("emoji").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("idx_reactions_unique_actor").on(table.messageId, table.actorType, table.actorId),
    index("idx_reactions_conversation").on(table.conversationId),
  ],
);

export const pendingMessageStatuses = pgTable(
  "pending_message_statuses",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    externalMessageId: text("external_message_id").notNull(),
    status: text("status").notNull(),
    errorCode: text("error_code"),
    errorTitle: text("error_title"),
    errorDetails: text("error_details"),
    statusAt: timestamp("status_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("idx_pending_statuses_unique").on(
      table.workspaceId,
      table.externalMessageId,
      table.status,
    ),
    index("idx_pending_statuses_created").on(table.createdAt),
  ],
);

export const quickReplies = pgTable(
  "quick_replies",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    shortcut: text("shortcut"),
    category: text("category"),
    kind: text("kind").notNull().default("text"),
    contentText: text("content_text"),
    interactivePayload: jsonb("interactive_payload").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_quick_replies_workspace").on(table.workspaceId),
    uniqueIndex("idx_quick_replies_workspace_shortcut")
      .on(table.workspaceId, table.shortcut)
      .where(sql`${table.shortcut} IS NOT NULL`),
  ],
);
