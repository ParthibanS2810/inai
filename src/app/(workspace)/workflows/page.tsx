import { WorkflowsPanel } from "@/components/workflows/workflows-panel";
import { canSendMessages } from "@/lib/rbac";
import { requireWorkspaceRole } from "@/lib/workspace";

export default async function WorkflowsPage() {
  const ctx = await requireWorkspaceRole("viewer");
  return <WorkflowsPanel canEdit={canSendMessages(ctx.role)} />;
}
