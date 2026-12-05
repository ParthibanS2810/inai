import { and, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { contactNotes, contacts } from "@/db/schema";
import { ForbiddenError, requireWorkspaceRole, UnauthorizedError } from "@/lib/workspace";

const noteSchema = z.object({
  body: z.string().trim().min(1).max(2000),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireWorkspaceRole("viewer");
    const { id: contactId } = await context.params;
    const db = getDb();

    const rows = await db
      .select()
      .from(contactNotes)
      .where(
        and(eq(contactNotes.workspaceId, ctx.workspaceId), eq(contactNotes.contactId, contactId)),
      )
      .orderBy(desc(contactNotes.createdAt))
      .limit(50);

    return NextResponse.json({ notes: rows });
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

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireWorkspaceRole("agent");
    const { id: contactId } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = noteSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid note" }, { status: 400 });
    }

    const db = getDb();
    const [contact] = await db
      .select({ id: contacts.id })
      .from(contacts)
      .where(and(eq(contacts.id, contactId), eq(contacts.workspaceId, ctx.workspaceId)))
      .limit(1);

    if (!contact) {
      return NextResponse.json({ error: "Contact not found" }, { status: 404 });
    }

    const [created] = await db
      .insert(contactNotes)
      .values({
        workspaceId: ctx.workspaceId,
        contactId,
        authorId: ctx.userId,
        body: parsed.data.body,
      })
      .returning();

    return NextResponse.json({ note: created }, { status: 201 });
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
