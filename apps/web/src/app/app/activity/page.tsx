import Link from "next/link";
import { listExecutions } from "@/lib/workflow/store";

export const dynamic = "force-dynamic";

export default function ActivityPage() {
  const executions = listExecutions();

  return (
    <div>
      <div className="pa-page-head">
        <div>
          <span className="kicker">Financials · Activity</span>
          <h1>Unified Activity</h1>
          <p className="pa-page-sub">
            Persisted workflow runs, measured latency totals, token counts, and catalog cost
            summaries recorded on this control plane.
          </p>
        </div>
        <Link href="/app/workspace/smart-inference-route" className="pa-btn primary">
          Run Workflow →
        </Link>
      </div>

      {executions.length === 0 ? (
        <div className="pa-empty-state">
          <span className="kicker">No Recorded Activity</span>
          <h2 style={{ fontSize: 20, fontWeight: 500 }}>No workflow executions yet.</h2>
          <p style={{ fontSize: 13.5, color: "var(--muted)", maxWidth: "52ch" }}>
            Execute Smart Inference Route or a custom graph in Workspace to see verified runs,
            branch logs, and cost totals appear here.
          </p>
          <Link href="/app/workspace/smart-inference-route" className="pa-btn primary">
            Open Smart Inference Route →
          </Link>
        </div>
      ) : (
        <div className="table-wrap" style={{ marginTop: 0 }}>
          <table className="market-table">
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
                <tr key={run.id} style={{ cursor: "default" }}>
                  <td className="mono small">
                    {new Date(run.startedAt).toISOString().replace("T", " ").slice(0, 19)}
                  </td>
                  <td style={{ fontWeight: 500 }}>{run.workflowName}</td>
                  <td>
                    <span
                      className={`tag ${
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
                  <td className="mono small">{run.totalDurationMs ?? 0} ms</td>
                  <td className="mono small">{run.totalTokens}</td>
                  <td className="mono small">${run.totalCostUsd.toFixed(6)}</td>
                  <td>
                    <Link
                      href={`/app/workspace/${encodeURIComponent(run.workflowId)}/runs/${encodeURIComponent(run.id)}`}
                      className="mono small"
                      style={{ color: "var(--accent)", textDecoration: "underline" }}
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
