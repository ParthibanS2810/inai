import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { invitation, member, session as sessionTable } from "@/db/schema";
import { getAuth } from "@/lib/auth";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const reqHeaders = await headers();
  const authSession = await getAuth().api.getSession({ headers: reqHeaders });
  if (!authSession?.user) {
    return NextResponse.json({ error: "Please sign in first" }, { status: 401 });
  }

  const { id } = await context.params;
  const db = getDb();

  const [inv] = await db
    .select()
    .from(invitation)
    .where(and(eq(invitation.id, id), eq(invitation.status, "pending")))
    .limit(1);

  if (!inv || inv.expiresAt < new Date()) {
    return NextResponse.json({ error: "Invitation is invalid or expired" }, { status: 404 });
  }

  await db
    .insert(member)
    .values({
      id: crypto.randomUUID(),
      organizationId: inv.organizationId,
      userId: authSession.user.id,
      role: inv.role,
    })
    .onConflictDoNothing();

  await db.update(invitation).set({ status: "accepted" }).where(eq(invitation.id, inv.id));

  await db
    .update(sessionTable)
    .set({ activeOrganizationId: inv.organizationId })
    .where(eq(sessionTable.id, authSession.session.id));

  return NextResponse.json({ joined: true, workspaceId: inv.organizationId });
}
