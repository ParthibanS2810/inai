import { boolean, index, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { organization } from "./auth";

/**
 * Multi-number WhatsApp channels per workspace.
 * Supports pluggable providers (e.g. "meta_cloud", "evolution").
 */
export const channels = pgTable(
  "channels",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    provider: text("provider").notNull().default("meta_cloud"),
    /** Meta phone_number_id or bridge instance identifier. */
    externalChannelId: text("external_channel_id").notNull(),
    wabaId: text("waba_id"),
    displayPhone: text("display_phone"),
    /** AES-256-GCM encrypted provider access token (never exposed to clients). */
    encryptedAccessToken: text("encrypted_access_token").notNull(),
    /** AES-256-GCM encrypted webhook verify token. */
    encryptedVerifyToken: text("encrypted_verify_token"),
    status: text("status").notNull().default("connected"),
    mirrorInboundMedia: boolean("mirror_inbound_media").notNull().default(true),
    connectedAt: timestamp("connected_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_channels_workspace").on(table.workspaceId),
    uniqueIndex("idx_channels_provider_external").on(table.provider, table.externalChannelId),
  ],
);
