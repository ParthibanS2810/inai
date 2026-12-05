import { and, count, desc, eq, gte, sql, sum } from "drizzle-orm";
import { getDb } from "@/db";
import { channels, contacts, conversations, deals, messages } from "@/db/schema";

export interface DashboardMetrics {
  openConversations: number;
  unreadMessages: number;
  totalContacts: number;
  connectedChannels: number;
  openPipelineValue: number;
  wonRevenue: number;
  messagesLast7Days: number;
  recentConversations: Array<{
    id: string;
    contactName: string;
    contactPhone: string;
    lastMessageText: string | null;
    status: string;
    unreadCount: number;
  }>;
}

/**
 * Computes workspace KPIs directly on PostgreSQL in parallel queries
 * (no client waterfall).
 */
export async function getDashboardMetrics(workspaceId: string): Promise<DashboardMetrics> {
  const db = getDb();
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const [
    [openConvRow],
    [unreadRow],
    [contactRow],
    [channelRow],
    [openDealsRow],
    [wonDealsRow],
    [msgVolumeRow],
    recentConversations,
  ] = await Promise.all([
    db
      .select({ value: count() })
      .from(conversations)
      .where(and(eq(conversations.workspaceId, workspaceId), eq(conversations.status, "open"))),
    db
      .select({ value: sum(conversations.unreadCount) })
      .from(conversations)
      .where(eq(conversations.workspaceId, workspaceId)),
    db.select({ value: count() }).from(contacts).where(eq(contacts.workspaceId, workspaceId)),
    db
      .select({ value: count() })
      .from(channels)
      .where(and(eq(channels.workspaceId, workspaceId), eq(channels.status, "connected"))),
    db
      .select({ value: sql<string>`COALESCE(SUM(${deals.value}), 0)` })
      .from(deals)
      .where(and(eq(deals.workspaceId, workspaceId), eq(deals.status, "open"))),
    db
      .select({ value: sql<string>`COALESCE(SUM(${deals.value}), 0)` })
      .from(deals)
      .where(and(eq(deals.workspaceId, workspaceId), eq(deals.status, "won"))),
    db
      .select({ value: count() })
      .from(messages)
      .where(and(eq(messages.workspaceId, workspaceId), gte(messages.createdAt, sevenDaysAgo))),
    db
      .select({
        id: conversations.id,
        contactName: contacts.name,
        contactPhone: contacts.phone,
        lastMessageText: conversations.lastMessageText,
        status: conversations.status,
        unreadCount: conversations.unreadCount,
      })
      .from(conversations)
      .innerJoin(contacts, eq(conversations.contactId, contacts.id))
      .where(eq(conversations.workspaceId, workspaceId))
      .orderBy(desc(conversations.updatedAt))
      .limit(5),
  ]);

  return {
    openConversations: Number(openConvRow?.value ?? 0),
    unreadMessages: Number(unreadRow?.value ?? 0),
    totalContacts: Number(contactRow?.value ?? 0),
    connectedChannels: Number(channelRow?.value ?? 0),
    openPipelineValue: Number(openDealsRow?.value ?? 0),
    wonRevenue: Number(wonDealsRow?.value ?? 0),
    messagesLast7Days: Number(msgVolumeRow?.value ?? 0),
    recentConversations,
  };
}
