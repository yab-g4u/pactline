"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronDown, ChevronUp, Copy, ExternalLink } from "lucide-react";
import { copyToClipboard } from "@/lib/clipboard";
import type {
  ExecutionLogEntry,
  ModelCandidateResult,
  WorkflowDefinition,
  WorkflowExecutionRecord,
} from "@/lib/workflow/types";

type ConsoleTab = "logs" | "comparison" | "output" | "json";

interface ExecutionConsoleProps {
  collapsed: boolean;
  mobileHidden?: boolean;
  mobileFullscreen?: boolean;
  onToggleCollapse: () => void;
  logs: ExecutionLogEntry[];
  execution: WorkflowExecutionRecord | null;
  workflow: WorkflowDefinition;
}

function formatLogTime(iso: string): string {
  return new Date(iso).toISOString().slice(11, 23);
}

export function ExecutionConsole({
  collapsed,
  mobileHidden,
  mobileFullscreen,
  onToggleCollapse,
  logs,
  execution,
  workflow,
}: ExecutionConsoleProps) {
  const [tab, setTab] = useState<ConsoleTab>("logs");
  const [copiedJson, setCopiedJson] = useState(false);

  const candidates: ModelCandidateResult[] = execution?.finalOutput?.comparisons?.length
    ? execution.finalOutput.comparisons
    : Object.values(execution?.nodeResults ?? {})
        .filter((nr) => nr.nodeType === "model")
        .map((nr) => {
          const out = nr.output as ModelCandidateResult | undefined;
          if (out && out.providerId) return out;
          return {
            nodeId: nr.nodeId,
            nodeLabel: nr.label,
            providerId: (nr.metrics?.providerId ?? "pollinations") as ModelCandidateResult["providerId"],
            providerName: nr.metrics?.providerName ?? nr.metrics?.providerId ?? nr.label,
            modelId: nr.metrics?.modelId ?? "—",
            status: nr.status === "completed" ? "completed" : "failed",
            error: nr.error,
            latencyMs: nr.metrics?.latencyMs ?? nr.durationMs ?? 0,
            usage: nr.metrics?.totalTokens
              ? {
                  promptTokens: nr.metrics.promptTokens ?? 0,
                  completionTokens: nr.metrics.completionTokens ?? 0,
                  totalTokens: nr.metrics.totalTokens,
                }
              : undefined,
            costUsd: nr.metrics?.costUsd,
            receivedAt: nr.completedAt ?? nr.startedAt,
            evidence: "measured",
          };
        });

  const graphJson = JSON.stringify(workflow, null, 2);

  async function handleCopyJson() {
    const ok = await copyToClipboard(graphJson);
    if (ok) {
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 1500);
    }
  }

  const effectiveCollapsed = collapsed && !mobileFullscreen;

  return (
    <section
      className={`pw-console ${effectiveCollapsed ? "collapsed" : ""} ${mobileHidden ? "pw-mobile-hidden" : ""} ${mobileFullscreen ? "pw-mobile-fullscreen" : ""}`}
      aria-label="Execution console"
    >
      <div className="pw-console-head">
        <div className="pw-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "logs"}
            className={`pw-tab ${tab === "logs" ? "active" : ""}`}
            onClick={() => {
              setTab("logs");
              if (collapsed) onToggleCollapse();
            }}
          >
            Logs ({logs.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "comparison"}
            className={`pw-tab ${tab === "comparison" ? "active" : ""}`}
            onClick={() => {
              setTab("comparison");
              if (collapsed) onToggleCollapse();
            }}
          >
            Comparison ({candidates.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "output"}
            className={`pw-tab ${tab === "output" ? "active" : ""}`}
            onClick={() => {
              setTab("output");
              if (collapsed) onToggleCollapse();
            }}
          >
            Output
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "json"}
            className={`pw-tab ${tab === "json" ? "active" : ""}`}
            onClick={() => {
              setTab("json");
              if (collapsed) onToggleCollapse();
            }}
          >
            Graph JSON
          </button>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div className="pw-console-metrics">
            <span>
              Duration:{" "}
              <strong>
                {execution?.totalDurationMs != null ? `${execution.totalDurationMs} ms` : "—"}
              </strong>
            </span>
            <span>
              Tokens: <strong>{execution ? execution.totalTokens : "—"}</strong>
            </span>
            <span>
              Cost:{" "}
              <strong>
                {execution ? `$${execution.totalCostUsd.toFixed(6)}` : "—"}
              </strong>
            </span>
          </div>
          {execution ? (
            <Link
              href={`/app/workspace/${encodeURIComponent(workflow.id)}/runs/${encodeURIComponent(execution.id)}`}
              className="pw-btn"
              style={{ height: 26, padding: "0 9px", fontSize: 11 }}
              title="Open execution inspection page"
            >
              <ExternalLink size={11} />
              <span className="pw-hide-mobile">Inspect run</span>
            </Link>
          ) : null}
          {!mobileFullscreen ? (
            <button
              type="button"
              className="pw-icon-btn"
              onClick={onToggleCollapse}
              title={collapsed ? "Expand execution console" : "Collapse execution console"}
              aria-label={collapsed ? "Expand execution console" : "Collapse execution console"}
            >
              {collapsed ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </button>
          ) : null}
        </div>
      </div>

      {!effectiveCollapsed ? (
        <div className="pw-console-body">
          {tab === "logs" ? (
            logs.length === 0 ? (
              <div style={{ color: "var(--pw-text-dim)", fontSize: 12.5 }}>
                Click Test Run to stream real-time node execution logs, provider latencies, token
                counts, and routing decisions.
              </div>
            ) : (
              <div>
                {logs.map((entry) => (
                  <div key={entry.id} className="pw-log-row">
                    <span className="pw-log-time">{formatLogTime(entry.timestamp)}</span>
                    <span className={`pw-log-level ${entry.level}`}>{entry.level}</span>
                    <span className="pw-log-node" title={entry.nodeLabel ?? "engine"}>
                      {entry.nodeLabel ?? "engine"}
                    </span>
                    <span className="pw-log-msg">{entry.message}</span>
                  </div>
                ))}
              </div>
            )
          ) : null}

          {tab === "comparison" ? (
            candidates.length === 0 ? (
              <div style={{ color: "var(--pw-text-dim)", fontSize: 12.5 }}>
                Parallel model results will appear side-by-side here after execution.
              </div>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table className="pw-compare-table">
                  <thead>
                    <tr>
                      <th>Branch</th>
                      <th>Provider / Model</th>
                      <th>Status</th>
                      <th>Latency</th>
                      <th>Tokens</th>
                      <th>Cost</th>
                      <th>Response / Error</th>
                    </tr>
                  </thead>
                  <tbody>
                    {candidates.map((c) => {
                      const isWinner = execution?.finalOutput?.selectedNodeId === c.nodeId;
                      return (
                        <tr key={c.nodeId}>
                          <td style={{ fontWeight: 600 }}>
                            {c.nodeLabel}
                            {isWinner ? (
                              <span
                                className="pw-mono"
                                style={{
                                  marginLeft: 8,
                                  fontSize: 10,
                                  color: "var(--pw-ok)",
                                }}
                              >
                                SELECTED
                              </span>
                            ) : null}
                          </td>
                          <td className="pw-mono" style={{ fontSize: 11.5 }}>
                            {c.providerName} · {c.upstreamModel ?? c.modelId}
                          </td>
                          <td
                            className="pw-mono"
                            style={{
                              fontSize: 11.5,
                              color: c.status === "completed" ? "var(--pw-ok)" : "var(--pw-bad)",
                            }}
                          >
                            {c.status}
                          </td>
                          <td className="pw-mono">{c.latencyMs} ms</td>
                          <td className="pw-mono">
                            {c.usage
                              ? `${c.usage.totalTokens} (${c.usage.promptTokens}/${c.usage.completionTokens})`
                              : "—"}
                          </td>
                          <td className="pw-mono">
                            {c.costUsd != null ? `$${c.costUsd.toFixed(6)}` : "—"}
                          </td>
                          <td
                            style={{
                              maxWidth: 420,
                              color: c.error ? "var(--pw-bad)" : "var(--pw-text-muted)",
                            }}
                          >
                            {c.error ?? c.text ?? "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          ) : null}

          {tab === "output" ? (
            execution?.finalOutput ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <div className="pw-mono" style={{ fontSize: 11.5, color: "var(--pw-ok)" }}>
                  {execution.finalOutput.reasoning ?? "Output generated"}
                </div>
                <pre className="pw-output-pre">{execution.finalOutput.text}</pre>
              </div>
            ) : (
              <div style={{ color: "var(--pw-text-dim)", fontSize: 12.5 }}>
                {execution?.status === "failed"
                  ? "Workflow execution failed before producing a final output. Inspect Logs or Comparison for details."
                  : "No final output yet. Execute the workflow to view the routed result."}
              </div>
            )
          ) : null}

          {tab === "json" ? (
            <div>
              <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 8 }}>
                <button type="button" className="pw-btn" onClick={handleCopyJson}>
                  <Copy size={12} />
                  {copiedJson ? "Copied JSON" : "Copy Graph JSON"}
                </button>
              </div>
              <pre className="pw-json-pre">{graphJson}</pre>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
