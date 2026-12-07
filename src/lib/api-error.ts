import { NextResponse } from "next/server";
import { ForbiddenError, UnauthorizedError } from "./workspace";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: string | null | undefined): value is string {
  return Boolean(value && UUID_RE.test(value));
}

export function handleInternalApiError(error: unknown) {
  if (error instanceof UnauthorizedError) {
    return NextResponse.json({ error: error.message }, { status: 401 });
  }
  if (error instanceof ForbiddenError) {
    return NextResponse.json({ error: error.message }, { status: 403 });
  }

  const pgCode = (error as { code?: string } | null)?.code;
  if (pgCode === "22P02") {
    return NextResponse.json({ error: "Invalid identifier format" }, { status: 400 });
  }
  if (pgCode === "23505") {
    return NextResponse.json({ error: "Resource already exists" }, { status: 409 });
  }

  console.error("[api:internal] unexpected error:", error);
  return NextResponse.json({ error: "Internal server error" }, { status: 500 });
}
