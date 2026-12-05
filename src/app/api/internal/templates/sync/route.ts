import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { channels, messageTemplates } from "@/db/schema";
import { decryptSecret } from "@/lib/crypto";
import { ForbiddenError, requireWorkspaceRole, UnauthorizedError } from "@/lib/workspace";

const syncSchema = z.object({
  channelId: z.string().uuid(),
});

export async function POST(request: Request) {
  try {
    const ctx = await requireWorkspaceRole("admin");
    const body = await request.json().catch(() => null);
    const parsed = syncSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid channelId" }, { status: 400 });
    }

    const db = getDb();
    const [ch] = await db
      .select()
      .from(channels)
      .where(
        and(eq(channels.id, parsed.data.channelId), eq(channels.workspaceId, ctx.workspaceId)),
      )
      .limit(1);

    if (!ch) {
      return NextResponse.json({ error: "Channel not found" }, { status: 404 });
    }
    if (!ch.wabaId) {
      return NextResponse.json(
        { error: "Channel must have a WABA ID configured to sync Meta templates" },
        { status: 400 },
      );
    }

    const accessToken = decryptSecret(ch.encryptedAccessToken);
    const res = await fetch(
      `https://graph.facebook.com/v21.0/${ch.wabaId}/message_templates?limit=100`,
      {
        signal: AbortSignal.timeout(15_000),
        headers: { Authorization: `Bearer ${accessToken}` },
      },
    );

    const data = (await res.json()) as {
      data?: Array<{
        name?: string;
        category?: string;
        language?: string;
        status?: string;
        components?: Array<{ type?: string; text?: string }>;
      }>;
      error?: { message?: string };
    };

    if (!res.ok) {
      return NextResponse.json(
        { error: data.error?.message ?? "Meta template sync failed" },
        { status: 502 },
      );
    }

    let syncedCount = 0;
    for (const tpl of data.data ?? []) {
      if (!tpl.name) continue;
      const bodyComp = tpl.components?.find((c) => c.type === "BODY");
      const footerComp = tpl.components?.find((c) => c.type === "FOOTER");

      await db
        .insert(messageTemplates)
        .values({
          workspaceId: ctx.workspaceId,
          channelId: ch.id,
          name: tpl.name,
          category: tpl.category ?? "MARKETING",
          language: tpl.language ?? "en_US",
          bodyText: bodyComp?.text ?? tpl.name,
          footerText: footerComp?.text ?? null,
          status: tpl.status ?? "APPROVED",
        })
        .onConflictDoUpdate({
          target: [messageTemplates.channelId, messageTemplates.name, messageTemplates.language],
          set: {
            bodyText: bodyComp?.text ?? tpl.name,
            footerText: footerComp?.text ?? null,
            status: tpl.status ?? "APPROVED",
            updatedAt: new Date(),
          },
        });
      syncedCount += 1;
    }

    return NextResponse.json({ syncedCount });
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
