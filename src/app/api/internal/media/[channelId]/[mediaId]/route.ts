import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { channels } from "@/db/schema";
import { decryptSecret } from "@/lib/crypto";
import { getWhatsAppProvider } from "@/lib/whatsapp/registry";
import { ForbiddenError, requireWorkspaceRole, UnauthorizedError } from "@/lib/workspace";

export async function GET(
  _request: Request,
  context: { params: Promise<{ channelId: string; mediaId: string }> },
) {
  try {
    const ctx = await requireWorkspaceRole("viewer");
    const { channelId, mediaId } = await context.params;
    const db = getDb();

    const [channel] = await db
      .select({
        provider: channels.provider,
        externalChannelId: channels.externalChannelId,
        encryptedAccessToken: channels.encryptedAccessToken,
      })
      .from(channels)
      .where(and(eq(channels.id, channelId), eq(channels.workspaceId, ctx.workspaceId)))
      .limit(1);

    if (!channel) {
      return NextResponse.json({ error: "Channel not found" }, { status: 404 });
    }

    const provider = getWhatsAppProvider(channel.provider);
    const accessToken = decryptSecret(channel.encryptedAccessToken);
    const { buffer, mimeType } = await provider.downloadMedia(
      { externalChannelId: channel.externalChannelId, accessToken },
      mediaId,
    );

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": mimeType,
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    return NextResponse.json({ error: "Failed to fetch media" }, { status: 502 });
  }
}
