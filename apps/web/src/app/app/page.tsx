import Link from "next/link";
import { PROVIDERS } from "@/lib/catalog";
import { isProviderConfigured } from "@/lib/provider-probe";
import { listExecutions, listWorkflows } from "@/lib/workflow/store";

export const dynamic = "force-dynamic";

export default function AppOverviewPage() {
  const workflows = listWorkflows();
  const executions = listExecutions();
  const configuredCount = PROVIDERS.filter((p) => isProviderConfigured(p)).length;
  const recentRuns = executions.slice(0, 6);

  return (
    <div>
      <div className="pa-page-head">
        <div>
          <span className="kicker">Platform Overview</span>
          <h1>Inference Control Plane</h1>
          <p className="pa-page-sub">
            Orchestrate parallel AI inference graphs, inspect measured latency and cost evidence,
            and verify Solana devnet USDC settlement.
          </p>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link href="/app/workspace/smart-inference-route" className="pa-btn accent">
            Open Smart Inference Route →
          </Link>
          <Link href="/app/workspace/new" className="pa-btn">
            Create Workflow
          </Link>
        </div>
      </div>

      <div className="pa-grid-4">
        <div className="pa-card">
          <span className="micro">Saved Workflows</span>
          <div className="pa-stat-value">{workflows.length}</div>
          <Link href="/app/workspace" className="mono small" style={{ color: "var(--accent)" }}>
            Open workspace list →
          </Link>
        </div>

        <div className="pa-card">
          <span className="micro">Recorded Executions</span>
          <div className="pa-stat-value">{executions.length}</div>
          <Link href="/app/activity" className="mono small" style={{ color: "var(--accent)" }}>
            View activity log →
          </Link>
        </div>

        <div className="pa-card">
          <span className="micro">Configured Providers</span>
          <div className="pa-stat-value">
            {configuredCount} / {PROVIDERS.length}
          </div>
          <Link href="/app/marketplace" className="mono small" style={{ color: "var(--accent)" }}>
            Inspect providers →
          </Link>
        </div>

        <div className="pa-card">
          <span className="micro">MCP Interface</span>
          <div className="pa-stat-value">4 Tools</div>
          <Link href="/app/settings/mcp" className="mono small" style={{ color: "var(--accent)" }}>
            Configure MCP →
          </Link>
        </div>
      </div>

      <div className="pa-grid-2" style={{ marginTop: 24 }}>
        <section className="pa-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <span className="micro">Primary Destination</span>
              <h2 style={{ marginTop: 4, fontSize: 19, fontWeight: 500 }}>Workflows</h2>
            </div>
            <Link href="/app/workspace" className="pa-btn">
              All workflows
            </Link>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {workflows.slice(0, 5).map((wf) => (
              <Link
                key={wf.id}
                href={`/app/workspace/${encodeURIComponent(wf.id)}`}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "10px 12px",
                  borderRadius: 8,
                  border: "1px solid var(--line)",
                  background: "var(--paper)",
                }}
              >
                <div>
                  <div style={{ fontWeight: 500, fontSize: 14 }}>{wf.name}</div>
                  <div className="mono small" style={{ color: "var(--muted)" }}>
                    {wf.nodes.length} nodes · {wf.edges.length} edges
                  </div>
                </div>
                <span className="mono small" style={{ color: "var(--accent)" }}>
                  Edit →
                </span>
              </Link>
            ))}
          </div>
        </section>

        <section className="pa-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <span className="micro">Measured Evidence</span>
              <h2 style={{ marginTop: 4, fontSize: 19, fontWeight: 500 }}>Recent Runs</h2>
            </div>
            <Link href="/app/activity" className="pa-btn">
              Full activity
            </Link>
          </div>

          {recentRuns.length === 0 ? (
            <div className="pa-empty-state" style={{ padding: 20 }}>
              <p style={{ fontSize: 13.5, color: "var(--muted)" }}>
                No workflow executions recorded yet. Run Smart Inference Route to generate real
                provider latency and token measurements.
              </p>
              <Link href="/app/workspace/smart-inference-route" className="pa-btn primary">
                Run Smart Inference Route →
              </Link>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {recentRuns.map((run) => (
                <Link
                  key={run.id}
                  href={`/app/workspace/${encodeURIComponent(run.workflowId)}/runs/${encodeURIComponent(run.id)}`}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "10px 12px",
                    borderRadius: 8,
                    border: "1px solid var(--line)",
                    background: "var(--paper)",
                    gap: 10,
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 500, fontSize: 13.5 }}>{run.workflowName}</div>
                    <div className="mono small" style={{ color: "var(--muted)" }}>
                      {run.totalDurationMs ?? 0} ms · {run.totalTokens} tokens · $
                      {run.totalCostUsd.toFixed(6)}
                    </div>
                  </div>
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
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
