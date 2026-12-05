import { eq } from "drizzle-orm";
import { BroadcastsPanel } from "@/components/broadcasts/broadcasts-panel";
import { getDb } from "@/db";
import { channels } from "@/db/schema";
import { canSendMessages } from "@/lib/rbac";
import { requireWorkspaceRole } from "@/lib/workspace";

export default async function BroadcastsPage() {
  const ctx = await requireWorkspaceRole("viewer");
  const db = getDb();

  const channelRows = await db
    .select({ id: channels.id, name: channels.name })
    .from(channels)
    .where(eq(channels.workspaceId, ctx.workspaceId));

  return <BroadcastsPanel channels={channelRows} canSend={canSendMessages(ctx.role)} />;
}
