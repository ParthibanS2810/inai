import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { invitation } from "@/db/schema";
import { getEnv } from "@/lib/env";
import { ForbiddenError, requireWorkspaceRole, UnauthorizedError } from "@/lib/workspace";

const inviteSchema = z.object({
  email: z.string().email(),
  role: z.enum(["admin", "agent", "viewer"]).default("agent"),
});

export async function POST(request: Request) {
  try {
    const ctx = await requireWorkspaceRole("admin");
    const body = await request.json().catch(() => null);
    const parsed = inviteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid invitation payload" }, { status: 400 });
    }

    const id = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const db = getDb();

    const [created] = await db
      .insert(invitation)
      .values({
        id,
        organizationId: ctx.workspaceId,
        email: parsed.data.email.toLowerCase(),
        role: parsed.data.role,
        status: "pending",
        expiresAt,
        inviterId: ctx.userId,
      })
      .returning();

    const baseUrl = getEnv().APP_URL.replace(/\/$/, "");
    return NextResponse.json(
      {
        invitation: created,
        inviteUrl: `${baseUrl}/join/${created.id}`,
      },
      { status: 201 },
    );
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

export async function DELETE(request: Request) {
  try {
    const ctx = await requireWorkspaceRole("admin");
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Missing invitation id" }, { status: 400 });
    }

    const db = getDb();
    await db
      .delete(invitation)
      .where(and(eq(invitation.id, id), eq(invitation.organizationId, ctx.workspaceId)));

    return NextResponse.json({ deleted: true });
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
