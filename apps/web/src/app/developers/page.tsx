import Link from "next/link";
import { PublicShell } from "@/components/public-shell";

const LIVE_ENDPOINTS = [
  {
    method: "GET",
    path: "/api/health",
    summary: "Reports Sandbox mode, GEMINI_API_KEY configuration, and optional BIDBOX_API_URL.",
  },
  {
    method: "POST",
    path: "/api/bidbox/ai",
    summary:
      "Server-side Gemini document extraction proxy (returns HTTP 503 if GEMINI_API_KEY is unset).",
  },
  {
    method: "POST",
    path: "/api/bidbox/backend",
    summary: "Forwards institutional sync payloads when BIDBOX_API_URL is configured on the server.",
  },
  {
    method: "GET",
    path: "/embed/review",
    summary: "Embeddable committee review panel suitable for agency e-GP portal iframes.",
  },
];

export default function DevelopersPage() {
  return (
    <PublicShell>
      <div className="subpage-wrap">
        <div className="subpage-hero">
          <span className="kicker">API, Proxy &amp; Embed Surface</span>
          <h1>Connect BidBox to agency portals and optional server AI.</h1>
          <p>
            Deterministic compliance checks, math verification, and SHA-256 audit logging run
            without external keys. Configure server-side environment variables to enable live
            Gemini reading or external institutional storage.
          </p>
          <div className="hero-actions">
            <Link className="button primary" href="/app/integrations" prefetch={false}>
              Open Integrations Console →
            </Link>
            <Link className="button ghost" href="/embed/review" prefetch={false}>
              Preview Embed Panel
            </Link>
            <Link className="button ghost" href="/docs/reference/api-reference">
              API Reference
            </Link>
          </div>
        </div>

        <div className="editorial-grid-2">
          <div className="editorial-card">
            <span className="micro">Server-Side AI Extraction</span>
            <h2>POST /api/bidbox/ai</h2>
            <p>
              Calls Gemini server-side using GEMINI_API_KEY and filters output through BidBox
              quote-verification and non-accusatory language linters. Returns HTTP 503 cleanly when
              unset.
            </p>
            <pre className="hero-code">
{`POST /api/bidbox/ai
Content-Type: application/json

{
  "task": "extract_criteria",
  "caseTitle": "MOH-ET-2026-041",
  "pages": [{ "page": 1, "text": "..." }]
}`}
            </pre>
          </div>

          <div className="editorial-card">
            <span className="micro">Portal Integration</span>
            <h2>Iframe Embed &amp; Planned MCP</h2>
            <p>
              Embed the read-safe committee panel via iframe, or inspect the planned MCP server JSON
              configuration inside the Integrations screen.
            </p>
            <pre className="hero-code">
{`<iframe
  src="http://127.0.0.1:3000/embed/review"
  width="100%"
  height="720"
  title="BidBox Procurement Review Panel"
></iframe>`}
            </pre>
          </div>
        </div>

        <div style={{ marginTop: 32 }}>
          <span className="kicker">Implemented HTTP &amp; Embed Routes</span>
          <h2 style={{ marginTop: 10, fontSize: 28, fontWeight: 500, letterSpacing: "-0.03em" }}>
            Current Endpoints
          </h2>
          <div className="table-wrap" style={{ marginTop: 18 }}>
            <table className="market-table">
              <thead>
                <tr>
                  <th>Method</th>
                  <th>Route</th>
                  <th>Behavior</th>
                </tr>
              </thead>
              <tbody>
                {LIVE_ENDPOINTS.map((item) => (
                  <tr key={item.path} style={{ cursor: "default" }}>
                    <td className="mono">{item.method}</td>
                    <td className="mono">{item.path}</td>
                    <td>{item.summary}</td>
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
