"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Loader2,
  Play,
  Plus,
  Trash2,
} from "lucide-react";
import { copyToClipboard } from "@/lib/clipboard";
import type { ModelCatalogEntry, ProviderId, ProviderProbe } from "@/lib/catalog";
import type {
  CompareNodeConfig,
  InputNodeConfig,
  McpToolNodeConfig,
  ModelCandidateResult,
  ModelNodeConfig,
  NodeExecutionResult,
  OutputNodeConfig,
  RouterNodeConfig,
  RouterPolicy,
  ValidationResult,
  WorkflowExecutionRecord,
  WorkflowNode,
} from "@/lib/workflow/types";

export interface ProviderOption {
  id: ProviderId;
  name: string;
  models: ModelCatalogEntry[];
  probe: ProviderProbe;
}

type InspectorTab = "setup" | "configure" | "test";

interface NodeInspectorProps {
  collapsed: boolean;
  mobileHidden?: boolean;
  onToggleCollapse: () => void;
  selectedNode: WorkflowNode | null;
  allNodes: WorkflowNode[];
  providers: ProviderOption[];
  validation: ValidationResult;
  nodeResult?: NodeExecutionResult;
  execution: WorkflowExecutionRecord | null;
  history: WorkflowExecutionRecord[];
  workflowId: string;
  running: boolean;
  onRunWorkflow: () => void;
  onUpdateNodeLabel: (nodeId: string, label: string) => void;
  onUpdateNodeConfig: (nodeId: string, config: WorkflowNode["data"]["config"]) => void;
  onDuplicateNode: (nodeId: string) => void;
  onDeleteNode: (nodeId: string) => void;
  onFocusNode: (nodeId: string) => void;
  onLoadExecution: (record: WorkflowExecutionRecord) => void;
}

