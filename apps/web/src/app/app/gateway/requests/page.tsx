import Link from "next/link";
import { listExecutions } from "@/lib/workflow/store";

export const dynamic = "force-dynamic";

export default function GatewayRequestsPage() {
  const executions = listExecutions();
  const modelCalls = executions.flatMap((run) =>
    Object.values(run.nodeResults)
      .filter((nr) => nr.nodeType === "model")
      .map((nr) => ({ run, nr })),
  );

  return (
    <div>
      <div className="pa-page-head">
        <div>
          <span className="kicker">Platform · Gateway</span>
          <h1>Request History</h1>
          <p className="pa-page-sub">
            Measured provider calls dispatched by workflow runs through Pactline&apos;s inference
            gateway. Standalone playground calls remain ephemeral in the active browser tab.
          </p>
        </div>
        <Link href="/app/gateway/playground" className="pa-btn primary">
          New Direct Request →
        </Link>
      </div>

      <div className="pa-subnav">
        <Link href="/app/gateway" className="pa-subnav-link">
          Overview
        </Link>
        <Link href="/app/gateway/playground" className="pa-subnav-link">
          Playground
        </Link>
        <Link href="/app/gateway/requests" className="pa-subnav-link active">
          Requests
        </Link>
      </div>

      {modelCalls.length === 0 ? (
        <div className="pa-empty-state">
          <span className="kicker">No Persisted Gateway Calls Yet</span>
          <h2 style={{ fontSize: 20, fontWeight: 500 }}>Run a workflow to record gateway calls.</h2>
          <p style={{ fontSize: 13.5, color: "var(--muted)", maxWidth: "52ch" }}>
            Pactline only displays real measured executions—never synthetic logs. Execute Smart
            Inference Route to populate this table with actual provider calls.
          </p>
          <Link href="/app/workspace/smart-inference-route" className="pa-btn primary">
            Run Smart Inference Route →
          </Link>
        </div>
      ) : (
        <div className="table-wrap" style={{ marginTop: 0 }}>
          <table className="market-table">
            <thead>
              <tr>
                <th>Time (UTC)</th>
                <th>Workflow</th>
                <th>Provider / Model</th>
                <th>Status</th>
                <th>Latency</th>
                <th>Tokens</th>
                <th>Run</th>
              </tr>
            </thead>
            <tbody>
              {modelCalls.map(({ run, nr }) => (
                <tr key={`${run.id}-${nr.nodeId}`} style={{ cursor: "default" }}>
                  <td className="mono small">
                    {new Date(nr.startedAt).toISOString().slice(11, 19)}
                  </td>
                  <td>{run.workflowName}</td>
                  <td className="mono small">
                    {nr.metrics?.providerId ?? nr.label} · {nr.metrics?.modelId ?? "—"}
                  </td>
                  <td>
                    <span className={`tag ${nr.status === "completed" ? "ok" : "bad"}`}>
                      {nr.status}
                    </span>
                  </td>
                  <td className="mono small">{nr.metrics?.latencyMs ?? nr.durationMs ?? 0} ms</td>
                  <td className="mono small">{nr.metrics?.totalTokens ?? "—"}</td>
                  <td>
                    <Link
                      href={`/app/workspace/${encodeURIComponent(run.workflowId)}/runs/${encodeURIComponent(run.id)}`}
                      className="mono small"
                      style={{ color: "var(--accent)", textDecoration: "underline" }}
                    >
                      Inspect →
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
