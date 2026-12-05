import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { broadcastRecipients, broadcasts, channels } from "@/db/schema";
import { decryptSecret } from "@/lib/crypto";
import type { BroadcastJobData } from "@/lib/queue/queues";
import { publishWorkspaceEvent } from "@/lib/realtime/publish";
import { MetaApiError } from "./meta-provider";
import { getWhatsAppProvider } from "./registry";

const CHUNK_SIZE = 50;

/**
 * Delivers a broadcast campaign in durable BullMQ chunks, updating recipient
 * statuses and publishing live SSE progress events.
 */
export async function processBroadcast(data: BroadcastJobData): Promise<void> {
  const db = getDb();

  const [campaign] = await db
    .select()
    .from(broadcasts)
    .where(and(eq(broadcasts.id, data.broadcastId), eq(broadcasts.workspaceId, data.workspaceId)))
    .limit(1);

  if (!campaign) return;

  const [channel] = await db
    .select()
    .from(channels)
    .where(and(eq(channels.id, campaign.channelId), eq(channels.workspaceId, data.workspaceId)))
    .limit(1);

  if (!channel) {
    await db
      .update(broadcasts)
      .set({ status: "failed", completedAt: new Date() })
      .where(eq(broadcasts.id, campaign.id));
    return;
  }

  await db
    .update(broadcasts)
    .set({ status: "sending" })
    .where(eq(broadcasts.id, campaign.id));

  const provider = getWhatsAppProvider(channel.provider);
  const accessToken = decryptSecret(channel.encryptedAccessToken);

  let sentDelta = 0;
  let failedDelta = 0;

  while (true) {
    const pendingRows = await db
      .select()
      .from(broadcastRecipients)
      .where(
        and(
          eq(broadcastRecipients.broadcastId, campaign.id),
          eq(broadcastRecipients.status, "pending"),
        ),
      )
      .limit(CHUNK_SIZE);

    if (pendingRows.length === 0) break;

    for (const recipient of pendingRows) {
      try {
        const components =
          recipient.variables && recipient.variables.length > 0
            ? [
                {
                  type: "body",
                  parameters: recipient.variables.map((text) => ({ type: "text", text })),
                },
              ]
            : undefined;

        const result = await provider.sendMessage(
          { externalChannelId: channel.externalChannelId, accessToken },
          {
            to: recipient.phone,
            type: "template",
            templateName: campaign.templateName,
            templateLanguage: campaign.templateLanguage,
            templateComponents: components,
          },
        );

        await db
          .update(broadcastRecipients)
          .set({
            status: "sent",
            externalMessageId: result.externalMessageId,
            sentAt: new Date(),
          })
          .where(eq(broadcastRecipients.id, recipient.id));

        sentDelta += 1;
      } catch (err) {
        if (err instanceof MetaApiError && err.isRetryable) {
          // Persist progress so far and let BullMQ retry from remaining pending rows
          await flushCounters(campaign.id, campaign.workspaceId, sentDelta, failedDelta, "sending");
          throw err;
        }

        const errMsg = err instanceof Error ? err.message : "Delivery failed";
        await db
          .update(broadcastRecipients)
          .set({ status: "failed", errorMessage: errMsg.slice(0, 240) })
          .where(eq(broadcastRecipients.id, recipient.id));

        failedDelta += 1;
      }
    }

    await flushCounters(campaign.id, campaign.workspaceId, sentDelta, failedDelta, "sending");
    sentDelta = 0;
    failedDelta = 0;
  }

  await db
    .update(broadcasts)
    .set({ status: "completed", completedAt: new Date() })
    .where(eq(broadcasts.id, campaign.id));

  const [finalRow] = await db
    .select({
      sentCount: broadcasts.sentCount,
      failedCount: broadcasts.failedCount,
    })
    .from(broadcasts)
    .where(eq(broadcasts.id, campaign.id))
    .limit(1);

  await publishWorkspaceEvent(campaign.workspaceId, {
    type: "broadcast.progress",
    broadcastId: campaign.id,
    status: "completed",
    sentCount: finalRow?.sentCount ?? 0,
    failedCount: finalRow?.failedCount ?? 0,
  });
}

async function flushCounters(
  broadcastId: string,
  workspaceId: string,
  sentDelta: number,
  failedDelta: number,
  status: string,
) {
  if (sentDelta === 0 && failedDelta === 0) return;
  const db = getDb();
  const [updated] = await db
    .update(broadcasts)
    .set({
      sentCount: sql`${broadcasts.sentCount} + ${sentDelta}`,
      failedCount: sql`${broadcasts.failedCount} + ${failedDelta}`,
    })
    .where(eq(broadcasts.id, broadcastId))
    .returning({ sentCount: broadcasts.sentCount, failedCount: broadcasts.failedCount });

  if (updated) {
    await publishWorkspaceEvent(workspaceId, {
      type: "broadcast.progress",
      broadcastId,
      status,
      sentCount: updated.sentCount,
      failedCount: updated.failedCount,
    });
  }
}
