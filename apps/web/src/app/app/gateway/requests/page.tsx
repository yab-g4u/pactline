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
          <span className="pa-kicker">Platform · Gateway</span>
          <h1>Request History</h1>
          <p className="pa-page-sub">
            Measured provider calls dispatched by workflow runs through Pactline&apos;s inference
            gateway. Direct playground and MCP calls are indexed in Analytics.
          </p>
        </div>
        <Link href="/app/playground" className="pa-btn primary">
          New Direct Request →
        </Link>
      </div>

      <div className="pa-subnav">
        <Link href="/app/gateway" className="pa-subnav-link">
          Overview
        </Link>
        <Link href="/app/playground" className="pa-subnav-link">
          Playground
        </Link>
        <Link href="/app/gateway/requests" className="pa-subnav-link active">
          Requests
        </Link>
      </div>

      {modelCalls.length === 0 ? (
        <div className="pa-empty-state">
          <span className="pa-kicker">No Persisted Gateway Calls Yet</span>
          <h2 style={{ fontSize: 19, fontWeight: 500 }}>Run a workflow to record gateway calls.</h2>
          <p style={{ fontSize: 13.5, color: "var(--pa-t2)", maxWidth: "52ch", lineHeight: 1.55 }}>
            Pactline only displays real measured executions—never synthetic logs. Execute Smart
            Inference Route to populate this table with actual provider calls.
          </p>
          <Link href="/app/workspace/smart-inference-route" className="pa-btn primary">
            Run Smart Inference Route →
          </Link>
        </div>
      ) : (
        <div className="pa-table-wrap">
          <table className="pa-table">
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
                <tr key={`${run.id}-${nr.nodeId}`}>
                  <td className="pa-num small">
                    {new Date(nr.startedAt).toISOString().slice(11, 19)}
                  </td>
                  <td style={{ fontWeight: 500, color: "var(--pa-fg)" }}>{run.workflowName}</td>
                  <td className="mono small">
                    {nr.metrics?.providerId ?? nr.label} · {nr.metrics?.modelId ?? "—"}
                  </td>
                  <td>
                    <span className={`pa-badge ${nr.status === "completed" ? "ok" : "bad"}`}>
                      {nr.status}
                    </span>
                  </td>
                  <td className="pa-num small">{nr.metrics?.latencyMs ?? nr.durationMs ?? 0} ms</td>
                  <td className="pa-num small">{nr.metrics?.totalTokens ?? "—"}</td>
                  <td>
                    <Link
                      href={`/app/workspace/${encodeURIComponent(run.workflowId)}/runs/${encodeURIComponent(run.id)}`}
                      className="mono small"
                      style={{ color: "var(--pa-ac)", textDecoration: "underline" }}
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
