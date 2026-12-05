import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { channels, conversations, messages, pendingMessageStatuses } from "@/db/schema";
import { decryptSecret } from "@/lib/crypto";
import type { OutboundMessageJobData } from "@/lib/queue/queues";
import { publishWorkspaceEvent } from "@/lib/realtime/publish";
import { enqueueWorkspaceWebhooks } from "@/lib/webhooks/deliver";
import { MetaApiError } from "./meta-provider";
import { getWhatsAppProvider } from "./registry";

export async function processOutboundMessage(data: OutboundMessageJobData): Promise<void> {
  const db = getDb();

  const [channel] = await db
    .select({
      id: channels.id,
      provider: channels.provider,
      externalChannelId: channels.externalChannelId,
      encryptedAccessToken: channels.encryptedAccessToken,
    })
    .from(channels)
    .where(and(eq(channels.id, data.channelId), eq(channels.workspaceId, data.workspaceId)))
    .limit(1);

  if (!channel) {
    await markFailed(data, "CHANNEL_NOT_FOUND", "Channel no longer exists");
    return;
  }

  const provider = getWhatsAppProvider(channel.provider);
  const accessToken = decryptSecret(channel.encryptedAccessToken);

  try {
    const result = await provider.sendMessage(
      {
        externalChannelId: channel.externalChannelId,
        accessToken,
      },
      data.input,
    );

    // Check if a status webhook arrived before this worker finished updating the row
    const [pending] = await db
      .select({
        status: pendingMessageStatuses.status,
        errorCode: pendingMessageStatuses.errorCode,
        errorTitle: pendingMessageStatuses.errorTitle,
        errorDetails: pendingMessageStatuses.errorDetails,
      })
      .from(pendingMessageStatuses)
      .where(
        and(
          eq(pendingMessageStatuses.workspaceId, data.workspaceId),
          eq(pendingMessageStatuses.externalMessageId, result.externalMessageId),
        ),
      )
      .orderBy(desc(pendingMessageStatuses.statusAt))
      .limit(1);

    const finalStatus = pending?.status ?? "sent";

    await db
      .update(messages)
      .set({
        externalMessageId: result.externalMessageId,
        status: finalStatus,
        errorCode: pending?.errorCode ?? null,
        errorTitle: pending?.errorTitle ?? null,
        errorDetails: pending?.errorDetails ?? null,
      })
      .where(eq(messages.id, data.messageRowId));

    await db
      .update(conversations)
      .set({ lastReplyAt: new Date(), updatedAt: new Date() })
      .where(eq(conversations.id, data.conversationId));

    await publishWorkspaceEvent(data.workspaceId, {
      type: "message.status",
      conversationId: data.conversationId,
      messageId: data.messageRowId,
      status: finalStatus,
    });

    await enqueueWorkspaceWebhooks(data.workspaceId, "message.sent", {
      messageId: data.messageRowId,
      conversationId: data.conversationId,
      externalMessageId: result.externalMessageId,
      status: finalStatus,
    });
  } catch (err) {
    if (err instanceof MetaApiError && err.isRetryable) {
      // Rethrow so BullMQ retries with exponential backoff
      throw err;
    }

    const code = err instanceof MetaApiError && err.metaCode ? String(err.metaCode) : "SEND_FAILED";
    const title = err instanceof Error ? err.message : "Unknown outbound error";
    await markFailed(data, code, title);
  }
}

async function markFailed(
  data: OutboundMessageJobData,
  errorCode: string,
  errorTitle: string,
): Promise<void> {
  const db = getDb();
  await db
    .update(messages)
    .set({
      status: "failed",
      errorCode,
      errorTitle: errorTitle.slice(0, 240),
    })
    .where(eq(messages.id, data.messageRowId));

  await publishWorkspaceEvent(data.workspaceId, {
    type: "message.status",
    conversationId: data.conversationId,
    messageId: data.messageRowId,
    status: "failed",
  });

  await enqueueWorkspaceWebhooks(data.workspaceId, "message.failed", {
    messageId: data.messageRowId,
    conversationId: data.conversationId,
    errorCode,
    errorTitle,
  });
}
