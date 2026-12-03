import Link from "next/link";
import { PublicShell } from "@/components/public-shell";

const MODES = [
  {
    mode: "Sandbox (Browser Local)",
    cost: "Free / Zero Keys",
    persistence: "Browser localStorage + synthetic sample cases",
    ai: "Deterministic local parser & evaluator",
    status: "Active out of the box",
  },
  {
    mode: "Server AI Reading",
    cost: "Configurable per-1M token rates",
    persistence: "Server Gemini proxy (/api/bidbox/ai)",
    ai: "GEMINI_API_KEY env var on server",
    status: "Returns HTTP 503 if unset",
  },
  {
    mode: "Institution Deployment",
    cost: "Self-hosted on ministry infra",
    persistence: "BIDBOX_API_URL institutional endpoint",
    ai: "Deterministic guards + optional Gemini",
    status: "Proxy wired in /api/bidbox/backend",
  },
];

export default function PricingPage() {
  return (
    <PublicShell>
      <div className="subpage-wrap">
        <div className="subpage-hero">
          <span className="kicker">Deployment &amp; Token Cost Transparency</span>
          <h1>Run locally in Sandbox, or configure AI and institutional storage.</h1>
          <p>
            BidBox requires zero external API keys to demonstrate deterministic rule checks,
            arithmetic verification, MAD price comparison, and SHA-256 audit logs. Token rates for
            optional Gemini reading are transparent and configurable in Integrations.
          </p>
          <div className="hero-actions">
            <Link className="button primary" href="/app/cases" prefetch={false}>
              Open Sandbox Cases →
            </Link>
            <Link className="button ghost" href="/app/integrations" prefetch={false}>
              Configure Token Rates &amp; Keys
            </Link>
          </div>
        </div>

        <div className="editorial-grid-2" style={{ marginBottom: 32 }}>
          <div className="editorial-card">
            <span className="micro">Deterministic Core</span>
            <div className="settlement-amount">
              <strong>0</strong>
              <span>external API calls needed for math, dates, MAD, or audit verification</span>
            </div>
            <p>
              All arithmetic, deadline checks, quote verification, and SHA-256 log verification run
              deterministically in code with zero LLM cost.
            </p>
          </div>

          <div className="editorial-card">
            <span className="micro">Optional AI Document Reading</span>
            <div className="settlement-amount">
              <strong>Configurable</strong>
              <span>input &amp; output USD / 1M token estimate</span>
            </div>
            <p>
              When <code>GEMINI_API_KEY</code> is set on the server, BidBox tracks request tokens
              and estimates cost using the configurable rates set in the Integrations screen.
            </p>
          </div>
        </div>

        <span className="kicker">Deployment Modes</span>
        <div className="table-wrap" style={{ marginTop: 14 }}>
          <table className="market-table">
            <thead>
              <tr>
                <th>Deployment Mode</th>
                <th>Requirements</th>
                <th>Storage &amp; Persistence</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {MODES.map((row) => (
                <tr key={row.mode} style={{ cursor: "default" }}>
                  <td style={{ fontWeight: 500 }}>{row.mode}</td>
                  <td>{row.ai}</td>
                  <td>{row.persistence}</td>
                  <td className="mono">{row.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </PublicShell>
  );
}
