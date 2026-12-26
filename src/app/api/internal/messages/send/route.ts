import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { contacts, conversations, messages } from "@/db/schema";
import { handleInternalApiError } from "@/lib/api-error";
import { getOutboundMessageQueue } from "@/lib/queue/queues";
import { publishWorkspaceEvent } from "@/lib/realtime/publish";
import { requireWorkspaceRole } from "@/lib/workspace";

const sendSchema = z.object({
  conversationId: z.string().uuid(),
  type: z.enum(["text", "template", "image", "video", "document", "audio", "interactive"]),
  text: z.string().trim().min(1).max(4096).optional(),
  mediaUrl: z.string().url().optional(),
  caption: z.string().max(1024).optional(),
  filename: z.string().max(255).optional(),
  templateName: z.string().min(1).optional(),
  templateLanguage: z.string().min(2).optional(),
  templateComponents: z.array(z.record(z.unknown())).optional(),
  interactivePayload: z.record(z.unknown()).optional(),
  replyToExternalId: z.string().optional(),
});

export async function POST(request: Request) {
  try {
    const ctx = await requireWorkspaceRole("agent");
    const body = await request.json().catch(() => null);
    const parsed = sendSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid message payload", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    if (parsed.data.type === "text" && !parsed.data.text) {
      return NextResponse.json({ error: "Text body is required" }, { status: 400 });
    }
    if (parsed.data.type === "template" && !parsed.data.templateName) {
      return NextResponse.json({ error: "Template name is required" }, { status: 400 });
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

    const recipient = conv.contactPhone || conv.contactWaUserId;
    if (!recipient) {
      return NextResponse.json(
        { error: "Contact has no reachable phone or BSUID" },
        { status: 400 },
      );
    }

    const preview =
      parsed.data.text ??
      parsed.data.caption ??
      (parsed.data.templateName
        ? `[template: ${parsed.data.templateName}]`
        : `[${parsed.data.type}]`);

    const [msgRow] = await db
      .insert(messages)
      .values({
        workspaceId: ctx.workspaceId,
        conversationId: conv.id,
        channelId: conv.channelId,
        direction: "outbound",
        senderType: "agent",
        senderId: ctx.userId,
        contentType: parsed.data.type,
        contentText: parsed.data.text ?? parsed.data.caption ?? null,
        mediaUrl: parsed.data.mediaUrl ?? null,
        templateName: parsed.data.templateName ?? null,
        interactivePayload: parsed.data.interactivePayload ?? null,
        replyToExternalId: parsed.data.replyToExternalId ?? null,
        status: "queued",
      })
      .returning();

    await db
      .update(conversations)
      .set({
        lastMessageText: preview.slice(0, 240),
        lastMessageAt: msgRow.createdAt,
        updatedAt: new Date(),
      })
      .where(eq(conversations.id, conv.id));

    await getOutboundMessageQueue().add("send-message", {
      workspaceId: ctx.workspaceId,
      channelId: conv.channelId,
      conversationId: conv.id,
      messageRowId: msgRow.id,
      input: {
        to: recipient,
        type: parsed.data.type,
        text: parsed.data.text,
        mediaUrl: parsed.data.mediaUrl,
        caption: parsed.data.caption,
        filename: parsed.data.filename,
        templateName: parsed.data.templateName,
        templateLanguage: parsed.data.templateLanguage,
        templateComponents: parsed.data.templateComponents,
        interactivePayload: parsed.data.interactivePayload,
        replyToExternalId: parsed.data.replyToExternalId,
      },
    });

    await publishWorkspaceEvent(ctx.workspaceId, {
      type: "message.created",
      conversationId: conv.id,
      messageId: msgRow.id,
      direction: "outbound",
    });

    return NextResponse.json({ message: msgRow }, { status: 202 });
  } catch (error) {
    return handleInternalApiError(error);
  }
}
