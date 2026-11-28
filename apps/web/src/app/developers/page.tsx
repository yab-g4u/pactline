import Link from "next/link";
import { PublicShell } from "@/components/public-shell";
import { PACTLINE_MCP_WORKFLOW_TOOLS } from "@/lib/mcp/workflow-tools";

export default function DevelopersPage() {
  return (
    <PublicShell>
      <div className="subpage-wrap">
        <div className="subpage-hero">
          <span className="kicker">Developer Surface</span>
          <h1>One inference gateway, DAG runner, and MCP tool contract.</h1>
          <p>
            Build workflows in the visual editor or call Pactline endpoints directly over HTTP,
            Server-Sent Events, and MCP-compatible tool schemas.
          </p>
          <div className="hero-actions">
            <Link className="button primary" href="/app" prefetch={false}>
              Launch App →
            </Link>
            <Link className="button ghost" href="/app/settings/api-keys" prefetch={false}>
              Manage API Keys
            </Link>
            <Link className="button ghost" href="/docs/inference/inference-gateway">
              API & MCP Reference
            </Link>
          </div>
        </div>

        <div className="editorial-grid-2">
          <div className="editorial-card">
            <span className="micro">Gateway HTTP Endpoint</span>
            <h2>Direct Inference</h2>
            <p>
              Normalized provider invocation returning real upstream text, token accounting,
              measured latency, and catalog pricing breakdown.
            </p>
            <pre className="hero-code">
{`POST /api/inference
Content-Type: application/json

{
  "providerId": "pollinations",
  "modelId": "openai-fast",
  "prompt": "Summarize Pactline SLA guarantees."
}`}
            </pre>
          </div>

          <div className="editorial-card">
            <span className="micro">Workflow Execution SSE</span>
            <h2>Streaming DAG Execution</h2>
            <p>
              Execute saved workflows or inline graph JSON with concurrent wave execution and
              real-time node status and log events.
            </p>
            <pre className="hero-code">
{`POST /api/workflows/execute
Accept: text/event-stream

{
  "workflowId": "smart-inference-route",
  "stream": true
}`}
            </pre>
          </div>
        </div>

        <div style={{ marginTop: 32 }}>
          <span className="kicker">Future External MCP Interface</span>
          <h2 style={{ marginTop: 10, fontSize: 28, fontWeight: 500, letterSpacing: "-0.03em" }}>
            Shared MCP Tool Definitions
          </h2>
          <div className="table-wrap" style={{ marginTop: 18 }}>
            <table className="market-table">
              <thead>
                <tr>
                  <th>Tool Name</th>
                  <th>Description</th>
                  <th>Backing Service</th>
                </tr>
              </thead>
              <tbody>
                {PACTLINE_MCP_WORKFLOW_TOOLS.map((tool) => (
                  <tr key={tool.name} style={{ cursor: "default" }}>
                    <td className="mono">{tool.name}</td>
                    <td>{tool.description}</td>
                    <td className="mono small">apps/web/src/lib/mcp/workflow-tools.ts</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </PublicShell>
  );
}
