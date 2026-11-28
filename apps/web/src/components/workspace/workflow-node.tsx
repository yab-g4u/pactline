"use client";

import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Cpu,
  GitCompare,
  GitFork,
  Loader2,
  MessageSquareText,
  Plug,
  TerminalSquare,
} from "lucide-react";
import type {
  McpToolNodeConfig,
  ModelNodeConfig,
  NodeExecutionResult,
  NodeExecutionStatus,
  OutputNodeConfig,
  RouterNodeConfig,
  WorkflowNodeConfig,
  WorkflowNodeType,
} from "@/lib/workflow/types";

export type FlowNodeData = {
  nodeType: WorkflowNodeType;
  label: string;
  config: WorkflowNodeConfig;
  status: NodeExecutionStatus;
  result?: NodeExecutionResult;
  providerConfigured?: boolean;
  [key: string]: unknown;
};

export type PactlineNode = Node<FlowNodeData, "pactline">;

function nodeTone(type: WorkflowNodeType): "purple" | "accent" | "cyan" {
  if (type === "model" || type === "compare") return "purple";
  if (type === "mcp_tool") return "cyan";
  return "accent";
}

function typeLabel(type: WorkflowNodeType): string {
  switch (type) {
    case "input":
      return "INPUT";
    case "model":
      return "MODEL";
    case "compare":
      return "COMPARE";
    case "router":
      return "ROUTER";
    case "mcp_tool":
      return "MCP TOOL";
    case "output":
      return "OUTPUT";
  }
}

function NodeIcon({ type }: { type: WorkflowNodeType }) {
  switch (type) {
    case "input":
      return <MessageSquareText size={20} strokeWidth={1.75} />;
    case "model":
      return <Cpu size={20} strokeWidth={1.75} />;
    case "compare":
      return <GitCompare size={20} strokeWidth={1.75} />;
    case "router":
      return <GitFork size={20} strokeWidth={1.75} />;
    case "mcp_tool":
      return <Plug size={20} strokeWidth={1.75} />;
    case "output":
      return <TerminalSquare size={20} strokeWidth={1.75} />;
  }
}

function StatusIndicator({ status }: { status: NodeExecutionStatus }) {
  if (status === "running") {
    return (
      <span className="pw-node-status running">
        <Loader2 size={10} className="pw-spinner" />
        Running
      </span>
    );
  }
  if (status === "completed") {
    return (
      <span className="pw-node-status completed">
        <CheckCircle2 size={10} />
        Done
      </span>
    );
  }
  if (status === "failed") {
    return (
      <span className="pw-node-status failed">
        <AlertCircle size={10} />
        Failed
      </span>
    );
  }
  if (status === "queued") {
    return (
      <span className="pw-node-status queued">
        <Clock size={10} />
        Queued
      </span>
    );
  }
  return <span className="pw-node-status idle">Idle</span>;
}

export function PactlineFlowNode({ data, selected }: NodeProps<PactlineNode>) {
  const { nodeType, label, config, status, result, providerConfigured } = data;
  const tone = nodeTone(nodeType);

  const classes = [
    "pw-flow-node",
    selected ? "selected" : "",
    status === "running" ? "running" : "",
    status === "completed" ? "completed" : "",
    status === "failed" ? "failed" : "",
  ]
    .filter(Boolean)
    .join(" ");

  let subtitle = "";
  if (nodeType === "model") {
    const cfg = config as ModelNodeConfig;
    subtitle = `${cfg.providerId} · ${cfg.modelId}`;
  } else if (nodeType === "compare") {
    subtitle =
      result?.output &&
      typeof result.output === "object" &&
      "succeededCount" in result.output &&
      "failedCount" in result.output
        ? `${String((result.output as { succeededCount: number }).succeededCount)} ok · ${String((result.output as { failedCount: number }).failedCount)} failed`
        : "Parallel merge";
  } else if (nodeType === "router") {
    subtitle = result?.metrics?.providerName
      ? `Winner: ${result.metrics.providerName}`
      : `policy: ${(config as RouterNodeConfig).policy}`;
  } else if (nodeType === "mcp_tool") {
    const cfg = config as McpToolNodeConfig;
    subtitle = `${cfg.serverName}.${cfg.toolName}`;
  } else if (nodeType === "output") {
    subtitle = `format: ${(config as OutputNodeConfig).format}`;
  } else {
    subtitle = "Prompt & variables";
  }

  return (
    <div className={classes}>
      {nodeType !== "input" ? (
        <Handle type="target" position={Position.Left} id="in" />
      ) : null}

      <div className="pw-flow-node-top">
        <span className="pw-node-kind">{typeLabel(nodeType)}</span>
        <StatusIndicator status={status} />
      </div>

      <span className={`pw-node-icon-tile ${tone}`}>
        <NodeIcon type={nodeType} />
      </span>

      <div className="pw-node-title" title={label}>
        {label}
      </div>

      <div className="pw-node-sub" title={subtitle}>
        {subtitle}
      </div>

      {nodeType === "model" && providerConfigured === false && status === "idle" ? (
        <div className="pw-node-warn">Key unset (HTTP 503)</div>
      ) : null}

      {nodeType === "model" && result?.metrics && status === "completed" ? (
        <div className="pw-node-metrics">
          <span>
            <strong>{result.metrics.latencyMs ?? 0}</strong> ms
          </span>
          <span>
            <strong>{result.metrics.totalTokens ?? 0}</strong> tok
          </span>
          <span>
            <strong>${(result.metrics.costUsd ?? 0).toFixed(4)}</strong>
          </span>
        </div>
      ) : null}

      {status === "failed" && result?.error ? (
        <div className="pw-node-error">{result.error}</div>
      ) : null}

      {nodeType !== "output" ? (
        <Handle type="source" position={Position.Right} id="out" />
      ) : null}
    </div>
  );
}
