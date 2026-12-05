import { eq } from "drizzle-orm";
import { AiCopilotPanel } from "@/components/ai/ai-copilot-panel";
import { getDb } from "@/db";
import { aiConfigs } from "@/db/schema";
import { canManageChannels } from "@/lib/rbac";
import { requireWorkspaceRole } from "@/lib/workspace";

export default async function AiPage() {
  const ctx = await requireWorkspaceRole("viewer");
  const db = getDb();

  const [config] = await db
    .select({
      provider: aiConfigs.provider,
      model: aiConfigs.model,
      baseUrl: aiConfigs.baseUrl,
      systemPrompt: aiConfigs.systemPrompt,
      autoReplyEnabled: aiConfigs.autoReplyEnabled,
      autoReplyMaxPerConversation: aiConfigs.autoReplyMaxPerConversation,
    })
    .from(aiConfigs)
    .where(eq(aiConfigs.workspaceId, ctx.workspaceId))
    .limit(1);

  return (
    <AiCopilotPanel
      initialConfig={config ?? null}
      canManage={canManageChannels(ctx.role)}
    />
  );
}
