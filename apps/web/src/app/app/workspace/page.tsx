import { WorkspaceShell } from "@/components/workspace/workspace-shell";
import { createSmartInferenceRoutePreset } from "@/lib/workflow/presets";
import { getWorkflow, listWorkflows } from "@/lib/workflow/store";
import type { ModelNodeConfig, WorkflowDefinition } from "@/lib/workflow/types";

export const dynamic = "force-dynamic";

export default async function AppWorkspacePage({
  searchParams,
}: {
  searchParams: Promise<{ provider?: string; model?: string }>;
}) {
  const sp = await searchParams;
  const workflows = listWorkflows();
  const baseWorkflow =
    getWorkflow("smart-inference-route") ??
    workflows[0] ??
    createSmartInferenceRoutePreset();

  let initialWorkflow: WorkflowDefinition = baseWorkflow;
  if (sp.provider && sp.model) {
    let applied = false;
    initialWorkflow = {
      ...baseWorkflow,
      nodes: baseWorkflow.nodes.map((node) => {
        if (!applied && node.type === "model") {
          applied = true;
          const cfg = node.data.config as ModelNodeConfig;
          return {
            ...node,
            data: {
              ...node.data,
              config: {
                ...cfg,
                providerId: sp.provider as ModelNodeConfig["providerId"],
                modelId: sp.model as string,
              },
            },
          };
        }
        return node;
      }),
    };
  }

  return (
    <WorkspaceShell
      initialWorkflow={initialWorkflow}
      initialWorkflows={workflows}
    />
  );
}
