import { and, desc, eq, isNull } from "drizzle-orm";
import { ApiKeysPanel } from "@/components/settings/api-keys-panel";
import { ChannelsPanel } from "@/components/settings/channels-panel";
import { TeamPanel } from "@/components/settings/team-panel";
import { getDb } from "@/db";
import { apiKeys, channels } from "@/db/schema";
import { canManageChannels } from "@/lib/rbac";
import { requireWorkspaceRole } from "@/lib/workspace";

export default async function SettingsPage() {
  const ctx = await requireWorkspaceRole("viewer");
  const db = getDb();
  const canManage = canManageChannels(ctx.role);

  const [channelRows, apiKeyRows] = await Promise.all([
    db
      .select({
        id: channels.id,
        name: channels.name,
        provider: channels.provider,
        externalChannelId: channels.externalChannelId,
        wabaId: channels.wabaId,
        displayPhone: channels.displayPhone,
        status: channels.status,
        mirrorInboundMedia: channels.mirrorInboundMedia,
      })
      .from(channels)
      .where(eq(channels.workspaceId, ctx.workspaceId))
      .orderBy(desc(channels.connectedAt)),
    canManage
      ? db
          .select({
            id: apiKeys.id,
            name: apiKeys.name,
            keyPrefix: apiKeys.keyPrefix,
            scopes: apiKeys.scopes,
            createdAt: apiKeys.createdAt,
          })
          .from(apiKeys)
          .where(and(eq(apiKeys.workspaceId, ctx.workspaceId), isNull(apiKeys.revokedAt)))
          .orderBy(desc(apiKeys.createdAt))
      : Promise.resolve([]),
  ]);

  return (
    <div className="max-w-3xl space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <p className="text-sm text-zinc-500">
          Manage workspace <span className="font-medium">{ctx.workspaceName}</span>, WhatsApp
          channels, and API keys.
        </p>
      </div>

      <ChannelsPanel initialChannels={channelRows} canManage={canManage} />
      <TeamPanel canManage={canManage} />
      <ApiKeysPanel initialKeys={apiKeyRows} canManage={canManage} />
    </div>
  );
}
