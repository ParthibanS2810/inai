import { asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { customFields } from "@/db/schema";
import { ForbiddenError, requireWorkspaceRole, UnauthorizedError } from "@/lib/workspace";

const fieldSchema = z.object({
  name: z.string().trim().min(1).max(60),
  fieldType: z.enum(["text", "number", "select", "date", "boolean"]).default("text"),
  options: z.array(z.string()).default([]),
});

export async function GET() {
  try {
    const ctx = await requireWorkspaceRole("viewer");
    const db = getDb();
    const rows = await db
      .select()
      .from(customFields)
      .where(eq(customFields.workspaceId, ctx.workspaceId))
      .orderBy(asc(customFields.name));

    return NextResponse.json({ customFields: rows });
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
    const parsed = fieldSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid custom field payload" }, { status: 400 });
    }

    const db = getDb();
    const [created] = await db
      .insert(customFields)
      .values({
        workspaceId: ctx.workspaceId,
        name: parsed.data.name,
        fieldType: parsed.data.fieldType,
        options: parsed.data.options,
      })
      .onConflictDoNothing()
      .returning();

    if (!created) {
      return NextResponse.json({ error: "Custom field already exists" }, { status: 409 });
    }

    return NextResponse.json({ customField: created }, { status: 201 });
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
