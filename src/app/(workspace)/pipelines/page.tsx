import { PipelineBoard } from "@/components/pipelines/pipeline-board";
import { canEditContacts } from "@/lib/rbac";
import { requireWorkspaceRole } from "@/lib/workspace";

export default async function PipelinesPage() {
  const ctx = await requireWorkspaceRole("viewer");
  return <PipelineBoard canEdit={canEditContacts(ctx.role)} />;
}
