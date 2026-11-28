import Link from "next/link";
import { listExecutions } from "@/lib/workflow/store";

export const dynamic = "force-dynamic";

export default function ActivityPage() {
  const executions = listExecutions();

  return (
    <div>
      <div className="pa-page-head">
        <div>
          <span className="pa-kicker">Observability · Activity Ledger</span>
          <h1>Unified Workflow Activity</h1>
          <p className="pa-page-sub">
            Persisted workflow runs, measured latency totals, token counts, and catalog cost
            summaries recorded on this control plane.
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Link href="/app/analytics" className="pa-btn">
            View Full Analytics
          </Link>
          <Link href="/app/workspace/smart-inference-route" className="pa-btn primary">
            Run Workflow →
          </Link>
        </div>
      </div>

      {executions.length === 0 ? (
        <div className="pa-empty-state">
          <span className="pa-kicker">No Recorded Activity</span>
          <h2 style={{ fontSize: 19, fontWeight: 500 }}>No workflow executions yet.</h2>
          <p style={{ fontSize: 13.5, color: "var(--pa-t2)", maxWidth: "52ch", lineHeight: 1.55 }}>
            Execute Smart Inference Route or a custom graph in Workspace to see verified runs,
            branch logs, and cost totals appear here.
          </p>
          <Link href="/app/workspace/smart-inference-route" className="pa-btn primary">
            Open Smart Inference Route →
          </Link>
        </div>
      ) : (
        <div className="pa-table-wrap">
          <table className="pa-table">
            <thead>
              <tr>
                <th>Started (UTC)</th>
                <th>Workflow</th>
                <th>Status</th>
                <th>Duration</th>
                <th>Tokens</th>
                <th>Catalog Cost</th>
                <th>Inspect</th>
              </tr>
            </thead>
            <tbody>
              {executions.map((run) => (
                <tr key={run.id}>
                  <td className="pa-num small">
                    {new Date(run.startedAt).toISOString().replace("T", " ").slice(0, 19)}
                  </td>
                  <td style={{ fontWeight: 500, color: "var(--pa-fg)" }}>{run.workflowName}</td>
                  <td>
                    <span
                      className={`pa-badge ${
                        run.status === "completed"
                          ? "ok"
                          : run.status === "partial"
                            ? "warn"
                            : "bad"
                      }`}
                    >
                      {run.status}
                    </span>
                  </td>
                  <td className="pa-num small">{run.totalDurationMs ?? 0} ms</td>
                  <td className="pa-num small">{run.totalTokens.toLocaleString()}</td>
                  <td className="pa-num small">${run.totalCostUsd.toFixed(6)}</td>
                  <td>
                    <Link
                      href={`/app/workspace/${encodeURIComponent(run.workflowId)}/runs/${encodeURIComponent(run.id)}`}
                      className="mono small"
                      style={{ color: "var(--pa-ac)", textDecoration: "underline" }}
                    >
                      Inspect run →
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
