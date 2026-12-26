import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import {
  channels,
  contacts,
  conversations,
  messageReactions,
  messages,
  pendingMessageStatuses,
} from "@/db/schema";
import { dispatchAiAutoReply } from "@/lib/ai/rag";
import type { InboundWebhookJobData } from "@/lib/queue/queues";
import { publishWorkspaceEvent } from "@/lib/realtime/publish";
import { enqueueWorkspaceWebhooks } from "@/lib/webhooks/deliver";
import { dispatchInboundToWorkflow } from "@/lib/workflows/engine";
import { normalizePhone } from "./phone";
import { getWhatsAppProvider } from "./registry";
import type { InboundMessageEvent, InboundStatusEvent } from "./types";

export async function processInboundWebhook(data: InboundWebhookJobData): Promise<void> {
  const provider = getWhatsAppProvider(data.provider);
  const batch = provider.parseWebhook(data.payload);

  for (const statusEvent of batch.statuses) {
    await applyInboundStatus(data.provider, statusEvent);
  }

  for (const msgEvent of batch.messages) {
    await applyInboundMessage(data.provider, msgEvent);
  }
}

async function applyInboundStatus(providerName: string, event: InboundStatusEvent): Promise<void> {
  const db = getDb();
  const [channel] = await db
    .select({ id: channels.id, workspaceId: channels.workspaceId })
    .from(channels)
    .where(
      and(
        eq(channels.provider, providerName),
        eq(channels.externalChannelId, event.externalChannelId),
      ),
    )
    .limit(1);

  if (!channel) return;

  const updated = await db
    .update(messages)
    .set({
      status: event.status,
      errorCode: event.errorCode ?? null,
      errorTitle: event.errorTitle ?? null,
      errorDetails: event.errorDetails ?? null,
    })
    .where(
      and(
        eq(messages.workspaceId, channel.workspaceId),
        eq(messages.externalMessageId, event.externalMessageId),
      ),
    )
    .returning({ id: messages.id, conversationId: messages.conversationId });

  if (updated.length > 0) {
    await publishWorkspaceEvent(channel.workspaceId, {
      type: "message.status",
      conversationId: updated[0].conversationId,
      messageId: updated[0].id,
      status: event.status,
    });
    await enqueueWorkspaceWebhooks(channel.workspaceId, "message.status_updated", {
      messageId: updated[0].id,
      conversationId: updated[0].conversationId,
      externalMessageId: event.externalMessageId,
      status: event.status,
    });
    return;
  }

  // Out-of-order status arrived before outbound insert completed
  await db
    .insert(pendingMessageStatuses)
    .values({
      workspaceId: channel.workspaceId,
      externalMessageId: event.externalMessageId,
      status: event.status,
      errorCode: event.errorCode ?? null,
      errorTitle: event.errorTitle ?? null,
      errorDetails: event.errorDetails ?? null,
      statusAt: event.timestamp,
    })
    .onConflictDoNothing();
}

