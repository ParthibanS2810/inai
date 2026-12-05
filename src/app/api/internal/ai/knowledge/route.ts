import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { aiConfigs, aiKnowledgeChunks, aiKnowledgeDocuments } from "@/db/schema";
import { chunkText } from "@/lib/ai/chunker";
import { generateEmbedding } from "@/lib/ai/provider";
import { decryptSecret } from "@/lib/crypto";
import { ForbiddenError, requireWorkspaceRole, UnauthorizedError } from "@/lib/workspace";

const docSchema = z.object({
  title: z.string().trim().min(1).max(160),
  content: z.string().trim().min(10).max(50_000),
});

export async function GET() {
  try {
    const ctx = await requireWorkspaceRole("viewer");
    const db = getDb();

    const docs = await db
      .select({
        id: aiKnowledgeDocuments.id,
        title: aiKnowledgeDocuments.title,
        createdAt: aiKnowledgeDocuments.createdAt,
      })
      .from(aiKnowledgeDocuments)
      .where(eq(aiKnowledgeDocuments.workspaceId, ctx.workspaceId))
      .orderBy(desc(aiKnowledgeDocuments.createdAt));

    return NextResponse.json({ documents: docs });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    throw error;
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireWorkspaceRole("admin");
    const body = await request.json().catch(() => null);
    const parsed = docSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid knowledge document" }, { status: 400 });
    }

    const db = getDb();
    const [doc] = await db
      .insert(aiKnowledgeDocuments)
      .values({
        workspaceId: ctx.workspaceId,
        createdBy: ctx.userId,
        title: parsed.data.title,
        content: parsed.data.content,
      })
      .returning();

    const chunks = chunkText(parsed.data.content);
    if (chunks.length > 0) {
      const [aiCfg] = await db
        .select({
          provider: aiConfigs.provider,
          baseUrl: aiConfigs.baseUrl,
          encryptedApiKey: aiConfigs.encryptedApiKey,
        })
        .from(aiConfigs)
        .where(eq(aiConfigs.workspaceId, ctx.workspaceId))
        .limit(1);

      const apiKey =
        aiCfg && aiCfg.provider !== "anthropic" ? decryptSecret(aiCfg.encryptedApiKey) : null;

      const embeddings = await Promise.all(
        chunks.map((chunk) =>
          apiKey
            ? generateEmbedding({ apiKey, input: chunk, baseUrl: aiCfg?.baseUrl })
            : Promise.resolve(null),
        ),
      );

      await db.insert(aiKnowledgeChunks).values(
        chunks.map((content, chunkIndex) => ({
          workspaceId: ctx.workspaceId,
          documentId: doc.id,
          chunkIndex,
          content,
          embedding: embeddings[chunkIndex],
        })),
      );
    }

    return NextResponse.json({ document: doc, chunkCount: chunks.length }, { status: 201 });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    throw error;
  }
}
