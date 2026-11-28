"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Activity, ArrowUpRight, CheckCircle2, Clock, Coins, Cpu, ShieldCheck } from "lucide-react";
import { formatLatency, formatUsd, type ProviderSnapshot } from "@/lib/catalog";
import { DEFAULT_GUARANTEE, evaluateGuarantee, percentile, type GatewaySample } from "@/lib/guarantees";
import type { UsageRecord } from "@/lib/mcp/store";
import type { WorkflowExecutionRecord } from "@/lib/workflow/types";

type SourceFilter = "all" | "gateway" | "workflow" | "mcp";
type WindowFilter = "24h" | "7d" | "all";
type StatusFilter = "all" | "completed" | "failed";

interface UnifiedEvent {
  id: string;
  source: "gateway" | "workflow" | "mcp";
  title: string;
  providerId: string;
  providerName: string;
  modelId: string;
  status: "completed" | "failed";
  latencyMs: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  costUsd: number;
  timestamp: string;
  inspectHref: string | null;
}

function buildUnifiedEvents(
  usageRecords: UsageRecord[],
  executions: WorkflowExecutionRecord[],
): UnifiedEvent[] {
  const items: UnifiedEvent[] = [];

  for (const rec of usageRecords) {
    items.push({
      id: `usage_${rec.requestId}`,
      source: rec.source,
      title: rec.source === "mcp" ? "MCP Tool Call" : "Direct Gateway Call",
      providerId: rec.providerId,
      providerName: rec.providerName,
      modelId: rec.modelId,
      status: rec.status,
      latencyMs: rec.latencyMs,
      promptTokens: rec.promptTokens,
      completionTokens: rec.completionTokens,
      totalTokens: rec.totalTokens,
      costUsd: rec.costUsd,
      timestamp: rec.createdAt,
      inspectHref: null,
    });
  }

  for (const run of executions) {
    for (const nr of Object.values(run.nodeResults)) {
      if (nr.nodeType !== "model") continue;
      if (nr.status !== "completed" && nr.status !== "failed") continue;
      items.push({
        id: `wf_${run.id}_${nr.nodeId}`,
        source: "workflow",
        title: run.workflowName,
        providerId: nr.metrics?.providerId ?? "unknown",
        providerName: nr.metrics?.providerName ?? nr.metrics?.providerId ?? nr.label,
        modelId: nr.metrics?.modelId ?? "—",
        status: nr.status,
        latencyMs: nr.metrics?.latencyMs ?? nr.durationMs ?? 0,
        promptTokens: nr.metrics?.promptTokens ?? 0,
        completionTokens: nr.metrics?.completionTokens ?? 0,
        totalTokens: nr.metrics?.totalTokens ?? 0,
        costUsd: nr.metrics?.costUsd ?? 0,
        timestamp: nr.completedAt ?? nr.startedAt ?? run.startedAt,
        inspectHref: `/app/workspace/${encodeURIComponent(run.workflowId)}/runs/${encodeURIComponent(run.id)}`,
      });
    }
  }

  return items.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}

