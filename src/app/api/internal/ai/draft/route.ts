import { NextResponse } from "next/server";
import { z } from "zod";
import { draftReplyForConversation } from "@/lib/ai/rag";
import { ForbiddenError, requireWorkspaceRole, UnauthorizedError } from "@/lib/workspace";

const draftSchema = z.object({
  conversationId: z.string().uuid(),
});

export async function POST(request: Request) {
  try {
    const ctx = await requireWorkspaceRole("agent");
    const body = await request.json().catch(() => null);
    const parsed = draftSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid draft request" }, { status: 400 });
    }

    const result = await draftReplyForConversation({
      workspaceId: ctx.workspaceId,
      conversationId: parsed.data.conversationId,
    });

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    const message = error instanceof Error ? error.message : "Failed to generate draft";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
