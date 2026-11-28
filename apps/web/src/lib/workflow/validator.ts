import { getModel, getProvider } from "../catalog";
import { isProviderConfigured } from "../provider-probe";
import type {
  InputNodeConfig,
  McpToolNodeConfig,
  ModelNodeConfig,
  RouterNodeConfig,
  ValidationIssue,
  ValidationResult,
  WorkflowDefinition,
  WorkflowNode,
  WorkflowNodeType,
} from "./types";

const ALLOWED_TARGETS: Record<WorkflowNodeType, WorkflowNodeType[]> = {
  input: ["model", "mcp_tool"],
  model: ["compare", "router", "mcp_tool", "output"],
  compare: ["router", "output", "mcp_tool"],
  router: ["output", "mcp_tool"],
  mcp_tool: ["model", "compare", "router", "output"],
  output: [],
};

export function isConnectionCompatible(
  sourceType: WorkflowNodeType,
  targetType: WorkflowNodeType,
): boolean {
  return ALLOWED_TARGETS[sourceType]?.includes(targetType) ?? false;
}

export function validateWorkflowGraph(
  workflow: Pick<WorkflowDefinition, "nodes" | "edges">,
  options: { checkProviderKeys?: boolean } = {},
): ValidationResult {
  const issues: ValidationIssue[] = [];
  const nodeMap = new Map<string, WorkflowNode>();

  for (const node of workflow.nodes) {
    if (nodeMap.has(node.id)) {
      issues.push({
        severity: "error",
        nodeId: node.id,
        code: "duplicate_node_id",
        message: `Duplicate node ID "${node.id}".`,
      });
    } else {
      nodeMap.set(node.id, node);
    }
  }

  const inputNodes = workflow.nodes.filter((n) => n.type === "input");
  const outputNodes = workflow.nodes.filter((n) => n.type === "output");

  if (inputNodes.length === 0) {
    issues.push({
      severity: "error",
      code: "missing_input",
      message: "Workflow requires at least one Input node.",
    });
  }

  if (outputNodes.length === 0) {
    issues.push({
      severity: "error",
      code: "missing_output",
      message: "Workflow requires at least one Output node.",
    });
  }

  // Validate individual node configs
  for (const node of workflow.nodes) {
    if (node.type === "input") {
      const cfg = node.data.config as InputNodeConfig;
      if (!cfg.prompt || cfg.prompt.trim().length === 0) {
        issues.push({
          severity: "error",
          nodeId: node.id,
          code: "empty_prompt",
          message: `Input node "${node.data.label}" has an empty prompt.`,
        });
      } else if (cfg.prompt.length > 4_000) {
        issues.push({
          severity: "error",
          nodeId: node.id,
          code: "prompt_too_long",
          message: `Input node "${node.data.label}" exceeds 4,000 characters.`,
        });
      }
    } else if (node.type === "model") {
      const cfg = node.data.config as ModelNodeConfig;
      const provider = getProvider(cfg.providerId);
      if (!provider) {
        issues.push({
          severity: "error",
          nodeId: node.id,
          code: "unknown_provider",
          message: `Model node "${node.data.label}" references unknown provider "${cfg.providerId}".`,
        });
      } else {
        const model = getModel(provider, cfg.modelId);
        if (!model) {
          issues.push({
            severity: "error",
            nodeId: node.id,
            code: "unknown_model",
            message: `Model node "${node.data.label}" references unknown model "${cfg.modelId}" for ${provider.name}.`,
          });
        }
        if (options.checkProviderKeys && !isProviderConfigured(provider)) {
          issues.push({
            severity: "warning",
            nodeId: node.id,
            code: "provider_key_missing",
            message: `${provider.name} requires ${provider.envKey} on the server. Running this branch will return a real 503 error unless configured.`,
          });
        }
      }
    } else if (node.type === "router") {
      const cfg = node.data.config as RouterNodeConfig;
      if (cfg.policy === "manual" && !cfg.manualNodeId) {
        issues.push({
          severity: "warning",
          nodeId: node.id,
          code: "manual_target_unset",
          message: `Router node "${node.data.label}" uses manual policy without a selected target node.`,
        });
      }
    } else if (node.type === "mcp_tool") {
      const cfg = node.data.config as McpToolNodeConfig;
      if (!cfg.serverName?.trim() || !cfg.toolName?.trim()) {
        issues.push({
          severity: "error",
          nodeId: node.id,
          code: "mcp_missing_spec",
          message: `MCP Tool node "${node.data.label}" requires serverName and toolName.`,
        });
      }
      if (cfg.argumentsJson?.trim()) {
        try {
          JSON.parse(cfg.argumentsJson);
        } catch {
          issues.push({
            severity: "error",
            nodeId: node.id,
            code: "mcp_invalid_json",
            message: `MCP Tool node "${node.data.label}" has invalid JSON arguments.`,
          });
        }
      }
    }
  }

  // Validate edges & build adjacency list
  const adjacency = new Map<string, string[]>();
  const inDegree = new Map<string, number>();
  const incomingCount = new Map<string, number>();
  const outgoingCount = new Map<string, number>();

  for (const node of workflow.nodes) {
    adjacency.set(node.id, []);
    inDegree.set(node.id, 0);
    incomingCount.set(node.id, 0);
    outgoingCount.set(node.id, 0);
  }

  for (const edge of workflow.edges) {
    const src = nodeMap.get(edge.source);
    const dst = nodeMap.get(edge.target);

    if (!src || !dst) {
      issues.push({
        severity: "error",
        edgeId: edge.id,
        code: "dangling_edge",
        message: `Edge "${edge.id}" references a missing source or target node.`,
      });
      continue;
    }

    if (edge.source === edge.target) {
      issues.push({
        severity: "error",
        edgeId: edge.id,
        nodeId: src.id,
        code: "self_loop",
        message: `Node "${src.data.label}" cannot connect to itself.`,
      });
      continue;
    }

    if (!isConnectionCompatible(src.type, dst.type)) {
      issues.push({
        severity: "error",
        edgeId: edge.id,
        code: "incompatible_connection",
        message: `Cannot connect ${src.type} ("${src.data.label}") to ${dst.type} ("${dst.data.label}").`,
      });
      continue;
    }

    adjacency.get(src.id)!.push(dst.id);
    inDegree.set(dst.id, (inDegree.get(dst.id) ?? 0) + 1);
    incomingCount.set(dst.id, (incomingCount.get(dst.id) ?? 0) + 1);
    outgoingCount.set(src.id, (outgoingCount.get(src.id) ?? 0) + 1);
  }

  // Connectivity checks
  for (const node of workflow.nodes) {
    const inc = incomingCount.get(node.id) ?? 0;
    const out = outgoingCount.get(node.id) ?? 0;

    if (node.type !== "input" && inc === 0) {
      issues.push({
        severity: "warning",
        nodeId: node.id,
        code: "disconnected_input",
        message: `Node "${node.data.label}" has no incoming connection.`,
      });
    }
    if (node.type !== "output" && out === 0) {
      issues.push({
        severity: "warning",
        nodeId: node.id,
        code: "disconnected_output",
        message: `Node "${node.data.label}" has no outgoing connection.`,
      });
    }
  }

  // Topological wave sort (Kahn's algorithm) for concurrent wave execution
  const executionOrder: string[][] = [];
  let frontier = workflow.nodes
    .filter((node) => (inDegree.get(node.id) ?? 0) === 0)
    .map((node) => node.id);

  let visitedCount = 0;
  while (frontier.length > 0) {
    executionOrder.push(frontier);
    visitedCount += frontier.length;
    const nextFrontier: string[] = [];

    for (const nodeId of frontier) {
      for (const neighbor of adjacency.get(nodeId) ?? []) {
        const nextDeg = (inDegree.get(neighbor) ?? 0) - 1;
        inDegree.set(neighbor, nextDeg);
        if (nextDeg === 0) {
          nextFrontier.push(neighbor);
        }
      }
    }
    frontier = nextFrontier;
  }

  if (visitedCount < workflow.nodes.length) {
    issues.push({
      severity: "error",
      code: "cycle_detected",
      message: "Workflow graph contains a cycle. Pactline requires an acyclic DAG.",
    });
  }

  return {
    valid: !issues.some((issue) => issue.severity === "error"),
    issues,
    executionOrder,
  };
}
