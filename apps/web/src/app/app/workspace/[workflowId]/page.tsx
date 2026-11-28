import { notFound } from "next/navigation";
import { WorkspaceShell } from "@/components/workspace/workspace-shell";
import { getWorkflow, listWorkflows } from "@/lib/workflow/store";

export const dynamic = "force-dynamic";

export default async function WorkflowEditorPage({
  params,
}: {
  params: Promise<{ workflowId: string }>;
}) {
  const { workflowId } = await params;
  const workflow = getWorkflow(decodeURIComponent(workflowId));
  if (!workflow) {
    notFound();
  }
  const allWorkflows = listWorkflows();

  return <WorkspaceShell initialWorkflow={workflow} initialWorkflows={allWorkflows} />;
}