async function applyInboundMessage(
  providerName: string,
  event: InboundMessageEvent,
): Promise<void> {
  const db = getDb();
  const [channel] = await db
    .select({
      id: channels.id,
      workspaceId: channels.workspaceId,
    })
    .from(channels)
    .where(
      and(
        eq(channels.provider, providerName),
        eq(channels.externalChannelId, event.externalChannelId),
      ),
    )
    .limit(1);

  if (!channel) return;

  // Handle emoji reactions without creating a new message row
  if (event.reactionTargetExternalId !== undefined) {
    const [targetMsg] = await db
      .select({ id: messages.id, conversationId: messages.conversationId })
      .from(messages)
      .where(
        and(
          eq(messages.workspaceId, channel.workspaceId),
          eq(messages.externalMessageId, event.reactionTargetExternalId),
        ),
      )
      .limit(1);

    if (!targetMsg) return;

    const actorId = event.fromWaUserId ?? normalizePhone(event.fromPhone);
    if (!event.reactionEmoji) {
      await db
        .delete(messageReactions)
        .where(
          and(
            eq(messageReactions.messageId, targetMsg.id),
            eq(messageReactions.actorType, "contact"),
            eq(messageReactions.actorId, actorId),
          ),
        );
    } else {
      await db
        .insert(messageReactions)
        .values({
          workspaceId: channel.workspaceId,
          messageId: targetMsg.id,
          conversationId: targetMsg.conversationId,
          actorType: "contact",
          actorId,
          emoji: event.reactionEmoji,
        })
        .onConflictDoUpdate({
          target: [
            messageReactions.messageId,
            messageReactions.actorType,
            messageReactions.actorId,
          ],
          set: { emoji: event.reactionEmoji },
        });
    }

    await publishWorkspaceEvent(channel.workspaceId, {
      type: "reaction.updated",
      conversationId: targetMsg.conversationId,
      messageId: targetMsg.id,
    });
    return;
  }

  // Resolve or create contact
  const phoneNormalized = normalizePhone(event.fromPhone);
  let contactId = await findOrCreateContact(
    channel.workspaceId,
    phoneNormalized,
    event.fromPhone,
    event.fromWaUserId,
    event.fromName,
  );

  // Resolve or create conversation
  const conversationId = await findOrCreateConversation(channel.workspaceId, channel.id, contactId);

  // Idempotent message insert
  const inserted = await db
    .insert(messages)
    .values({
      workspaceId: channel.workspaceId,
      conversationId,
      channelId: channel.id,
      externalMessageId: event.externalMessageId,
      direction: "inbound",
      senderType: "contact",
      senderId: contactId,
      contentType: event.contentType,
      contentText:
        event.contentText ?? (event.unsupportedReason ? `[${event.unsupportedReason}]` : null),
      mediaUrl: event.mediaId ? `/api/internal/media/${channel.id}/${event.mediaId}` : null,
      replyToExternalId: event.replyToExternalId ?? null,
      status: "delivered",
      createdAt: event.timestamp,
    })
    .onConflictDoNothing()
    .returning({ id: messages.id });

  if (inserted.length === 0) {
    // Duplicate webhook replay
    return;
  }

  const previewText = event.contentText?.trim() || `[${event.contentType}]`;

  await db
    .update(conversations)
    .set({
      lastMessageText: previewText.slice(0, 240),
      lastMessageAt: event.timestamp,
      lastInboundAt: event.timestamp,
      firstInboundAt: sql`COALESCE(${conversations.firstInboundAt}, ${event.timestamp})`,
      unreadCount: sql`${conversations.unreadCount} + 1`,
      status: sql`CASE WHEN ${conversations.status} = 'closed' THEN 'open' ELSE ${conversations.status} END`,
      updatedAt: new Date(),
    })
    .where(eq(conversations.id, conversationId));

  await publishWorkspaceEvent(channel.workspaceId, {
    type: "message.created",
    conversationId,
    messageId: inserted[0].id,
    direction: "inbound",
  });
  await publishWorkspaceEvent(channel.workspaceId, {
    type: "conversation.updated",
    conversationId,
  });

  const workflowConsumed = await dispatchInboundToWorkflow({
    workspaceId: channel.workspaceId,
    conversationId,
    contactId,
    inboundText: event.contentText ?? "",
  });

  if (!workflowConsumed && event.contentText?.trim()) {
    await dispatchAiAutoReply({
      workspaceId: channel.workspaceId,
      conversationId,
      inboundText: event.contentText,
    }).catch((err) => {
      console.error("[ai:auto-reply] failed:", err);
    });
  }

  await enqueueWorkspaceWebhooks(channel.workspaceId, "message.received", {
    messageId: inserted[0].id,
    conversationId,
    contactId,
    channelId: channel.id,
    contentType: event.contentType,
    contentText: event.contentText ?? null,
  });

  // Unused local variable guard
  contactId = contactId;
}

async function findOrCreateContact(
  workspaceId: string,
  phoneNormalized: string,
  rawPhone: string,
  waUserId?: string,
  name?: string,
): Promise<string> {
  const db = getDb();

  if (waUserId) {
    const [byWa] = await db
      .select({ id: contacts.id })
      .from(contacts)
      .where(and(eq(contacts.workspaceId, workspaceId), eq(contacts.waUserId, waUserId)))
      .limit(1);
    if (byWa) return byWa.id;
  }

  if (phoneNormalized) {
    const [byPhone] = await db
      .select({ id: contacts.id })
      .from(contacts)
      .where(
        and(eq(contacts.workspaceId, workspaceId), eq(contacts.phoneNormalized, phoneNormalized)),
      )
      .limit(1);
    if (byPhone) return byPhone.id;
  }

  const [created] = await db
    .insert(contacts)
    .values({
      workspaceId,
      phone: rawPhone,
      phoneNormalized,
      waUserId: waUserId ?? null,
      name: name ?? (rawPhone || waUserId || "Unknown"),
    })
    .onConflictDoNothing()
    .returning({ id: contacts.id });

  if (created) return created.id;

  // Race-condition fallback re-query
  const [fallback] = await db
    .select({ id: contacts.id })
    .from(contacts)
    .where(
      phoneNormalized
        ? and(eq(contacts.workspaceId, workspaceId), eq(contacts.phoneNormalized, phoneNormalized))
        : and(eq(contacts.workspaceId, workspaceId), eq(contacts.waUserId, waUserId!)),
    )
    .limit(1);

  return fallback.id;
}

async function findOrCreateConversation(
  workspaceId: string,
  channelId: string,
  contactId: string,
): Promise<string> {
  const db = getDb();

  const [existing] = await db
    .select({ id: conversations.id })
    .from(conversations)
    .where(
      and(
        eq(conversations.workspaceId, workspaceId),
        eq(conversations.channelId, channelId),
        eq(conversations.contactId, contactId),
      ),
    )
    .limit(1);

  if (existing) return existing.id;

  const [created] = await db
    .insert(conversations)
    .values({ workspaceId, channelId, contactId })
    .onConflictDoNothing()
    .returning({ id: conversations.id });

  if (created) return created.id;

  const [fallback] = await db
    .select({ id: conversations.id })
    .from(conversations)
    .where(
      and(
        eq(conversations.workspaceId, workspaceId),
        eq(conversations.channelId, channelId),
        eq(conversations.contactId, contactId),
      ),
    )
    .limit(1);

  return fallback.id;
}
