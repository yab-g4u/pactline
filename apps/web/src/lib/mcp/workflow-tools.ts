import { executeWorkflow } from "../workflow/executor";
import { getExecution, getWorkflow, listExecutions, listWorkflows } from "../workflow/store";
import type { WorkflowDefinition } from "../workflow/types";
import { validateWorkflowGraph } from "../workflow/validator";
import { PACTLINE_MCP_WORKFLOW_TOOLS, type McpToolSpec } from "./tool-specs";

export { PACTLINE_MCP_WORKFLOW_TOOLS, type McpToolSpec };

export async function invokePactlineMcpTool(
  toolName: string,
  args: Record<string, unknown>,
): Promise<unknown> {
  switch (toolName) {
    case "pactline_list_workflows":
      return { workflows: listWorkflows() };
    case "pactline_validate_workflow": {
      const workflow = args.workflow as WorkflowDefinition | undefined;
      if (!workflow || !Array.isArray(workflow.nodes) || !Array.isArray(workflow.edges)) {
        throw new Error("workflow object with nodes and edges is required");
      }
      return validateWorkflowGraph(workflow, { checkProviderKeys: true });
    }
    case "pactline_run_workflow": {
      const target =
        (args.workflow as WorkflowDefinition | undefined) ??
        (typeof args.workflowId === "string" ? getWorkflow(args.workflowId) : null);
      if (!target) {
        throw new Error("Provide a valid workflowId or workflow graph object");
      }
      return executeWorkflow(target);
    }
    case "pactline_get_execution": {
      if (typeof args.executionId !== "string") {
        throw new Error("executionId is required");
      }
      const record = getExecution(args.executionId);
      if (!record) {
        throw new Error(`Execution "${args.executionId}" not found`);
      }
      return record;
    }
    default:
      throw new Error(`Unknown Pactline MCP workflow tool: ${toolName}`);
  }
}

export { listExecutions };
