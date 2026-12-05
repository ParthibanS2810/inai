import { and, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { channels, messageTemplates } from "@/db/schema";
import { ForbiddenError, requireWorkspaceRole, UnauthorizedError } from "@/lib/workspace";

const createTemplateSchema = z.object({
  channelId: z.string().uuid(),
  name: z.string().trim().min(1).max(120),
  category: z.enum(["MARKETING", "UTILITY", "AUTHENTICATION"]).default("MARKETING"),
  language: z.string().trim().min(2).max(16).default("en_US"),
  bodyText: z.string().trim().min(1).max(1024),
  footerText: z.string().trim().max(60).optional().nullable(),
});

export async function GET() {
  try {
    const ctx = await requireWorkspaceRole("viewer");
    const db = getDb();

    const rows = await db
      .select()
      .from(messageTemplates)
      .where(eq(messageTemplates.workspaceId, ctx.workspaceId))
      .orderBy(desc(messageTemplates.updatedAt));

    return NextResponse.json({ templates: rows });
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
    const parsed = createTemplateSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid template payload" }, { status: 400 });
    }

    const db = getDb();
    const [ch] = await db
      .select({ id: channels.id })
      .from(channels)
      .where(
        and(eq(channels.id, parsed.data.channelId), eq(channels.workspaceId, ctx.workspaceId)),
      )
      .limit(1);

    if (!ch) {
      return NextResponse.json({ error: "Channel not found" }, { status: 404 });
    }

    const [created] = await db
      .insert(messageTemplates)
      .values({
        workspaceId: ctx.workspaceId,
        channelId: ch.id,
        name: parsed.data.name,
        category: parsed.data.category,
        language: parsed.data.language,
        bodyText: parsed.data.bodyText,
        footerText: parsed.data.footerText ?? null,
      })
      .onConflictDoUpdate({
        target: [messageTemplates.channelId, messageTemplates.name, messageTemplates.language],
        set: {
          bodyText: parsed.data.bodyText,
          footerText: parsed.data.footerText ?? null,
          updatedAt: new Date(),
        },
      })
      .returning();

    return NextResponse.json({ template: created }, { status: 201 });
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
