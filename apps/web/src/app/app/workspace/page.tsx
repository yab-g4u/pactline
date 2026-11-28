import { WorkflowListClient } from "@/components/workspace/workflow-list-client";
import { listWorkflows } from "@/lib/workflow/store";

export const dynamic = "force-dynamic";

export default function AppWorkspaceListPage() {
  const workflows = listWorkflows();
  return <WorkflowListClient initialWorkflows={workflows} />;
}
