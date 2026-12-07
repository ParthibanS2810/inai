import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { contacts } from "@/db/schema";
import { handleInternalApiError, isValidUuid } from "@/lib/api-error";
import { normalizePhone } from "@/lib/whatsapp/phone";
import { requireWorkspaceRole } from "@/lib/workspace";

const patchContactSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  phone: z.string().trim().min(4).max(32).optional(),
  email: z.string().email().nullable().optional(),
  company: z.string().trim().max(120).nullable().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireWorkspaceRole("agent");
    const { id } = await context.params;
    if (!isValidUuid(id)) {
      return NextResponse.json({ error: "Invalid contact ID" }, { status: 400 });
    }

    const body = await request.json().catch(() => null);
    const parsed = patchContactSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid contact update" }, { status: 400 });
    }

    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (parsed.data.name !== undefined) updates.name = parsed.data.name;
    if (parsed.data.email !== undefined) updates.email = parsed.data.email;
    if (parsed.data.company !== undefined) updates.company = parsed.data.company;
    if (parsed.data.phone !== undefined) {
      const norm = normalizePhone(parsed.data.phone);
      if (!norm) {
        return NextResponse.json({ error: "Phone must contain digits" }, { status: 400 });
      }
      updates.phone = parsed.data.phone;
      updates.phoneNormalized = norm;
    }

    const db = getDb();
    const [updated] = await db
      .update(contacts)
      .set(updates)
      .where(and(eq(contacts.id, id), eq(contacts.workspaceId, ctx.workspaceId)))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "Contact not found" }, { status: 404 });
    }

    return NextResponse.json({ contact: updated });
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
      return NextResponse.json({ error: "Invalid contact ID" }, { status: 400 });
    }

    const db = getDb();
    const deleted = await db
      .delete(contacts)
      .where(and(eq(contacts.id, id), eq(contacts.workspaceId, ctx.workspaceId)))
      .returning({ id: contacts.id });

    if (deleted.length === 0) {
      return NextResponse.json({ error: "Contact not found" }, { status: 404 });
    }

    return NextResponse.json({ deleted: true, id });
  } catch (error) {
    return handleInternalApiError(error);
  }
}
