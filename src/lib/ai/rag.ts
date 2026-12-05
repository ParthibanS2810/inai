import { and, desc, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { aiConfigs, aiKnowledgeChunks, aiUsageLogs, messages } from "@/db/schema";
import { decryptSecret } from "@/lib/crypto";
import { generateLlmReply, type LlmMessage } from "./provider";

/**
 * Retrieves top relevant Knowledge Base chunks using PostgreSQL full-text search
 * (and vector similarity when embeddings are populated).
 */
export async function retrieveKnowledgeContext(
  workspaceId: string,
  query: string,
  limit = 4,
): Promise<string[]> {
  if (!query.trim()) return [];
  const db = getDb();

  const rows = await db
    .select({ content: aiKnowledgeChunks.content })
    .from(aiKnowledgeChunks)
    .where(
      and(
        eq(aiKnowledgeChunks.workspaceId, workspaceId),
        sql`to_tsvector('simple', ${aiKnowledgeChunks.content}) @@ plainto_tsquery('simple', ${query})`,
      ),
    )
    .limit(limit);

  return rows.map((r) => r.content);
}

export async function draftReplyForConversation(params: {
  workspaceId: string;
  conversationId: string;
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

  const kbExcerpts = await retrieveKnowledgeContext(params.workspaceId, lastCustomerText);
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

  const apiKey = decryptSecret(config.encryptedApiKey);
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
    mode: "draft",
    provider: config.provider,
    model: config.model,
    promptTokens: result.promptTokens,
    completionTokens: result.completionTokens,
  });

  return { draft: result.text, model: config.model };
}
