import { and, cosineDistance, desc, eq, isNotNull, sql } from "drizzle-orm";
import { getDb } from "@/db";
import {
  aiConfigs,
  aiKnowledgeChunks,
  aiUsageLogs,
  contacts,
  conversations,
  messages,
} from "@/db/schema";
import { decryptSecret } from "@/lib/crypto";
import { getOutboundMessageQueue } from "@/lib/queue/queues";
import { publishWorkspaceEvent } from "@/lib/realtime/publish";
import { generateEmbedding, generateLlmReply, type LlmMessage } from "./provider";

/**
 * Hybrid retrieval: uses pgvector cosine similarity when embeddings are available,
 * and falls back / supplements with PostgreSQL full-text search.
 */
export async function retrieveKnowledgeContext(
  workspaceId: string,
  query: string,
  limit = 4,
  queryEmbedding?: number[] | null,
): Promise<string[]> {
  if (!query.trim()) return [];
  const db = getDb();

  const results: string[] = [];
  const seen = new Set<string>();

  if (queryEmbedding && queryEmbedding.length === 1536) {
    const vecRows = await db
      .select({ content: aiKnowledgeChunks.content })
      .from(aiKnowledgeChunks)
      .where(
        and(
          eq(aiKnowledgeChunks.workspaceId, workspaceId),
          isNotNull(aiKnowledgeChunks.embedding),
        ),
      )
      .orderBy(cosineDistance(aiKnowledgeChunks.embedding, queryEmbedding))
      .limit(limit);

    for (const r of vecRows) {
      if (!seen.has(r.content)) {
        seen.add(r.content);
        results.push(r.content);
      }
    }
  }

  if (results.length < limit) {
    const ftsRows = await db
      .select({ content: aiKnowledgeChunks.content })
      .from(aiKnowledgeChunks)
      .where(
        and(
          eq(aiKnowledgeChunks.workspaceId, workspaceId),
          sql`to_tsvector('simple', ${aiKnowledgeChunks.content}) @@ plainto_tsquery('simple', ${query})`,
        ),
      )
      .limit(limit - results.length);

    for (const r of ftsRows) {
      if (!seen.has(r.content)) {
        seen.add(r.content);
        results.push(r.content);
      }
    }
  }

  return results;
}

export function canTriggerAiAutoReply(params: {
  autoReplyEnabled: boolean;
  aiAutoReplyDisabled: boolean;
  assignedToUserId: string | null;
  aiReplyCount: number;
  maxPerConversation: number;
  inboundText: string;
}): boolean {
  if (!params.autoReplyEnabled) return false;
  if (params.aiAutoReplyDisabled) return false;
  if (params.assignedToUserId) return false;
  if (params.aiReplyCount >= params.maxPerConversation) return false;
  if (!params.inboundText.trim()) return false;
  return true;
}

export async function draftReplyForConversation(params: {
  workspaceId: string;
  conversationId: string;
  mode?: "draft" | "auto_reply";
}): Promise<{ draft: string; model: string }> {
  const db = getDb();
  const [config] = await db
    .select()
    .from(aiConfigs)
    .where(eq(aiConfigs.workspaceId, params.workspaceId))
    .limit(1);

  if (!config) {
    throw new Error("AI Copilot is not configured for this workspace.");
  }

  const recent = await db
    .select({
      direction: messages.direction,
      contentText: messages.contentText,
    })
    .from(messages)
    .where(
      and(
        eq(messages.workspaceId, params.workspaceId),
        eq(messages.conversationId, params.conversationId),
      ),
    )
    .orderBy(desc(messages.createdAt))
    .limit(15);

  const history = recent.reverse().filter((m) => m.contentText);
  const lastCustomerText =
    [...history].reverse().find((m) => m.direction === "inbound")?.contentText ?? "";

  const apiKey = decryptSecret(config.encryptedApiKey);
  const queryEmbedding =
    config.provider !== "anthropic"
      ? await generateEmbedding({ apiKey, input: lastCustomerText, baseUrl: config.baseUrl })
      : null;

  const kbExcerpts = await retrieveKnowledgeContext(
    params.workspaceId,
    lastCustomerText,
    4,
    queryEmbedding,
  );

  const systemSections = [config.systemPrompt];
  if (kbExcerpts.length > 0) {
    systemSections.push(
      `Use these verified knowledge base excerpts when relevant:\n\n${kbExcerpts.join("\n---\n")}`,
    );
  }

  const llmMessages: LlmMessage[] = [
    { role: "system", content: systemSections.join("\n\n") },
    ...history.map((m) => ({
      role: (m.direction === "inbound" ? "user" : "assistant") as "user" | "assistant",
      content: m.contentText!,
    })),
  ];

  const result = await generateLlmReply({
    provider: config.provider,
    model: config.model,
    apiKey,
    baseUrl: config.baseUrl,
    messages: llmMessages,
  });

  await db.insert(aiUsageLogs).values({
    workspaceId: params.workspaceId,
    conversationId: params.conversationId,
    mode: params.mode ?? "draft",
    provider: config.provider,
    model: config.model,
    promptTokens: result.promptTokens,
    completionTokens: result.completionTokens,
  });

  return { draft: result.text, model: config.model };
}

