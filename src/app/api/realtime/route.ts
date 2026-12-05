import { NextResponse } from "next/server";
import { createRedisConnection } from "@/lib/redis";
import { workspaceChannelName } from "@/lib/realtime/publish";
import { ForbiddenError, requireWorkspaceRole, UnauthorizedError } from "@/lib/workspace";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  let workspaceId: string;
  try {
    const ctx = await requireWorkspaceRole("viewer");
    workspaceId = ctx.workspaceId;
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    throw error;
  }

  const encoder = new TextEncoder();
  const sub = createRedisConnection();
  const channel = workspaceChannelName(workspaceId);

  const stream = new ReadableStream({
    async start(controller) {
      const send = (chunk: string) => {
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          // Stream already closed
        }
      };

      send(`event: connected\ndata: ${JSON.stringify({ workspaceId })}\n\n`);

      const onMessage = (_chan: string, message: string) => {
        send(`event: workspace\ndata: ${message}\n\n`);
      };

      sub.on("message", onMessage);
      await sub.subscribe(channel);

      const keepalive = setInterval(() => {
        send(`: keepalive ${Date.now()}\n\n`);
      }, 25_000);

      const cleanup = async () => {
        clearInterval(keepalive);
        sub.off("message", onMessage);
        try {
          await sub.unsubscribe(channel);
          sub.disconnect();
        } catch {
          // Ignore teardown errors
        }
        try {
          controller.close();
        } catch {
          // Already closed
        }
      };

      request.signal.addEventListener("abort", () => {
        void cleanup();
      });
    },
  });

  return new NextResponse(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
