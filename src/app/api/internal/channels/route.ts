import { and, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { channels } from "@/db/schema";
import { encryptSecret } from "@/lib/crypto";
import { ForbiddenError, requireWorkspaceRole, UnauthorizedError } from "@/lib/workspace";

const createChannelSchema = z.object({
  name: z.string().trim().min(1).max(80),
  provider: z.enum(["meta_cloud", "evolution"]).default("meta_cloud"),
  externalChannelId: z.string().trim().min(1).max(128),
  wabaId: z.string().trim().max(128).optional().nullable(),
  displayPhone: z.string().trim().max(32).optional().nullable(),
  accessToken: z.string().trim().min(1),
  verifyToken: z.string().trim().optional().nullable(),
  mirrorInboundMedia: z.boolean().default(true),
});

function handleAuthError(error: unknown) {
  if (error instanceof UnauthorizedError) {
    return NextResponse.json({ error: error.message }, { status: 401 });
  }
  if (error instanceof ForbiddenError) {
    return NextResponse.json({ error: error.message }, { status: 403 });
  }
  throw error;
}

export async function GET() {
  try {
    const ctx = await requireWorkspaceRole("viewer");
    const db = getDb();

    // Never select encryptedAccessToken or encryptedVerifyToken for client listing
    const rows = await db
      .select({
        id: channels.id,
        name: channels.name,
        provider: channels.provider,
        externalChannelId: channels.externalChannelId,
        wabaId: channels.wabaId,
        displayPhone: channels.displayPhone,
        status: channels.status,
        mirrorInboundMedia: channels.mirrorInboundMedia,
        connectedAt: channels.connectedAt,
      })
      .from(channels)
      .where(eq(channels.workspaceId, ctx.workspaceId))
      .orderBy(desc(channels.connectedAt));

    return NextResponse.json({ channels: rows });
  } catch (error) {
    return handleAuthError(error);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireWorkspaceRole("admin");
    const body = await request.json().catch(() => null);
    const parsed = createChannelSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid channel payload", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const db = getDb();
    const existing = await db
      .select({ id: channels.id })
      .from(channels)
      .where(
        and(
          eq(channels.provider, parsed.data.provider),
          eq(channels.externalChannelId, parsed.data.externalChannelId),
        ),
      )
      .limit(1);

    if (existing.length > 0) {
      return NextResponse.json(
        { error: "A channel with this provider and external ID is already connected." },
        { status: 409 },
      );
    }

    const [created] = await db
      .insert(channels)
      .values({
        workspaceId: ctx.workspaceId,
        name: parsed.data.name,
        provider: parsed.data.provider,
        externalChannelId: parsed.data.externalChannelId,
        wabaId: parsed.data.wabaId ?? null,
        displayPhone: parsed.data.displayPhone ?? null,
        encryptedAccessToken: encryptSecret(parsed.data.accessToken),
        encryptedVerifyToken: parsed.data.verifyToken
          ? encryptSecret(parsed.data.verifyToken)
          : null,
        mirrorInboundMedia: parsed.data.mirrorInboundMedia,
      })
      .returning({
        id: channels.id,
        name: channels.name,
        provider: channels.provider,
        externalChannelId: channels.externalChannelId,
        wabaId: channels.wabaId,
        displayPhone: channels.displayPhone,
        status: channels.status,
        mirrorInboundMedia: channels.mirrorInboundMedia,
        connectedAt: channels.connectedAt,
      });

    return NextResponse.json({ channel: created }, { status: 201 });
  } catch (error) {
    return handleAuthError(error);
  }
}
