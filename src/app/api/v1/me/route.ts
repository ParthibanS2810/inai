import { NextResponse } from "next/server";
import { ApiAuthError, requireApiKey } from "@/lib/api-keys";

export async function GET(request: Request) {
  try {
    const ctx = await requireApiKey(request);
    return NextResponse.json({
      workspaceId: ctx.workspaceId,
      scopes: ctx.scopes,
    });
  } catch (error) {
    if (error instanceof ApiAuthError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    throw error;
  }
}
