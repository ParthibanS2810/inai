import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { contacts } from "@/db/schema";
import { parseVcfContacts } from "@/lib/contacts/vcf";
import { ForbiddenError, requireWorkspaceRole, UnauthorizedError } from "@/lib/workspace";

const MAX_VCF_BYTES = 2 * 1024 * 1024; // 2 MB
const INSERT_BATCH_SIZE = 200;

export async function POST(request: Request) {
  try {
    const ctx = await requireWorkspaceRole("agent");
    const contentType = request.headers.get("content-type") ?? "";
    let vcfText = "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("file");
      if (!(file instanceof File)) {
        return NextResponse.json({ error: "Missing .vcf file" }, { status: 400 });
      }
      if (file.size > MAX_VCF_BYTES) {
        return NextResponse.json({ error: "VCF file exceeds 2 MB limit" }, { status: 413 });
      }
      vcfText = await file.text();
    } else {
      const body = (await request.json().catch(() => null)) as { vcfText?: unknown } | null;
      if (!body || typeof body.vcfText !== "string") {
        return NextResponse.json({ error: "Invalid VCF payload" }, { status: 400 });
      }
      if (Buffer.byteLength(body.vcfText, "utf8") > MAX_VCF_BYTES) {
        return NextResponse.json({ error: "VCF payload exceeds 2 MB limit" }, { status: 413 });
      }
      vcfText = body.vcfText;
    }

    const parsed = parseVcfContacts(vcfText);
    if (parsed.length === 0) {
      return NextResponse.json(
        { error: "No valid contacts with phone numbers found in .vcf file" },
        { status: 400 },
      );
    }

    const db = getDb();
    let importedCount = 0;

    for (let i = 0; i < parsed.length; i += INSERT_BATCH_SIZE) {
      const batch = parsed.slice(i, i + INSERT_BATCH_SIZE);
      const inserted = await db
        .insert(contacts)
        .values(
          batch.map((c) => ({
            workspaceId: ctx.workspaceId,
            name: c.name.slice(0, 120),
            phone: c.phone.slice(0, 32),
            phoneNormalized: c.phoneNormalized,
            email: c.email,
            company: c.company ? c.company.slice(0, 120) : null,
          })),
        )
        .onConflictDoNothing()
        .returning({ id: contacts.id });

      importedCount += inserted.length;
    }

    return NextResponse.json({
      totalParsed: parsed.length,
      importedCount,
      skippedCount: parsed.length - importedCount,
    });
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
