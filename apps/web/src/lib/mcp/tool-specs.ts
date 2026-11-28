export interface McpToolSpec {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export const PACTLINE_MCP_WORKFLOW_TOOLS: readonly McpToolSpec[] = [
  {
    name: "pactline_list_workflows",
    description: "List saved Pactline inference orchestration workflows.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "pactline_validate_workflow",
    description: "Validate a Pactline workflow graph JSON and return topological waves.",
    inputSchema: {
      type: "object",
      properties: { workflow: { type: "object" } },
      required: ["workflow"],
    },
  },
  {
    name: "pactline_run_workflow",
    description:
      "Execute a saved workflow by ID or inline graph JSON through Pactline's real inference gateway.",
    inputSchema: {
      type: "object",
      properties: {
        workflowId: { type: "string" },
        workflow: { type: "object" },
      },
    },
  },
  {
    name: "pactline_get_execution",
    description: "Retrieve a persisted workflow execution record by ID.",
    inputSchema: {
      type: "object",
      properties: { executionId: { type: "string" } },
      required: ["executionId"],
    },
  },
] as const;
