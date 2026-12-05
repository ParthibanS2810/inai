import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { contacts, conversations, messages } from "@/db/schema";
import { ApiAuthError, requireApiKey } from "@/lib/api-keys";
import { getOutboundMessageQueue } from "@/lib/queue/queues";

const sendV1Schema = z.object({
  conversationId: z.string().uuid(),
  type: z.enum(["text", "template"]).default("text"),
  text: z.string().trim().min(1).max(4096).optional(),
  templateName: z.string().min(1).optional(),
  templateLanguage: z.string().min(2).optional(),
});

export async function POST(request: Request) {
  try {
    const ctx = await requireApiKey(request, "messages:send");
    const body = await request.json().catch(() => null);
    const parsed = sendV1Schema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid message payload" }, { status: 400 });
    }

    const db = getDb();
    const [conv] = await db
      .select({
        id: conversations.id,
        channelId: conversations.channelId,
        contactPhone: contacts.phone,
        contactWaUserId: contacts.waUserId,
      })
      .from(conversations)
      .innerJoin(contacts, eq(conversations.contactId, contacts.id))
      .where(
        and(
          eq(conversations.id, parsed.data.conversationId),
          eq(conversations.workspaceId, ctx.workspaceId),
        ),
      )
      .limit(1);

    if (!conv) {
      return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
    }

    const to = conv.contactPhone || conv.contactWaUserId;
    if (!to) {
      return NextResponse.json({ error: "Contact has no reachable destination" }, { status: 400 });
    }

    const [msgRow] = await db
      .insert(messages)
      .values({
        workspaceId: ctx.workspaceId,
        conversationId: conv.id,
        channelId: conv.channelId,
        direction: "outbound",
        senderType: "system",
        contentType: parsed.data.type,
        contentText: parsed.data.text ?? null,
        templateName: parsed.data.templateName ?? null,
        status: "queued",
      })
      .returning();

    await getOutboundMessageQueue().add("v1-send", {
      workspaceId: ctx.workspaceId,
      channelId: conv.channelId,
      conversationId: conv.id,
      messageRowId: msgRow.id,
      input: {
        to,
        type: parsed.data.type,
        text: parsed.data.text,
        templateName: parsed.data.templateName,
        templateLanguage: parsed.data.templateLanguage,
      },
    });

    return NextResponse.json({ message: msgRow }, { status: 202 });
  } catch (error) {
    if (error instanceof ApiAuthError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    throw error;
  }
}