export function NodeInspector({
  collapsed,
  mobileHidden,
  onToggleCollapse,
  selectedNode,
  allNodes,
  providers,
  validation,
  nodeResult,
  execution,
  history,
  workflowId,
  running,
  onRunWorkflow,
  onUpdateNodeLabel,
  onUpdateNodeConfig,
  onDuplicateNode,
  onDeleteNode,
  onFocusNode,
  onLoadExecution,
}: NodeInspectorProps) {
  const [tab, setTab] = useState<InspectorTab>("configure");
  const [copiedOutput, setCopiedOutput] = useState(false);

  if (collapsed && !mobileHidden) {
    return (
      <aside className="pw-right-sidebar collapsed" aria-label="Inspector collapsed">
        <div className="pw-sidebar-head" style={{ justifyContent: "center", padding: 0 }}>
          <button
            type="button"
            className="pw-icon-btn"
            onClick={onToggleCollapse}
            title="Expand inspector"
            aria-label="Expand inspector"
          >
            <ChevronLeft size={15} />
          </button>
        </div>
      </aside>
    );
  }

  const modelNodes = allNodes.filter((n) => n.type === "model");

  async function copyText(value: string) {
    const ok = await copyToClipboard(value);
    if (ok) {
      setCopiedOutput(true);
      setTimeout(() => setCopiedOutput(false), 1500);
    }
  }

  return (
    <aside
      className={`pw-right-sidebar ${mobileHidden ? "pw-mobile-hidden" : ""}`}
      aria-label="Configuration inspector"
    >
      <div className="pw-sidebar-head">
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {selectedNode ? selectedNode.data.label : "Workflow Inspector"}
        </span>
        <button
          type="button"
          className="pw-icon-btn pw-hide-mobile"
          onClick={onToggleCollapse}
          title="Collapse inspector"
          aria-label="Collapse inspector"
        >
          <ChevronRight size={15} />
        </button>
      </div>

      {selectedNode ? (
        <>
          <div className="pw-inspector-tabs" role="tablist">
            {(
              [
                ["setup", "Setup"],
                ["configure", "Configure"],
                ["test", "Test"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                className={`pw-inspector-tab ${tab === key ? "active" : ""}`}
                onClick={() => setTab(key)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="pw-inspector-body">
            {tab === "setup" ? (
              <>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <span className="pw-mono" style={{ fontSize: 11, color: "var(--pw-text-dim)" }}>
                    {selectedNode.type.toUpperCase()} · {selectedNode.id}
                  </span>
                  <div style={{ display: "flex", gap: 6 }}>
                    <button
                      type="button"
                      className="pw-btn"
                      style={{ height: 28, padding: "0 9px", fontSize: 11.5 }}
                      onClick={() => onDuplicateNode(selectedNode.id)}
                      title="Duplicate node"
                    >
                      <Copy size={12} />
                      Duplicate
                    </button>
                    <button
                      type="button"
                      className="pw-btn danger"
                      style={{ height: 28, padding: "0 9px", fontSize: 11.5 }}
                      onClick={() => onDeleteNode(selectedNode.id)}
                      title="Delete node"
                      aria-label="Delete node"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>

                <label className="pw-field">
                  <span className="pw-field-label">Node Label</span>
                  <input
                    type="text"
                    className="pw-input"
                    value={selectedNode.data.label}
                    onChange={(e) => onUpdateNodeLabel(selectedNode.id, e.target.value)}
                  />
                </label>

                <div className="pw-compare-mini-card">
                  <span className="pw-field-label">Node Coordinates</span>
                  <span className="pw-mono" style={{ fontSize: 11, color: "var(--pw-text-muted)" }}>
                    x: {Math.round(selectedNode.position.x)} · y: {Math.round(selectedNode.position.y)}
                  </span>
                </div>

                <button
                  type="button"
                  className="pw-btn accent"
                  onClick={() => setTab("configure")}
                  style={{ marginTop: 4 }}
                >
                  Open Configuration →
                </button>
              </>
            ) : null}

            {tab === "configure" ? (
              <>
                <label className="pw-field">
                  <span className="pw-field-label">Node Label</span>
                  <input
                    type="text"
                    className="pw-input"
                    value={selectedNode.data.label}
                    onChange={(e) => onUpdateNodeLabel(selectedNode.id, e.target.value)}
                  />
                </label>

                <div className="pw-divider" />

                {selectedNode.type === "input" ? (
                  <InputInspector
                    config={selectedNode.data.config as InputNodeConfig}
                    onChange={(next) => onUpdateNodeConfig(selectedNode.id, next)}
                  />
                ) : null}

                {selectedNode.type === "model" ? (
                  <ModelInspector
                    config={selectedNode.data.config as ModelNodeConfig}
                    providers={providers}
                    onChange={(next) => onUpdateNodeConfig(selectedNode.id, next)}
                  />
                ) : null}

                {selectedNode.type === "compare" ? (
                  <CompareInspector
                    config={selectedNode.data.config as CompareNodeConfig}
                    nodeResult={nodeResult}
                    onChange={(next) => onUpdateNodeConfig(selectedNode.id, next)}
                  />
                ) : null}

                {selectedNode.type === "router" ? (
                  <RouterInspector
                    config={selectedNode.data.config as RouterNodeConfig}
                    modelNodes={modelNodes}
                    nodeResult={nodeResult}
                    onChange={(next) => onUpdateNodeConfig(selectedNode.id, next)}
                  />
                ) : null}

                {selectedNode.type === "mcp_tool" ? (
                  <McpToolInspector
                    config={selectedNode.data.config as McpToolNodeConfig}
                    onChange={(next) => onUpdateNodeConfig(selectedNode.id, next)}
                  />
                ) : null}

                {selectedNode.type === "output" ? (
                  <OutputInspector
                    config={selectedNode.data.config as OutputNodeConfig}
                    execution={execution}
                    copied={copiedOutput}
                    onCopy={copyText}
                    onChange={(next) => onUpdateNodeConfig(selectedNode.id, next)}
                  />
                ) : null}

                <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
                  <button
                    type="button"
                    className="pw-btn"
                    style={{ flex: 1 }}
                    onClick={() => onDuplicateNode(selectedNode.id)}
                  >
                    <Copy size={12} />
                    Duplicate
                  </button>
                  <button
                    type="button"
                    className="pw-btn danger"
                    onClick={() => onDeleteNode(selectedNode.id)}
                  >
                    <Trash2 size={12} />
                    Delete
                  </button>
                </div>
              </>
            ) : null}

            {tab === "test" ? (
              <>
                <button
                  type="button"
                  className="pw-btn primary"
                  onClick={onRunWorkflow}
                  disabled={running || !validation.valid}
                >
                  {running ? <Loader2 size={13} className="pw-spinner" /> : <Play size={13} />}
                  {running ? "Running Workflow…" : "Test Run Workflow"}
                </button>

                {nodeResult ? (
                  <div className="pw-field">
                    <span className="pw-field-label">Last Execution ({nodeResult.status})</span>
                    {nodeResult.error ? (
                      <div className="pw-node-error">{nodeResult.error}</div>
                    ) : null}
                    {nodeResult.metrics ? (
                      <div className="pw-compare-mini-card">
                        <div className="pw-mono" style={{ fontSize: 11, color: "var(--pw-text-muted)" }}>
                          {nodeResult.metrics.providerName ?? nodeResult.metrics.providerId ?? "node"} ·{" "}
                          {nodeResult.metrics.latencyMs ?? nodeResult.durationMs ?? 0} ms ·{" "}
                          {nodeResult.metrics.totalTokens ?? 0} tok · $
                          {(nodeResult.metrics.costUsd ?? 0).toFixed(6)}
                        </div>
                        {nodeResult.output &&
                        typeof nodeResult.output === "object" &&
                        "text" in nodeResult.output ? (
                          <div
                            style={{
                              fontSize: 12.5,
                              color: "var(--pw-text)",
                              whiteSpace: "pre-wrap",
                              marginTop: 6,
                            }}
                          >
                            {String((nodeResult.output as { text: string }).text)}
                          </div>
                        ) : null}
                      </div>
                    ) : (
                      <pre className="pw-output-pre">
                        {JSON.stringify(nodeResult.output ?? {}, null, 2)}
                      </pre>
                    )}
                  </div>
                ) : (
                  <div className="pw-compare-mini-card" style={{ color: "var(--pw-text-muted)", fontSize: 12.5 }}>
                    No measured execution for this node yet. Click Test Run Workflow to stream real
                    results from connected providers.
                  </div>
                )}

                {execution ? (
                  <Link
                    href={`/app/workspace/${encodeURIComponent(workflowId)}/runs/${encodeURIComponent(execution.id)}`}
                    className="pw-btn"
                  >
                    Inspect Full Run Record →
                  </Link>
                ) : null}
              </>
            ) : null}
          </div>
        </>
      ) : (
        <div className="pw-inspector-body">
          <div className="pw-field">
            <span className="pw-field-label">Graph Validation</span>
            {validation.issues.length === 0 ? (
              <div className="pw-compare-mini-card" style={{ color: "var(--pw-ok)", fontSize: 12.5 }}>
                Graph is valid across {validation.executionOrder.length} execution waves. Select a
                node on the canvas to configure it.
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {validation.issues.map((issue, idx) => (
                  <button
                    key={`${issue.code}-${idx}`}
                    type="button"
                    className={`pw-issue-item ${issue.severity}`}
                    onClick={() => {
                      if (issue.nodeId) onFocusNode(issue.nodeId);
                    }}
                  >
                    <strong>{issue.severity === "error" ? "Error" : "Warning"}:</strong>{" "}
                    {issue.message}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="pw-divider" />

          <div className="pw-field">
            <span className="pw-field-label">Recent Executions ({history.length})</span>
            {history.length === 0 ? (
              <div style={{ fontSize: 12.5, color: "var(--pw-text-dim)" }}>
                No persisted runs yet. Click Test Run to execute real inference.
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {history.slice(0, 8).map((rec) => (
                  <div key={rec.id} className="pw-compare-mini-card" style={{ gap: 6 }}>
                    <button
                      type="button"
                      style={{ textAlign: "left", width: "100%" }}
                      onClick={() => onLoadExecution(rec)}
                    >
                      <div className="pw-compare-mini-head">
                        <span className="pw-mono" style={{ fontSize: 11 }}>
                          {new Date(rec.startedAt).toISOString().slice(11, 19)} UTC
                        </span>
                        <span
                          className="pw-mono"
                          style={{
                            fontSize: 10.5,
                            color:
                              rec.status === "completed"
                                ? "var(--pw-ok)"
                                : rec.status === "partial"
                                  ? "var(--pw-warn)"
                                  : "var(--pw-bad)",
                          }}
                        >
                          {rec.status}
                        </span>
                      </div>
                      <div className="pw-mono" style={{ fontSize: 10.5, color: "var(--pw-text-muted)", marginTop: 3 }}>
                        {rec.totalDurationMs ?? 0} ms · {rec.totalTokens} tok · $
                        {rec.totalCostUsd.toFixed(6)}
                      </div>
                    </button>
                    <Link
                      href={`/app/workspace/${encodeURIComponent(workflowId)}/runs/${encodeURIComponent(rec.id)}`}
                      className="pw-mono"
                      style={{ fontSize: 10.5, color: "var(--pw-accent)", textDecoration: "underline" }}
                    >
                      Inspect run →
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </aside>
  );
}

function InputInspector({
  config,
  onChange,
}: {
  config: InputNodeConfig;
  onChange: (next: InputNodeConfig) => void;
}) {
  const vars = config.variables ?? [];
  let preview = config.prompt;
  for (const v of vars) {
    if (v.key.trim()) {
      preview = preview.replaceAll(`{{${v.key.trim()}}}`, v.value);
    }
  }

  return (
    <>
      <label className="pw-field">
        <span className="pw-field-label">Prompt Template</span>
        <textarea
          className="pw-textarea"
          rows={5}
          maxLength={4000}
          value={config.prompt}
          onChange={(e) => onChange({ ...config, prompt: e.target.value })}
        />
      </label>

      <div className="pw-field">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span className="pw-field-label">Variables</span>
          <button
            type="button"
            className="pw-btn"
            style={{ height: 24, padding: "0 8px", fontSize: 11 }}
            onClick={() =>
              onChange({
                ...config,
                variables: [...vars, { key: "", value: "" }],
              })
            }
          >
            <Plus size={11} />
            Add
          </button>
        </div>
        {vars.map((entry, idx) => (
          <div key={idx} style={{ display: "grid", gridTemplateColumns: "1fr 1fr 28px", gap: 6 }}>
            <input
              type="text"
              className="pw-input pw-mono"
              placeholder="key"
              value={entry.key}
              onChange={(e) => {
                const next = [...vars];
                next[idx] = { ...entry, key: e.target.value };
                onChange({ ...config, variables: next });
              }}
            />
            <input
              type="text"
              className="pw-input"
              placeholder="value"
              value={entry.value}
              onChange={(e) => {
                const next = [...vars];
                next[idx] = { ...entry, value: e.target.value };
                onChange({ ...config, variables: next });
              }}
            />
            <button
              type="button"
              className="pw-icon-btn"
              onClick={() =>
                onChange({
                  ...config,
                  variables: vars.filter((_, i) => i !== idx),
                })
              }
              aria-label="Remove variable"
            >
              <Trash2 size={12} />
            </button>
          </div>
        ))}
      </div>

      <div className="pw-field">
        <span className="pw-field-label">Resolved Prompt Preview</span>
        <div className="pw-compare-mini-card" style={{ fontSize: 12, color: "var(--pw-text-muted)" }}>
          {preview || "—"}
        </div>
      </div>
    </>
  );
}

function ModelInspector({
  config,
  providers,
  onChange,
}: {
  config: ModelNodeConfig;
  providers: ProviderOption[];
  onChange: (next: ModelNodeConfig) => void;
}) {
  const provider = providers.find((p) => p.id === config.providerId) ?? providers[0];
  const models = provider?.models ?? [];

  return (
    <>
      <label className="pw-field">
        <span className="pw-field-label">Inference Provider</span>
        <select
          className="pw-select"
          value={config.providerId}
          onChange={(e) => {
            const nextProv = providers.find((p) => p.id === e.target.value);
            if (!nextProv) return;
            onChange({
              ...config,
              providerId: nextProv.id,
              modelId: nextProv.models[0]?.id ?? "",
            });
          }}
        >
          {providers.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.probe.configured ? "configured" : "key required"})
            </option>
          ))}
        </select>
      </label>

      <label className="pw-field">
        <span className="pw-field-label">Model</span>
        <select
          className="pw-select pw-mono"
          value={config.modelId}
          onChange={(e) => onChange({ ...config, modelId: e.target.value })}
        >
          {models.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label} (${m.inputPerMillionUsd}/${m.outputPerMillionUsd} per 1M)
            </option>
          ))}
        </select>
      </label>

      {provider && !provider.probe.configured ? (
        <div className="pw-node-warn">
          {provider.name} has no server API key configured. Execution will fail cleanly with HTTP 503 unless configured.
        </div>
      ) : null}

      <label className="pw-field">
        <span className="pw-field-label">System Prompt</span>
        <textarea
          className="pw-textarea"
          rows={3}
          value={config.systemPrompt}
          onChange={(e) => onChange({ ...config, systemPrompt: e.target.value })}
        />
      </label>

      <div className="pw-row-2">
        <label className="pw-field">
          <span className="pw-field-label">Temperature</span>
          <input
            type="number"
            className="pw-input pw-mono"
            min={0}
            max={2}
            step={0.1}
            value={config.temperature}
            onChange={(e) =>
              onChange({ ...config, temperature: Number(e.target.value) || 0 })
            }
          />
        </label>
        <label className="pw-field">
          <span className="pw-field-label">Max Tokens</span>
          <input
            type="number"
            className="pw-input pw-mono"
            min={32}
            max={2048}
            step={32}
            value={config.maxTokens}
            onChange={(e) =>
              onChange({ ...config, maxTokens: Number(e.target.value) || 256 })
            }
          />
        </label>
      </div>
    </>
  );
}

function CompareInspector({
  config,
  nodeResult,
  onChange,
}: {
  config: CompareNodeConfig;
  nodeResult?: NodeExecutionResult;
  onChange: (next: CompareNodeConfig) => void;
}) {
  const candidates =
    nodeResult?.output &&
    typeof nodeResult.output === "object" &&
    "candidates" in nodeResult.output
      ? ((nodeResult.output as { candidates: ModelCandidateResult[] }).candidates ?? [])
      : [];

  return (
    <>
      <label className="pw-check-row">
        <input
          type="checkbox"
          checked={config.requireAllSuccess}
          onChange={(e) =>
            onChange({ ...config, requireAllSuccess: e.target.checked })
          }
        />
        <span>Require all parallel model branches to succeed</span>
      </label>

      {candidates.length > 0 ? (
        <div className="pw-field">
          <span className="pw-field-label">Parallel Branch Results</span>
          {candidates.map((cand) => (
            <div key={cand.nodeId} className="pw-compare-mini-card">
              <div className="pw-compare-mini-head">
                <span>{cand.providerName}</span>
                <span
                  className="pw-mono"
                  style={{
                    fontSize: 11,
                    color: cand.status === "completed" ? "var(--pw-ok)" : "var(--pw-bad)",
                  }}
                >
                  {cand.status === "completed" ? `${cand.latencyMs} ms` : "Failed"}
                </span>
              </div>
              <div className="pw-mono" style={{ fontSize: 10.5, color: "var(--pw-text-muted)" }}>
                {cand.upstreamModel ?? cand.modelId} · {cand.usage?.totalTokens ?? 0} tok · $
                {(cand.costUsd ?? 0).toFixed(6)}
              </div>
              {cand.error ? (
                <div className="pw-node-error">{cand.error}</div>
              ) : cand.text ? (
                <div style={{ fontSize: 11.5, color: "var(--pw-text-muted)" }}>
                  {cand.text.slice(0, 180)}
                  {cand.text.length > 180 ? "…" : ""}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </>
  );
}

function RouterInspector({
  config,
  modelNodes,
  nodeResult,
  onChange,
}: {
  config: RouterNodeConfig;
  modelNodes: WorkflowNode[];
  nodeResult?: NodeExecutionResult;
  onChange: (next: RouterNodeConfig) => void;
}) {
  return (
    <>
      <label className="pw-field">
        <span className="pw-field-label">Selection Policy</span>
        <select
          className="pw-select"
          value={config.policy}
          onChange={(e) =>
            onChange({ ...config, policy: e.target.value as RouterPolicy })
          }
        >
          <option value="lowest_latency">Lowest measured latency</option>
          <option value="lowest_cost">Lowest catalog cost</option>
          <option value="highest_tokens_per_sec">Highest throughput (tok/s)</option>
          <option value="manual">Manual model branch</option>
        </select>
      </label>

      {config.policy === "manual" ? (
        <label className="pw-field">
          <span className="pw-field-label">Target Model Node</span>
          <select
            className="pw-select"
            value={config.manualNodeId}
            onChange={(e) => onChange({ ...config, manualNodeId: e.target.value })}
          >
            <option value="">Select a model node…</option>
            {modelNodes.map((n) => (
              <option key={n.id} value={n.id}>
                {n.data.label} ({(n.data.config as ModelNodeConfig).providerId})
              </option>
            ))}
          </select>
        </label>
      ) : null}

      <label className="pw-check-row">
        <input
          type="checkbox"
          checked={config.fallbackOnPartialFailure}
          onChange={(e) =>
            onChange({ ...config, fallbackOnPartialFailure: e.target.checked })
          }
        />
        <span>Route healthy branch if another branch fails</span>
      </label>

      {nodeResult?.output &&
      typeof nodeResult.output === "object" &&
      "reasoning" in nodeResult.output ? (
        <div className="pw-compare-mini-card">
          <span className="pw-field-label">Routing Decision</span>
          <div style={{ fontSize: 12, color: "var(--pw-ok)" }}>
            {String((nodeResult.output as { reasoning: string }).reasoning)}
          </div>
        </div>
      ) : null}
    </>
  );
}

function McpToolInspector({
  config,
  onChange,
}: {
  config: McpToolNodeConfig;
  onChange: (next: McpToolNodeConfig) => void;
}) {
  let jsonValid = true;
  if (config.argumentsJson.trim()) {
    try {
      JSON.parse(config.argumentsJson);
    } catch {
      jsonValid = false;
    }
  }

  return (
    <>
      <label className="pw-field">
        <span className="pw-field-label">MCP Server Name</span>
        <input
          type="text"
          className="pw-input pw-mono"
          value={config.serverName}
          onChange={(e) => onChange({ ...config, serverName: e.target.value })}
        />
      </label>

      <label className="pw-field">
        <span className="pw-field-label">Tool Name</span>
        <input
          type="text"
          className="pw-input pw-mono"
          value={config.toolName}
          onChange={(e) => onChange({ ...config, toolName: e.target.value })}
        />
      </label>

      <label className="pw-field">
        <span className="pw-field-label">Arguments JSON</span>
        <textarea
          className="pw-textarea pw-mono"
          rows={4}
          value={config.argumentsJson}
          onChange={(e) => onChange({ ...config, argumentsJson: e.target.value })}
        />
      </label>
      {!jsonValid ? (
        <div className="pw-node-error">Invalid JSON syntax in tool arguments.</div>
      ) : null}

      <div className="pw-node-warn">
        Interface boundary prepared for future external MCP client execution; passes upstream graph context through cleanly without fabricating tool calls.
      </div>
    </>
  );
}

function OutputInspector({
  config,
  execution,
  copied,
  onCopy,
  onChange,
}: {
  config: OutputNodeConfig;
  execution: WorkflowExecutionRecord | null;
  copied: boolean;
  onCopy: (text: string) => void;
  onChange: (next: OutputNodeConfig) => void;
}) {
  return (
    <>
      <label className="pw-field">
        <span className="pw-field-label">Output Format</span>
        <select
          className="pw-select"
          value={config.format}
          onChange={(e) =>
            onChange({
              ...config,
              format: e.target.value as OutputNodeConfig["format"],
            })
          }
        >
          <option value="text">Plain Text</option>
          <option value="markdown">Markdown</option>
          <option value="json">Structured JSON</option>
        </select>
      </label>

      <label className="pw-check-row">
        <input
          type="checkbox"
          checked={config.includeTrace}
          onChange={(e) => onChange({ ...config, includeTrace: e.target.checked })}
        />
        <span>Include execution trace metadata</span>
      </label>

      {execution?.finalOutput ? (
        <div className="pw-field">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="pw-field-label">Selected Output</span>
            <button
              type="button"
              className="pw-btn"
              style={{ height: 24, padding: "0 8px", fontSize: 11 }}
              onClick={() => onCopy(execution.finalOutput!.text)}
            >
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <pre className="pw-output-pre" style={{ maxHeight: 220, overflow: "auto" }}>
            {execution.finalOutput.text}
          </pre>
        </div>
      ) : null}
    </>
  );
}
