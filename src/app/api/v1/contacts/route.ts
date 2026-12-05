import { and, desc, eq, lt, or, type SQL } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { contacts } from "@/db/schema";
import { ApiAuthError, requireApiKey } from "@/lib/api-keys";
import { decodeCursor, encodeCursor } from "@/lib/pagination";
import { normalizePhone } from "@/lib/whatsapp/phone";

const createContactSchema = z.object({
  name: z.string().trim().min(1).max(120),
  phone: z.string().trim().min(4).max(32),
  email: z.string().email().optional().nullable(),
  company: z.string().trim().max(120).optional().nullable(),
});

export async function GET(request: Request) {
  try {
    const ctx = await requireApiKey(request, "contacts:read");
    const { searchParams } = new URL(request.url);
    const limit = Math.min(Math.max(Number(searchParams.get("limit") ?? 40), 1), 100);
    const cursor = decodeCursor(searchParams.get("cursor"));

    const conditions: SQL[] = [eq(contacts.workspaceId, ctx.workspaceId)];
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
    if (error instanceof ApiAuthError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    throw error;
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireApiKey(request, "contacts:write");
    const body = await request.json().catch(() => null);
    const parsed = createContactSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid contact payload" }, { status: 400 });
    }

    const phoneNormalized = normalizePhone(parsed.data.phone);
    if (!phoneNormalized) {
      return NextResponse.json({ error: "Phone must contain digits" }, { status: 400 });
    }

    const db = getDb();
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
    if (error instanceof ApiAuthError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    throw error;
  }
}
