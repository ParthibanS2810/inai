"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

export interface RealtimeWorkspacePayload {
  type:
    | "message.created"
    | "message.status"
    | "conversation.updated"
    | "reaction.updated"
    | "broadcast.progress";
  conversationId?: string;
  broadcastId?: string;
  messageId?: string;
  status?: string;
  emittedAt?: number;
}

/**
 * Maintains a single workspace-scoped SSE connection per tab and invalidates
 * relevant TanStack Query caches on incoming events.
 */
export function useRealtimeStream() {
  const queryClient = useQueryClient();
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const source = new EventSource("/api/realtime");

    source.addEventListener("connected", () => {
      setConnected(true);
    });

    source.addEventListener("workspace", (event) => {
      try {
        const data = JSON.parse((event as MessageEvent).data) as RealtimeWorkspacePayload;
        if (
          data.type === "message.created" ||
          data.type === "message.status" ||
          data.type === "reaction.updated"
        ) {
          void queryClient.invalidateQueries({ queryKey: ["messages", data.conversationId] });
          void queryClient.invalidateQueries({ queryKey: ["conversations"] });
        } else if (data.type === "conversation.updated") {
          void queryClient.invalidateQueries({ queryKey: ["conversations"] });
        } else if (data.type === "broadcast.progress") {
          void queryClient.invalidateQueries({ queryKey: ["broadcasts"] });
        }
      } catch {
        // Ignore malformed SSE frames
      }
    });

    source.onerror = () => {
      setConnected(false);
    };

    return () => {
      source.close();
      setConnected(false);
    };
  }, [queryClient]);

  return { connected };
}
