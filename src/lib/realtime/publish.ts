import { getRedis } from "@/lib/redis";

export type WorkspaceRealtimeEvent =
  | {
      type: "message.created";
      conversationId: string;
      messageId: string;
      direction: "inbound" | "outbound";
    }
  | {
      type: "message.status";
      conversationId: string;
      messageId: string;
      status: string;
    }
  | {
      type: "conversation.updated";
      conversationId: string;
    }
  | {
      type: "reaction.updated";
      conversationId: string;
      messageId: string;
    }
  | {
      type: "broadcast.progress";
      broadcastId: string;
      status: string;
      sentCount: number;
      failedCount: number;
    };

export function workspaceChannelName(workspaceId: string): string {
  return `inai:ws:${workspaceId}`;
}

/**
 * Publishes a workspace-scoped realtime event to Redis Pub/Sub.
 * Consumed by the multiplexed SSE endpoint (`/api/realtime`).
 */
export async function publishWorkspaceEvent(
  workspaceId: string,
  event: WorkspaceRealtimeEvent,
): Promise<void> {
  try {
    await getRedis().publish(
      workspaceChannelName(workspaceId),
      JSON.stringify({ ...event, emittedAt: Date.now() }),
    );
  } catch (err) {
    console.error("[realtime] failed to publish event", err);
  }
}