export function AnalyticsClient({
  usageRecords,
  executions,
  snapshots,
  checkedAt,
  kicker = "Observability · Usage & Telemetry",
  title = "Analytics & SLA Evidence",
  subtitle = "Real request volume, token consumption, catalog spend, latency distribution, and SLA evaluations computed strictly from persisted control-plane telemetry.",
}: {
  usageRecords: UsageRecord[];
  executions: WorkflowExecutionRecord[];
  snapshots: ProviderSnapshot[];
  checkedAt: string;
  kicker?: string;
  title?: string;
  subtitle?: string;
}) {
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("all");
  const [providerFilter, setProviderFilter] = useState<string>("all");
  const [windowFilter, setWindowFilter] = useState<WindowFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  const allEvents = useMemo(
    () => buildUnifiedEvents(usageRecords, executions),
    [usageRecords, executions],
  );

  const filteredEvents = useMemo(() => {
    const now = Date.now();
    const maxAgeMs =
      windowFilter === "24h"
        ? 24 * 60 * 60 * 1000
        : windowFilter === "7d"
          ? 7 * 24 * 60 * 60 * 1000
          : null;

    return allEvents.filter((evt) => {
      if (sourceFilter !== "all" && evt.source !== sourceFilter) return false;
      if (providerFilter !== "all" && evt.providerId !== providerFilter) return false;
      if (statusFilter !== "all" && evt.status !== statusFilter) return false;
      if (maxAgeMs !== null) {
        const ts = new Date(evt.timestamp).getTime();
        if (!Number.isFinite(ts) || now - ts > maxAgeMs) return false;
      }
      return true;
    });
  }, [allEvents, providerFilter, sourceFilter, statusFilter, windowFilter]);

  const summary = useMemo(() => {
    let completed = 0;
    let failed = 0;
    let promptTokens = 0;
    let completionTokens = 0;
    let totalTokens = 0;
    let totalCostUsd = 0;
    const okLatencies: number[] = [];

    for (const evt of filteredEvents) {
      if (evt.status === "completed") {
        completed += 1;
        okLatencies.push(evt.latencyMs);
      } else {
        failed += 1;
      }
      promptTokens += evt.promptTokens;
      completionTokens += evt.completionTokens;
      totalTokens += evt.totalTokens;
      totalCostUsd += evt.costUsd;
    }

    const total = filteredEvents.length;
    const successRate = total === 0 ? null : (completed / total) * 100;
    const avgLatencyMs =
      okLatencies.length > 0
        ? Math.round(okLatencies.reduce((sum, v) => sum + v, 0) / okLatencies.length)
        : null;
    const p95LatencyMs = percentile(okLatencies, 0.95);

    return {
      total,
      completed,
      failed,
      successRate,
      promptTokens,
      completionTokens,
      totalTokens,
      totalCostUsd,
      avgLatencyMs,
      p95LatencyMs,
    };
  }, [filteredEvents]);

  const dailyBuckets = useMemo(() => {
    const map = new Map<
      string,
      { day: string; count: number; failed: number; tokens: number; costUsd: number }
    >();
    for (const evt of filteredEvents) {
      const day = evt.timestamp.slice(0, 10);
      const existing = map.get(day) ?? { day, count: 0, failed: 0, tokens: 0, costUsd: 0 };
      existing.count += 1;
      if (evt.status === "failed") existing.failed += 1;
      existing.tokens += evt.totalTokens;
      existing.costUsd += evt.costUsd;
      map.set(day, existing);
    }
    return Array.from(map.values())
      .sort((a, b) => a.day.localeCompare(b.day))
      .slice(-10);
  }, [filteredEvents]);

  const maxDailyCount = useMemo(
    () => Math.max(1, ...dailyBuckets.map((b) => b.count)),
    [dailyBuckets],
  );

  const latencyBuckets = useMemo(() => {
    const bins = [
      { label: "< 250 ms", count: 0 },
      { label: "250–500 ms", count: 0 },
      { label: "500–1000 ms", count: 0 },
      { label: "> 1000 ms", count: 0 },
    ];
    for (const evt of filteredEvents) {
      if (evt.status !== "completed") continue;
      if (evt.latencyMs < 250) bins[0]!.count += 1;
      else if (evt.latencyMs < 500) bins[1]!.count += 1;
      else if (evt.latencyMs < 1000) bins[2]!.count += 1;
      else bins[3]!.count += 1;
    }
    const maxCount = Math.max(1, ...bins.map((b) => b.count));
    return bins.map((b) => ({
      ...b,
      pct: Math.round((b.count / maxCount) * 100),
    }));
  }, [filteredEvents]);

  const modelBreakdown = useMemo(() => {
    const map = new Map<
      string,
      {
        providerId: string;
        providerName: string;
        modelId: string;
        requests: number;
        completed: number;
        tokens: number;
        costUsd: number;
        latencies: number[];
      }
    >();

    for (const evt of filteredEvents) {
      const key = `${evt.providerId}::${evt.modelId}`;
      const row = map.get(key) ?? {
        providerId: evt.providerId,
        providerName: evt.providerName,
        modelId: evt.modelId,
        requests: 0,
        completed: 0,
        tokens: 0,
        costUsd: 0,
        latencies: [],
      };
      row.requests += 1;
      if (evt.status === "completed") {
        row.completed += 1;
        row.latencies.push(evt.latencyMs);
      }
      row.tokens += evt.totalTokens;
      row.costUsd += evt.costUsd;
      map.set(key, row);
    }

    return Array.from(map.values())
      .map((row) => ({
        ...row,
        successRate: row.requests === 0 ? 0 : (row.completed / row.requests) * 100,
        avgLatencyMs:
          row.latencies.length > 0
            ? Math.round(row.latencies.reduce((s, v) => s + v, 0) / row.latencies.length)
            : null,
        p95LatencyMs: percentile(row.latencies, 0.95),
      }))
      .sort((a, b) => b.requests - a.requests);
  }, [filteredEvents]);

  const slaEvaluations = useMemo(() => {
    const samplesByProvider: Record<string, GatewaySample[]> = {};
    for (const evt of allEvents) {
      const list = samplesByProvider[evt.providerId] ?? [];
      list.push({
        latencyMs: evt.latencyMs,
        ok: evt.status === "completed",
        at: evt.timestamp,
      });
      samplesByProvider[evt.providerId] = list;
    }
    return snapshots.map(({ provider, probe }) => ({
      provider,
      probe,
      evaluation: evaluateGuarantee(samplesByProvider[provider.id] ?? []),
    }));
  }, [allEvents, snapshots]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <header className="pa-page-head" style={{ marginBottom: 0 }}>
        <div>
          <span className="pa-kicker">{kicker}</span>
          <h1>{title}</h1>
          <p className="pa-page-sub">{subtitle}</p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Link href="/app/playground" className="pa-btn">
            Test in Playground
          </Link>
          <Link href="/app/workspace" className="pa-btn primary">
            Run Visual Workflow
            <ArrowUpRight size={14} />
          </Link>
        </div>
      </header>

      {/* Filter Bar */}
      <section
        className="pa-card"
        style={{
          padding: "12px 14px",
          flexDirection: "row",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
        }}
        aria-label="Analytics filters"
      >
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
          <span className="mono small" style={{ color: "var(--pa-mute)", marginRight: 4 }}>
            SOURCE
          </span>
          {(["all", "gateway", "workflow", "mcp"] as const).map((src) => (
            <button
              key={src}
              type="button"
              onClick={() => setSourceFilter(src)}
              className={`pa-subnav-link ${sourceFilter === src ? "active" : ""}`}
            >
              {src === "all" ? "All Sources" : src.toUpperCase()}
            </button>
          ))}
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <select
            aria-label="Filter by provider"
            value={providerFilter}
            onChange={(e) => setProviderFilter(e.target.value)}
            className="pa-select"
            style={{ width: "auto", minWidth: 145, height: 32, fontSize: 12 }}
          >
            <option value="all">All providers</option>
            {snapshots.map(({ provider }) => (
              <option key={provider.id} value={provider.id}>
                {provider.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            className="pa-select"
            style={{ width: "auto", minWidth: 125, height: 32, fontSize: 12 }}
          >
            <option value="all">All statuses</option>
            <option value="completed">Completed</option>
            <option value="failed">Failed</option>
          </select>

          <select
            aria-label="Filter by time window"
            value={windowFilter}
            onChange={(e) => setWindowFilter(e.target.value as WindowFilter)}
            className="pa-select"
            style={{ width: "auto", minWidth: 120, height: 32, fontSize: 12 }}
          >
            <option value="all">All time</option>
            <option value="7d">Last 7 days</option>
            <option value="24h">Last 24 hours</option>
          </select>
        </div>
      </section>

      {/* KPI Telemetry Strip */}
      <section className="pa-grid-4" aria-label="Key telemetry totals">
        <div className="pa-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="micro">Recorded Requests</span>
            <Activity size={14} style={{ color: "var(--pa-ac)" }} />
          </div>
          <div className="pa-stat-value">{summary.total}</div>
          <span className="mono small" style={{ color: "var(--pa-t2)" }}>
            {summary.completed} completed · {summary.failed} failed
          </span>
        </div>

        <div className="pa-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="micro">Token Consumption</span>
            <Cpu size={14} style={{ color: "var(--pa-ac)" }} />
          </div>
          <div className="pa-stat-value">{summary.totalTokens.toLocaleString()}</div>
          <span className="mono small" style={{ color: "var(--pa-t2)" }}>
            {summary.promptTokens.toLocaleString()} in / {summary.completionTokens.toLocaleString()} out
          </span>
        </div>

        <div className="pa-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="micro">Catalog Spend</span>
            <Coins size={14} style={{ color: "var(--pa-ok)" }} />
          </div>
          <div className="pa-stat-value">{formatUsd(summary.totalCostUsd)}</div>
          <span className="mono small" style={{ color: "var(--pa-t2)" }}>
            {summary.total > 0
              ? `${formatUsd(summary.totalCostUsd / summary.total)} avg / call`
              : "Estimated from model catalog"}
          </span>
        </div>

        <div className="pa-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="micro">Success &amp; Latency</span>
            <Clock size={14} style={{ color: "var(--pa-ac)" }} />
          </div>
          <div className="pa-stat-value">
            {summary.successRate === null ? "—" : `${summary.successRate.toFixed(1)}%`}
          </div>
          <span className="mono small" style={{ color: "var(--pa-t2)" }}>
            Avg {formatLatency(summary.avgLatencyMs)} · p95 {formatLatency(summary.p95LatencyMs)}
          </span>
        </div>
      </section>

      {/* Usage Over Time & Latency Distribution */}
      <section className="pa-grid-2">
        <div className="pa-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <span className="micro">Traffic &amp; Spend Timeline</span>
              <h2 style={{ fontSize: 16, fontWeight: 500, marginTop: 4 }}>Usage Over Time</h2>
            </div>
            <span className="pa-badge">{dailyBuckets.length} active day(s)</span>
          </div>

          {dailyBuckets.length === 0 ? (
            <div className="pa-empty-state" style={{ marginTop: 6, padding: 18 }}>
              <span className="mono small" style={{ color: "var(--pa-mute)" }}>
                NO TRAFFIC RECORDED FOR CURRENT FILTERS
              </span>
              <p style={{ fontSize: 13, color: "var(--pa-t2)", lineHeight: 1.55 }}>
                Send a prompt in the Playground, call the MCP endpoint, or run a DAG workflow to
                chart daily throughput and token spend.
              </p>
            </div>
          ) : (
            <div
              style={{
                display: "flex",
                alignItems: "flex-end",
                gap: 10,
                height: 170,
                padding: "16px 8px 4px",
                borderTop: "1px solid var(--pa-line)",
                borderBottom: "1px solid var(--pa-line)",
              }}
            >
              {dailyBuckets.map((bucket) => {
                const heightPct = Math.max(10, Math.round((bucket.count / maxDailyCount) * 100));
                return (
                  <div
                    key={bucket.day}
                    style={{
                      flex: 1,
                      minWidth: 32,
                      height: "100%",
                      display: "flex",
                      flexDirection: "column",
                      justifyContent: "flex-end",
                      alignItems: "center",
                      gap: 6,
                    }}
                    title={`${bucket.day}: ${bucket.count} requests, ${bucket.tokens} tokens, ${formatUsd(bucket.costUsd)}`}
                  >
                    <span className="pa-num small" style={{ color: "var(--pa-t1)" }}>
                      {bucket.count}
                    </span>
                    <div
                      style={{
                        width: "100%",
                        maxWidth: 38,
                        height: `${heightPct}%`,
                        borderRadius: "3px 3px 0 0",
                        background:
                          bucket.failed > 0
                            ? "linear-gradient(180deg, var(--pa-warn) 0%, var(--pa-ac) 100%)"
                            : "var(--pa-ac)",
                      }}
                    />
                    <span className="mono" style={{ fontSize: 10, color: "var(--pa-mute)" }}>
                      {bucket.day.slice(5)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="pa-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <span className="micro">Execution Timing</span>
              <h2 style={{ fontSize: 16, fontWeight: 500, marginTop: 4 }}>Latency Distribution</h2>
            </div>
            <span className="pa-badge">
              {summary.completed} measured sample{summary.completed === 1 ? "" : "s"}
            </span>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 6 }}>
            {latencyBuckets.map((bin) => (
              <div key={bin.label} style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    fontSize: 12,
                    color: "var(--pa-t1)",
                  }}
                >
                  <span className="mono">{bin.label}</span>
                  <span className="pa-num" style={{ color: "var(--pa-t2)" }}>
                    {bin.count}
                  </span>
                </div>
                <div
                  style={{
                    height: 8,
                    borderRadius: 3,
                    background: "var(--pa-surface-2)",
                    border: "1px solid var(--pa-line)",
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      width: `${bin.count === 0 ? 0 : Math.max(4, bin.pct)}%`,
                      height: "100%",
                      background: "var(--pa-ac)",
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Provider SLA & Probe Evidence */}
      <section className="pa-card">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 10,
          }}
        >
          <div>
            <span className="micro">Live Probe &amp; Guarantee Policy</span>
            <h2 style={{ fontSize: 16, fontWeight: 500, marginTop: 4 }}>
              Provider Health &amp; SLA Compliance
            </h2>
          </div>
          <span className="mono small" style={{ color: "var(--pa-mute)" }}>
            Probe {new Date(checkedAt).toISOString().slice(11, 19)} UTC · Policy &le;{" "}
            {DEFAULT_GUARANTEE.maxP95LatencyMs} ms p95 /{" "}
            {(DEFAULT_GUARANTEE.minSuccessRate * 100).toFixed(0)}% success (min{" "}
            {DEFAULT_GUARANTEE.minSamples} samples)
          </span>
        </div>

        <div className="pa-grid-3" style={{ marginTop: 6 }}>
          {slaEvaluations.map(({ provider, probe, evaluation }) => (
            <div
              key={provider.id}
              style={{
                padding: 14,
                borderRadius: 5,
                border: "1px solid var(--pa-line)",
                background: "var(--pa-surface-2)",
                display: "flex",
                flexDirection: "column",
                gap: 10,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <strong style={{ fontSize: 15 }}>{provider.name}</strong>
                <span
                  className={`pa-badge ${
                    evaluation.status === "within-terms"
                      ? "ok"
                      : evaluation.status === "eligible"
                        ? "warn"
                        : ""
                  }`}
                >
                  {evaluation.status}
                </span>
              </div>
              <div className="data-list" style={{ marginTop: 0 }}>
                <div>
                  <span>Live Probe</span>
                  <span className="pa-num small">{formatLatency(probe.latencyMs)}</span>
                </div>
                <div>
                  <span>Recorded Samples</span>
                  <span className="pa-num small">{evaluation.sampleCount}</span>
                </div>
                <div>
                  <span>Measured p95</span>
                  <span className="pa-num small">
                    {evaluation.p95LatencyMs === null ? "—" : `${evaluation.p95LatencyMs} ms`}
                  </span>
                </div>
                <div>
                  <span>Success Rate</span>
                  <span className="pa-num small">
                    {evaluation.sampleCount === 0
                      ? "—"
                      : `${(evaluation.successRate * 100).toFixed(1)}%`}
                  </span>
                </div>
              </div>
              <p style={{ fontSize: 12, color: "var(--pa-t2)", lineHeight: 1.5 }}>
                {evaluation.sampleCount < DEFAULT_GUARANTEE.minSamples ? (
                  <>
                    {DEFAULT_GUARANTEE.minSamples - evaluation.sampleCount} more run(s) needed to
                    trigger SLA guarantee check.
                  </>
                ) : evaluation.reasons.length > 0 ? (
                  evaluation.reasons.join(". ")
                ) : (
                  <span style={{ color: "var(--pa-ok)", display: "inline-flex", gap: 5, alignItems: "center" }}>
                    <ShieldCheck size={13} /> Within SLA guarantee terms
                  </span>
                )}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Provider / Model Breakdown Table */}
      <section style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 style={{ fontSize: 16, fontWeight: 500 }}>Provider &amp; Model Breakdown</h2>
          <span className="mono small" style={{ color: "var(--pa-mute)" }}>
            {modelBreakdown.length} active model(s)
          </span>
        </div>

        <div className="pa-table-wrap">
          <table className="pa-table">
            <thead>
              <tr>
                <th>Provider</th>
                <th>Model</th>
                <th>Requests</th>
                <th>Success Rate</th>
                <th>Tokens</th>
                <th>Avg Latency</th>
                <th>p95 Latency</th>
                <th>Catalog Spend</th>
              </tr>
            </thead>
            <tbody>
              {modelBreakdown.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: "center", padding: 24, color: "var(--pa-mute)" }}>
                    No model breakdown data for current filters.
                  </td>
                </tr>
              ) : (
                modelBreakdown.map((row) => (
                  <tr key={`${row.providerId}-${row.modelId}`}>
                    <td style={{ fontWeight: 500, color: "var(--pa-fg)" }}>{row.providerName}</td>
                    <td className="mono small">{row.modelId}</td>
                    <td className="pa-num">{row.requests}</td>
                    <td className="pa-num">{row.successRate.toFixed(1)}%</td>
                    <td className="pa-num">{row.tokens.toLocaleString()}</td>
                    <td className="pa-num">{formatLatency(row.avgLatencyMs)}</td>
                    <td className="pa-num">{formatLatency(row.p95LatencyMs)}</td>
                    <td className="pa-num">{formatUsd(row.costUsd)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Unified Execution & Inference Ledger */}
      <section style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 style={{ fontSize: 16, fontWeight: 500 }}>Recent Executions &amp; Requests</h2>
          <Link href="/app/activity" className="mono small" style={{ color: "var(--pa-ac)" }}>
            Full workflow ledger →
          </Link>
        </div>

        <div className="pa-table-wrap">
          <table className="pa-table">
            <thead>
              <tr>
                <th>Timestamp (UTC)</th>
                <th>Source</th>
                <th>Target / Workflow</th>
                <th>Provider · Model</th>
                <th>Status</th>
                <th>Latency</th>
                <th>Tokens</th>
                <th>Cost</th>
                <th>Inspect</th>
              </tr>
            </thead>
            <tbody>
              {filteredEvents.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: "center", padding: 26, color: "var(--pa-mute)" }}>
                    No execution telemetry matches the active filters.
                  </td>
                </tr>
              ) : (
                filteredEvents.slice(0, 40).map((evt) => (
                  <tr key={evt.id}>
                    <td className="pa-num small">
                      {new Date(evt.timestamp).toISOString().replace("T", " ").slice(0, 19)}
                    </td>
                    <td>
                      <span className={`pa-badge ${evt.source === "mcp" ? "accent" : ""}`}>
                        {evt.source}
                      </span>
                    </td>
                    <td style={{ fontWeight: 500, color: "var(--pa-fg)" }}>{evt.title}</td>
                    <td className="mono small">
                      {evt.providerName} · {evt.modelId}
                    </td>
                    <td>
                      <span className={`pa-badge ${evt.status === "completed" ? "ok" : "bad"}`}>
                        {evt.status === "completed" ? <CheckCircle2 size={10} /> : null}
                        {evt.status}
                      </span>
                    </td>
                    <td className="pa-num small">{evt.latencyMs} ms</td>
                    <td className="pa-num small">{evt.totalTokens.toLocaleString()}</td>
                    <td className="pa-num small">{formatUsd(evt.costUsd)}</td>
                    <td>
                      {evt.inspectHref ? (
                        <Link
                          href={evt.inspectHref}
                          className="mono small"
                          style={{ color: "var(--pa-ac)", textDecoration: "underline" }}
                        >
                          Run →
                        </Link>
                      ) : (
                        <span className="mono small" style={{ color: "var(--pa-mute)" }}>
                          —
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
