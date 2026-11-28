import Link from "next/link";
import { notFound } from "next/navigation";
import { getExecution, getWorkflow } from "@/lib/workflow/store";

export const dynamic = "force-dynamic";

export default async function ExecutionRunInspectionPage({
  params,
}: {
  params: Promise<{ workflowId: string; runId: string }>;
}) {
  const { workflowId, runId } = await params;
  const decodedWfId = decodeURIComponent(workflowId);
  const decodedRunId = decodeURIComponent(runId);

  const workflow = getWorkflow(decodedWfId);
  const run = getExecution(decodedRunId);

  if (!run) {
    notFound();
  }

  const comparisons = run.finalOutput?.comparisons ?? [];

  return (
    <div>
      <div className="pa-page-head">
        <div>
          <span className="kicker">Execution Inspection · {run.id}</span>
          <h1>{workflow?.name ?? run.workflowName}</h1>
          <p className="pa-page-sub">
            Started {new Date(run.startedAt).toISOString()} · Status: <strong>{run.status}</strong>
          </p>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link
            href={`/app/workspace/${encodeURIComponent(run.workflowId)}`}
            className="pa-btn primary"
          >
            ← Back to Visual Editor
          </Link>
          <Link href="/app/activity" className="pa-btn">
            Activity Log
          </Link>
        </div>
      </div>

      <div className="pa-grid-4">
        <div className="pa-card">
          <span className="micro">Run Status</span>
          <div className="pa-stat-value" style={{ fontSize: 22 }}>
            {run.status.toUpperCase()}
          </div>
        </div>
        <div className="pa-card">
          <span className="micro">Total Duration</span>
          <div className="pa-stat-value">{run.totalDurationMs ?? 0} ms</div>
        </div>
        <div className="pa-card">
          <span className="micro">Total Tokens</span>
          <div className="pa-stat-value">{run.totalTokens}</div>
        </div>
        <div className="pa-card">
          <span className="micro">Catalog Cost</span>
          <div className="pa-stat-value">${run.totalCostUsd.toFixed(6)}</div>
        </div>
      </div>

      {run.finalOutput ? (
        <section className="pa-card" style={{ marginTop: 22 }}>
          <span className="micro">Final Routed Output</span>
          {run.finalOutput.reasoning ? (
            <p className="mono small" style={{ color: "var(--accent)" }}>
              {run.finalOutput.reasoning}
            </p>
          ) : null}
          <pre className="pw-output-pre">{run.finalOutput.text}</pre>
        </section>
      ) : null}

      {comparisons.length > 0 ? (
        <section className="pa-card" style={{ marginTop: 22 }}>
          <span className="micro">Parallel Branch Comparison</span>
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
                  <th>Output / Error</th>
                </tr>
              </thead>
              <tbody>
                {comparisons.map((c) => (
                  <tr key={c.nodeId}>
                    <td style={{ fontWeight: 600 }}>{c.nodeLabel}</td>
                    <td className="mono small">
                      {c.providerName} · {c.upstreamModel ?? c.modelId}
                    </td>
                    <td className="mono small">{c.status}</td>
                    <td className="mono small">{c.latencyMs} ms</td>
                    <td className="mono small">{c.usage?.totalTokens ?? "—"}</td>
                    <td className="mono small">
                      {c.costUsd != null ? `$${c.costUsd.toFixed(6)}` : "—"}
                    </td>
                    <td>{c.error ?? c.text ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      <section className="pa-card" style={{ marginTop: 22 }}>
        <span className="micro">Execution Logs ({run.logs.length})</span>
        <div>
          {run.logs.map((entry) => (
            <div key={entry.id} className="pw-log-row">
              <span className="pw-log-time">
                {new Date(entry.timestamp).toISOString().slice(11, 23)}
              </span>
              <span className={`pw-log-level ${entry.level}`}>{entry.level}</span>
              <span className="pw-log-node">{entry.nodeLabel ?? "engine"}</span>
              <span className="pw-log-msg">{entry.message}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
