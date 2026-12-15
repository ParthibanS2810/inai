import { and, asc, eq, ilike, or } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { quickReplies } from "@/db/schema";
import { handleInternalApiError } from "@/lib/api-error";
import { normalizeShortcut } from "@/lib/quick-replies";
import { requireWorkspaceRole } from "@/lib/workspace";

const createQuickReplySchema = z.object({
  title: z.string().trim().min(1).max(120),
  shortcut: z.string().trim().max(64).optional().nullable(),
  category: z.string().trim().max(48).optional().nullable(),
  contentText: z.string().trim().min(1).max(4096),
});

export async function GET(request: Request) {
  try {
    const ctx = await requireWorkspaceRole("viewer");
    const db = getDb();
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.trim();

    const whereClause = q
      ? and(
          eq(quickReplies.workspaceId, ctx.workspaceId),
          or(
            ilike(quickReplies.title, `%${q}%`),
            ilike(quickReplies.shortcut, `%${q}%`),
            ilike(quickReplies.contentText, `%${q}%`),
          ),
        )
      : eq(quickReplies.workspaceId, ctx.workspaceId);

    const rows = await db
      .select({
        id: quickReplies.id,
        title: quickReplies.title,
        shortcut: quickReplies.shortcut,
        category: quickReplies.category,
        contentText: quickReplies.contentText,
        createdAt: quickReplies.createdAt,
        updatedAt: quickReplies.updatedAt,
      })
      .from(quickReplies)
      .where(whereClause)
      .orderBy(asc(quickReplies.title))
      .limit(200);

    return NextResponse.json({ quickReplies: rows });
  } catch (error) {
    return handleInternalApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireWorkspaceRole("agent");
    const body = await request.json().catch(() => null);
    const parsed = createQuickReplySchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid quick reply payload", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const normalizedShortcut = normalizeShortcut(parsed.data.shortcut);
    const category = parsed.data.category?.trim() || null;
    const db = getDb();

    if (normalizedShortcut) {
      const [existing] = await db
        .select({ id: quickReplies.id })
        .from(quickReplies)
        .where(
          and(
            eq(quickReplies.workspaceId, ctx.workspaceId),
            eq(quickReplies.shortcut, normalizedShortcut),
          ),
        )
        .limit(1);

      if (existing) {
        return NextResponse.json(
          { error: `Shortcut /${normalizedShortcut} is already in use` },
          { status: 409 },
        );
      }
    }

    const [created] = await db
      .insert(quickReplies)
      .values({
        workspaceId: ctx.workspaceId,
        createdBy: ctx.userId,
        title: parsed.data.title,
        shortcut: normalizedShortcut,
        category,
        kind: "text",
        contentText: parsed.data.contentText,
      })
      .returning({
        id: quickReplies.id,
        title: quickReplies.title,
        shortcut: quickReplies.shortcut,
        category: quickReplies.category,
        contentText: quickReplies.contentText,
        createdAt: quickReplies.createdAt,
        updatedAt: quickReplies.updatedAt,
      });

    return NextResponse.json({ quickReply: created }, { status: 201 });
  } catch (error) {
    return handleInternalApiError(error);
  }
}
