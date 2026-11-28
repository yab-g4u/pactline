import type { ProviderId, TokenUsage } from "../catalog";

export type WorkflowNodeType =
  | "input"
  | "model"
  | "compare"
  | "router"
  | "mcp_tool"
  | "output";

export type NodeExecutionStatus =
  | "idle"
  | "queued"
  | "running"
  | "completed"
  | "failed"
  | "skipped";

export type RouterPolicy =
  | "lowest_latency"
  | "lowest_cost"
  | "highest_tokens_per_sec"
  | "manual";

export interface InputNodeConfig {
  prompt: string;
  variables: Array<{ key: string; value: string }>;
}

export interface ModelNodeConfig {
  providerId: ProviderId;
  modelId: string;
  systemPrompt: string;
  temperature: number;
  maxTokens: number;
}

export interface CompareNodeConfig {
  requireAllSuccess: boolean;
}

export interface RouterNodeConfig {
  policy: RouterPolicy;
  manualNodeId: string;
  fallbackOnPartialFailure: boolean;
}

export interface McpToolNodeConfig {
  serverName: string;
  toolName: string;
  argumentsJson: string;
}

export interface OutputNodeConfig {
  format: "text" | "markdown" | "json";
  includeTrace: boolean;
}

export type WorkflowNodeConfig =
  | InputNodeConfig
  | ModelNodeConfig
  | CompareNodeConfig
  | RouterNodeConfig
  | McpToolNodeConfig
  | OutputNodeConfig;

export interface WorkflowNodeData {
  label: string;
  config: WorkflowNodeConfig;
}

export interface WorkflowNode {
  id: string;
  type: WorkflowNodeType;
  position: { x: number; y: number };
  data: WorkflowNodeData;
}

export interface WorkflowEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string | null;
  targetHandle?: string | null;
}

export interface WorkflowDefinition {
  id: string;
  name: string;
  description: string;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  createdAt: string;
  updatedAt: string;
  isPreset?: boolean;
}

export interface ValidationIssue {
  severity: "error" | "warning";
  nodeId?: string;
  edgeId?: string;
  code: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  issues: ValidationIssue[];
  executionOrder: string[][];
}

export interface ModelCandidateResult {
  nodeId: string;
  nodeLabel: string;
  providerId: ProviderId;
  providerName: string;
  modelId: string;
  upstreamModel?: string;
  status: "completed" | "failed";
  text?: string;
  error?: string;
  latencyMs: number;
  usage?: TokenUsage;
  costUsd?: number;
  receivedAt: string;
  evidence: "measured";
}

export interface NodeExecutionMetrics {
  providerId?: ProviderId;
  providerName?: string;
  modelId?: string;
  upstreamModel?: string;
  latencyMs?: number;
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  costUsd?: number;
  evidence?: "measured" | "interface";
}

export interface NodeExecutionResult {
  nodeId: string;
  nodeType: WorkflowNodeType;
  label: string;
  status: NodeExecutionStatus;
  startedAt: string;
  completedAt: string | null;
  durationMs: number | null;
  output?: unknown;
  error?: string;
  metrics?: NodeExecutionMetrics;
}

export interface ExecutionLogEntry {
  id: string;
  timestamp: string;
  level: "info" | "success" | "warn" | "error";
  nodeId?: string;
  nodeLabel?: string;
  message: string;
  meta?: Record<string, unknown>;
}

export interface FinalWorkflowOutput {
  text: string;
  format: "text" | "markdown" | "json";
  selectedNodeId?: string;
  selectedProvider?: string;
  selectedModel?: string;
  policy?: RouterPolicy;
  reasoning?: string;
  comparisons: ModelCandidateResult[];
}

export interface WorkflowExecutionRecord {
  id: string;
  workflowId: string;
  workflowName: string;
  status: "running" | "completed" | "partial" | "failed";
  startedAt: string;
  completedAt: string | null;
  totalDurationMs: number | null;
  totalTokens: number;
  totalCostUsd: number;
  nodeResults: Record<string, NodeExecutionResult>;
  logs: ExecutionLogEntry[];
  finalOutput: FinalWorkflowOutput | null;
}

export type WorkflowExecutionEvent =
  | { type: "execution:start"; executionId: string; workflowId: string; waves: string[][] }
  | { type: "node:status"; nodeId: string; status: NodeExecutionStatus; result?: NodeExecutionResult }
  | { type: "log"; entry: ExecutionLogEntry }
  | { type: "execution:complete"; record: WorkflowExecutionRecord };
