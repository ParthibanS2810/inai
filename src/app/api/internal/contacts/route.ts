import { and, desc, eq, ilike, lt, or, type SQL } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { contacts } from "@/db/schema";
import { decodeCursor, encodeCursor } from "@/lib/pagination";
import { normalizePhone } from "@/lib/whatsapp/phone";
import { ForbiddenError, requireWorkspaceRole, UnauthorizedError } from "@/lib/workspace";

const createContactSchema = z.object({
  name: z.string().trim().min(1).max(120),
  phone: z.string().trim().min(4).max(32),
  email: z.string().email().optional().nullable(),
  company: z.string().trim().max(120).optional().nullable(),
});

export async function GET(request: Request) {
  try {
    const ctx = await requireWorkspaceRole("viewer");
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.trim();
    const limit = Math.min(Math.max(Number(searchParams.get("limit") ?? 40), 1), 100);
    const cursor = decodeCursor(searchParams.get("cursor"));

    const conditions: SQL[] = [eq(contacts.workspaceId, ctx.workspaceId)];
    if (q) {
      const pattern = `%${q}%`;
      conditions.push(
        or(
          ilike(contacts.name, pattern),
          ilike(contacts.phone, pattern),
          ilike(contacts.email, pattern),
          ilike(contacts.company, pattern),
        )!,
      );
    }
    if (cursor) {
      conditions.push(
        or(
          lt(contacts.createdAt, cursor.ts),
          and(eq(contacts.createdAt, cursor.ts), lt(contacts.id, cursor.id)),
        )!,
      );
    }

    const db = getDb();
    const rows = await db
      .select()
      .from(contacts)
      .where(and(...conditions))
      .orderBy(desc(contacts.createdAt), desc(contacts.id))
      .limit(limit + 1);

    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;
    const last = items[items.length - 1];
    const nextCursor = hasMore && last ? encodeCursor(last.createdAt, last.id) : null;

    return NextResponse.json({ contacts: items, nextCursor });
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
    const ctx = await requireWorkspaceRole("agent");
    const body = await request.json().catch(() => null);
    const parsed = createContactSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid contact payload", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const phoneNormalized = normalizePhone(parsed.data.phone);
    if (!phoneNormalized) {
      return NextResponse.json({ error: "Phone must contain digits" }, { status: 400 });
    }

    const db = getDb();
    const existing = await db
      .select({ id: contacts.id })
      .from(contacts)
      .where(
        and(
          eq(contacts.workspaceId, ctx.workspaceId),
          eq(contacts.phoneNormalized, phoneNormalized),
        ),
      )
      .limit(1);

    if (existing.length > 0) {
      return NextResponse.json(
        { error: "Contact with this phone already exists" },
        { status: 409 },
      );
    }

    const [created] = await db
      .insert(contacts)
      .values({
        workspaceId: ctx.workspaceId,
        name: parsed.data.name,
        phone: parsed.data.phone,
        phoneNormalized,
        email: parsed.data.email ?? null,
        company: parsed.data.company ?? null,
      })
      .returning();

    return NextResponse.json({ contact: created }, { status: 201 });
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
