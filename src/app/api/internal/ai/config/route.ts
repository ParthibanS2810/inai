import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { aiConfigs } from "@/db/schema";
import { encryptSecret } from "@/lib/crypto";
import { ForbiddenError, requireWorkspaceRole, UnauthorizedError } from "@/lib/workspace";

const upsertSchema = z.object({
  provider: z.enum(["openai", "anthropic", "openai_compatible"]).default("openai"),
  model: z.string().trim().min(1).max(120),
  baseUrl: z.string().url().optional().nullable(),
  apiKey: z.string().trim().min(1),
  systemPrompt: z.string().trim().min(1).max(4000),
  autoReplyEnabled: z.boolean().default(false),
  autoReplyMaxPerConversation: z.coerce.number().int().min(1).max(20).default(5),
});

export async function GET() {
  try {
    const ctx = await requireWorkspaceRole("viewer");
    const db = getDb();

    // Never return encryptedApiKey to client
    const [config] = await db
      .select({
        id: aiConfigs.id,
        provider: aiConfigs.provider,
        model: aiConfigs.model,
        baseUrl: aiConfigs.baseUrl,
        systemPrompt: aiConfigs.systemPrompt,
        autoReplyEnabled: aiConfigs.autoReplyEnabled,
        autoReplyMaxPerConversation: aiConfigs.autoReplyMaxPerConversation,
        updatedAt: aiConfigs.updatedAt,
      })
      .from(aiConfigs)
      .where(eq(aiConfigs.workspaceId, ctx.workspaceId))
      .limit(1);

    return NextResponse.json({ config: config ?? null });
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
    const parsed = upsertSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid AI config payload" }, { status: 400 });
    }

    const db = getDb();
    const encryptedApiKey = encryptSecret(parsed.data.apiKey);

    const [saved] = await db
      .insert(aiConfigs)
      .values({
        workspaceId: ctx.workspaceId,
        provider: parsed.data.provider,
        model: parsed.data.model,
        baseUrl: parsed.data.baseUrl ?? null,
        encryptedApiKey,
        systemPrompt: parsed.data.systemPrompt,
        autoReplyEnabled: parsed.data.autoReplyEnabled,
        autoReplyMaxPerConversation: parsed.data.autoReplyMaxPerConversation,
      })
      .onConflictDoUpdate({
        target: [aiConfigs.workspaceId],
        set: {
          provider: parsed.data.provider,
          model: parsed.data.model,
          baseUrl: parsed.data.baseUrl ?? null,
          encryptedApiKey,
          systemPrompt: parsed.data.systemPrompt,
          autoReplyEnabled: parsed.data.autoReplyEnabled,
          autoReplyMaxPerConversation: parsed.data.autoReplyMaxPerConversation,
          updatedAt: new Date(),
        },
      })
      .returning({
        id: aiConfigs.id,
        provider: aiConfigs.provider,
        model: aiConfigs.model,
        baseUrl: aiConfigs.baseUrl,
        systemPrompt: aiConfigs.systemPrompt,
        autoReplyEnabled: aiConfigs.autoReplyEnabled,
        autoReplyMaxPerConversation: aiConfigs.autoReplyMaxPerConversation,
      });

    return NextResponse.json({ config: saved });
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
