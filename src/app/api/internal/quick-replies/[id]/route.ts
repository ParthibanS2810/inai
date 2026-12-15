import { and, eq, ne } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { quickReplies } from "@/db/schema";
import { handleInternalApiError, isValidUuid } from "@/lib/api-error";
import { normalizeShortcut } from "@/lib/quick-replies";
import { requireWorkspaceRole } from "@/lib/workspace";

const updateQuickReplySchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  shortcut: z.string().trim().max(64).optional().nullable(),
  category: z.string().trim().max(48).optional().nullable(),
  contentText: z.string().trim().min(1).max(4096).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireWorkspaceRole("agent");
    const { id } = await context.params;
    if (!isValidUuid(id)) {
      return NextResponse.json({ error: "Invalid quick reply ID" }, { status: 400 });
    }

    const body = await request.json().catch(() => null);
    const parsed = updateQuickReplySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid quick reply update", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const db = getDb();
    const updates: Partial<typeof quickReplies.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (parsed.data.title !== undefined) updates.title = parsed.data.title;
    if (parsed.data.contentText !== undefined) updates.contentText = parsed.data.contentText;
    if (parsed.data.category !== undefined) {
      updates.category = parsed.data.category?.trim() || null;
    }

    if (parsed.data.shortcut !== undefined) {
      const normalized = normalizeShortcut(parsed.data.shortcut);
      if (normalized) {
        const [conflict] = await db
          .select({ id: quickReplies.id })
          .from(quickReplies)
          .where(
            and(
              eq(quickReplies.workspaceId, ctx.workspaceId),
              eq(quickReplies.shortcut, normalized),
              ne(quickReplies.id, id),
            ),
          )
          .limit(1);

        if (conflict) {
          return NextResponse.json(
            { error: `Shortcut /${normalized} is already in use` },
            { status: 409 },
          );
        }
      }
      updates.shortcut = normalized;
    }

    const [updated] = await db
      .update(quickReplies)
      .set(updates)
      .where(and(eq(quickReplies.id, id), eq(quickReplies.workspaceId, ctx.workspaceId)))
      .returning({
        id: quickReplies.id,
        title: quickReplies.title,
        shortcut: quickReplies.shortcut,
        category: quickReplies.category,
        contentText: quickReplies.contentText,
        createdAt: quickReplies.createdAt,
        updatedAt: quickReplies.updatedAt,
      });

    if (!updated) {
      return NextResponse.json({ error: "Quick reply not found" }, { status: 404 });
    }

    return NextResponse.json({ quickReply: updated });
  } catch (error) {
    return handleInternalApiError(error);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireWorkspaceRole("agent");
    const { id } = await context.params;
    if (!isValidUuid(id)) {
      return NextResponse.json({ error: "Invalid quick reply ID" }, { status: 400 });
    }

    const db = getDb();
    const deleted = await db
      .delete(quickReplies)
      .where(and(eq(quickReplies.id, id), eq(quickReplies.workspaceId, ctx.workspaceId)))
      .returning({ id: quickReplies.id });

    if (deleted.length === 0) {
      return NextResponse.json({ error: "Quick reply not found" }, { status: 404 });
    }

    return NextResponse.json({ deleted: true, id });
  } catch (error) {
    return handleInternalApiError(error);
  }
}
