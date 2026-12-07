import { InboxWorkspace } from "@/components/inbox/inbox-workspace";
import { canSendMessages } from "@/lib/rbac";
import { requireWorkspaceRole } from "@/lib/workspace";

export default async function InboxPage({
  searchParams,
}: {
  searchParams: Promise<{ c?: string }>;
}) {
  const ctx = await requireWorkspaceRole("viewer");
  const { c } = await searchParams;
  return <InboxWorkspace canSend={canSendMessages(ctx.role)} initialConversationId={c ?? null} />;
}