/**
 * Generates and queues an unattended AI reply when `autoReplyEnabled` is active
 * and the conversation hasn't been handed off or reached its reply cap.
 */
export async function dispatchAiAutoReply(params: {
  workspaceId: string;
  conversationId: string;
  inboundText: string;
}): Promise<boolean> {
  const db = getDb();

  const [config] = await db
    .select()
    .from(aiConfigs)
    .where(eq(aiConfigs.workspaceId, params.workspaceId))
    .limit(1);

  if (!config || !config.autoReplyEnabled) return false;

  const [conv] = await db
    .select({
      id: conversations.id,
      channelId: conversations.channelId,
      assignedToUserId: conversations.assignedToUserId,
      aiAutoReplyDisabled: conversations.aiAutoReplyDisabled,
      aiReplyCount: conversations.aiReplyCount,
      contactPhone: contacts.phone,
      contactWaUserId: contacts.waUserId,
    })
    .from(conversations)
    .innerJoin(contacts, eq(conversations.contactId, contacts.id))
    .where(
      and(
        eq(conversations.id, params.conversationId),
        eq(conversations.workspaceId, params.workspaceId),
      ),
    )
    .limit(1);

  if (!conv) return false;

  const allowed = canTriggerAiAutoReply({
    autoReplyEnabled: config.autoReplyEnabled,
    aiAutoReplyDisabled: conv.aiAutoReplyDisabled,
    assignedToUserId: conv.assignedToUserId,
    aiReplyCount: conv.aiReplyCount,
    maxPerConversation: config.autoReplyMaxPerConversation,
    inboundText: params.inboundText,
  });

  if (!allowed) return false;

  const to = conv.contactPhone || conv.contactWaUserId;
  if (!to) return false;

  const { draft } = await draftReplyForConversation({
    workspaceId: params.workspaceId,
    conversationId: params.conversationId,
    mode: "auto_reply",
  });

  if (!draft.trim()) return false;

  // Atomic cap claim
  const [claimed] = await db
    .update(conversations)
    .set({
      aiReplyCount: sql`${conversations.aiReplyCount} + 1`,
      lastMessageText: draft.slice(0, 240),
      lastMessageAt: new Date(),
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(conversations.id, conv.id),
        sql`${conversations.aiReplyCount} < ${config.autoReplyMaxPerConversation}`,
      ),
    )
    .returning({ id: conversations.id });

  if (!claimed) return false;

  const [msgRow] = await db
    .insert(messages)
    .values({
      workspaceId: params.workspaceId,
      conversationId: conv.id,
      channelId: conv.channelId,
      direction: "outbound",
      senderType: "ai",
      contentType: "text",
      contentText: draft,
      status: "queued",
    })
    .returning({ id: messages.id });

  await getOutboundMessageQueue().add("ai-auto-reply", {
    workspaceId: params.workspaceId,
    channelId: conv.channelId,
    conversationId: conv.id,
    messageRowId: msgRow.id,
    input: { to, type: "text", text: draft },
  });

  await publishWorkspaceEvent(params.workspaceId, {
    type: "message.created",
    conversationId: conv.id,
    messageId: msgRow.id,
    direction: "outbound",
  });

  return true;
}
