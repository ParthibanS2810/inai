import { InboxWorkspace } from "@/components/inbox/inbox-workspace";
import { canSendMessages } from "@/lib/rbac";
import { requireWorkspaceRole } from "@/lib/workspace";

export default async function InboxPage() {
  const ctx = await requireWorkspaceRole("viewer");
  return <InboxWorkspace canSend={canSendMessages(ctx.role)} />;
}
