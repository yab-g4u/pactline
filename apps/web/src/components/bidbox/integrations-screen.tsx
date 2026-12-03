"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { Check, Copy, ExternalLink, RefreshCw } from "lucide-react";
import {
  DEFAULT_TOKEN_PRICING,
  loadTokenPricing,
  saveTokenPricing,
} from "@/lib/bidbox/client-store";
import type { TokenPricingConfig } from "@/lib/bidbox/types";

export function IntegrationsClient({
  geminiConfigured,
  groqConfigured,
  searxngConfigured,
  backendConfigured,
}: {
  geminiConfigured: boolean;
  groqConfigured: boolean;
  searxngConfigured: boolean;
  backendConfigured: boolean;
}) {
  const [pricing, setPricing] = useState<TokenPricingConfig>(DEFAULT_TOKEN_PRICING);
  const [savedNotice, setSavedNotice] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [probeStatus, setProbeStatus] = useState<string | null>(null);

  useEffect(() => {
    setPricing(loadTokenPricing());
  }, []);

  function handleSavePricing(e: FormEvent) {
    e.preventDefault();
    saveTokenPricing(pricing);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  }

  async function handleCopy(id: string, text: string) {
    await navigator.clipboard?.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  }

  async function handleProbeBackend() {
    setProbeStatus("Checking /api/bidbox/backend…");
    try {
      const res = await fetch("/api/bidbox/backend", { cache: "no-store" });
      const data = (await res.json()) as { mode?: string; message?: string };
      setProbeStatus(`${res.status} · mode=${data.mode ?? "sandbox"} · ${data.message ?? ""}`);
    } catch (cause) {
      setProbeStatus(cause instanceof Error ? cause.message : String(cause));
    }
  }

  const mcpSnippet = JSON.stringify(
    {
      mcpServers: {
        bidbox: {
          command: "npx",
          args: ["@bidbox/mcp-client", "--api-url", "https://your-bidbox-host.example/api/bidbox/backend"],
          env: {
            BIDBOX_API_URL: "https://your-bidbox-host.example",
          },
        },
      },
    },
    null,
    2,
  );

  const iframeSnippet = `<iframe
  src="/embed/review?case=case-et-med-2026-041"
  title="BidBox Committee Review Panel"
  style="width:100%;min-height:540px;border:1px solid #d8d9e2;border-radius:6px;"
></iframe>`;

  const rows = [
    {
      capability: "Browser PDF / DOCX / TXT / CSV Extraction & PII Redaction",
      status: "Live",
      badgeClass: "pa-badge ok",
      detail: "Runs locally in browser via Web DecompressionStream; emails, phones, IDs, and names redacted on upload.",
    },
    {
      capability: "Deterministic Math, Date Expiry, Median/MAD & SHA-256 Audit Log",
      status: "Live",
      badgeClass: "pa-badge ok",
      detail: "Pure TypeScript code; zero LLM arithmetic or date comparisons.",
    },
    {
      capability: "Gemini Assisted Clause Extraction & Compliance Matching",
      status: geminiConfigured ? "Live" : "Sandbox",
      badgeClass: geminiConfigured ? "pa-badge ok" : "pa-badge warn",
      detail: geminiConfigured
        ? "GEMINI_API_KEY configured on server; every returned quote is verified against exact page text."
        : "GEMINI_API_KEY not set on server. /api/bidbox/ai honestly returns HTTP 503 while Sandbox deterministic checks stay operational.",
    },
    {
      capability: "Groq Procurement Explainable AI (XAI)",
      status: groqConfigured ? "Live" : "Sandbox",
      badgeClass: groqConfigured ? "pa-badge ok" : "pa-badge warn",
      detail: groqConfigured
        ? "GROQ_API_KEY configured on server; procurement-only natural-language XAI briefs active with deterministic fallback."
        : "GROQ_API_KEY not set in Settings > Secrets. /api/bidbox/groq returns HTTP 503 while Deterministic XAI explanations remain available.",
    },
    {
      capability: "SearXNG Procurement & Reference Price Search",
      status: "Live",
      badgeClass: "pa-badge ok",
      detail: searxngConfigured
        ? "Zero API key required. Uses configured SEARXNG_URL plus World Bank, OpenFDA, and Wikipedia procurement fallbacks."
        : "Zero API key required. Works out of the box via public SearXNG endpoints + open World Bank, OpenFDA, and Wikipedia procurement registries (optional SEARXNG_URL supported).",
    },
    {
      capability: "API Sliding-Window Rate Limiting",
      status: "Live",
      badgeClass: "pa-badge ok",
      detail: "Active on /api/bidbox/ai (20/min), /api/bidbox/groq (20/min), and /api/bidbox/search (25/min) with Retry-After headers.",
    },
    {
      capability: "Institution Server Sync (BIDBOX_API_URL)",
      status: backendConfigured ? "Live" : "Sandbox",
      badgeClass: backendConfigured ? "pa-badge ok" : "pa-badge warn",
      detail: backendConfigured
        ? "Server routes proxy cases and gates to BIDBOX_API_URL."
        : "BIDBOX_API_URL not set; case edits persist in browser localStorage.",
    },
    {
      capability: "Clarification Email Sending",
      status: "Planned",
      badgeClass: "pa-badge",
      detail: "Not connected. Approved Gate (b) clarifications display 'Not sent' and export as Markdown.",
    },
    {
      capability: "National e-Procurement Portal / ERP Webhook Sync",
      status: "Planned",
      badgeClass: "pa-badge",
      detail: "Scheduled for institutional deployment via authenticated API adapter.",
    },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div className="pa-page-head">
        <div>
          <span className="pa-kicker">Honesty Map &amp; Configuration</span>
          <h1>Integrations: Live vs Sandbox vs Planned</h1>
          <p className="pa-page-sub">
            BidBox never simulates external integrations as connected when they are offline or
            unconfigured. Inspect exact system status, token pricing rates, and embed snippets below.
          </p>
        </div>

        <button type="button" className="pa-btn small" onClick={handleProbeBackend}>
          <RefreshCw size={13.5} />
          Probe Backend Proxy
        </button>
      </div>

      {probeStatus ? (
        <div className="pa-card" style={{ fontSize: 12.5, fontFamily: "var(--pa-mono)" }}>
          {probeStatus}
        </div>
      ) : null}

      <div className="pa-table-wrap">
        <table className="pa-table">
          <thead>
            <tr>
              <th>Capability</th>
              <th>Status</th>
              <th>Honest Behavior</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.capability}>
                <td style={{ fontWeight: 500 }}>{r.capability}</td>
                <td>
                  <span className={r.badgeClass}>{r.status}</span>
                </td>
                <td style={{ fontSize: 13, color: "var(--pa-t2)" }}>{r.detail}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="pa-grid-2">
        <form onSubmit={handleSavePricing} className="pa-card">
          <span className="pa-kicker">Configurable Cost Telemetry</span>
          <h2 style={{ fontSize: 17, fontWeight: 500 }}>Gemini Token Cost Estimate Rates</h2>
          <p style={{ fontSize: 13, color: "var(--pa-t2)" }}>
            Cost shown in the case header and report is computed strictly from token usage
            reported by the Gemini API using these rates per 1M tokens.
          </p>
          <div className="pa-grid-2">
            <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span className="pa-kicker">Input USD / 1M tokens</span>
              <input
                type="number"
                step="0.01"
                min="0"
                className="pa-input"
                value={pricing.inputUsdPerMillion}
                onChange={(e) =>
                  setPricing((p) => ({ ...p, inputUsdPerMillion: Number(e.target.value) || 0 }))
                }
              />
            </label>
            <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span className="pa-kicker">Output USD / 1M tokens</span>
              <input
                type="number"
                step="0.01"
                min="0"
                className="pa-input"
                value={pricing.outputUsdPerMillion}
                onChange={(e) =>
                  setPricing((p) => ({ ...p, outputUsdPerMillion: Number(e.target.value) || 0 }))
                }
              />
            </label>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <button type="submit" className="pa-btn primary small">
              Save Rates
            </button>
            {savedNotice ? (
              <span className="pa-badge ok">Saved to browser</span>
            ) : null}
          </div>
        </form>

        <div className="pa-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <span className="pa-kicker">Embeddable Review Panel</span>
              <h2 style={{ fontSize: 17, fontWeight: 500, marginTop: 4 }}>
                Drop-in Iframe Committee Widget
              </h2>
            </div>
            <Link href="/embed/review" className="pa-btn small">
              Preview
              <ExternalLink size={12.5} />
            </Link>
          </div>
          <pre
            style={{
              padding: 10,
              borderRadius: 4,
              background: "var(--pa-bg)",
              border: "1px solid var(--pa-line)",
              fontFamily: "var(--pa-mono)",
              fontSize: 11,
              whiteSpace: "pre-wrap",
            }}
          >
            {iframeSnippet}
          </pre>
          <div>
            <button
              type="button"
              className="pa-btn small"
              onClick={() => handleCopy("iframe", iframeSnippet)}
            >
              {copiedId === "iframe" ? <Check size={13} /> : <Copy size={13} />}
              {copiedId === "iframe" ? "Copied" : "Copy Iframe Snippet"}
            </button>
          </div>
        </div>
      </div>

      <div className="pa-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
          <div>
            <span className="pa-kicker">Model Context Protocol (MCP)</span>
            <h2 style={{ fontSize: 17, fontWeight: 500, marginTop: 4 }}>
              Read-Only Committee Query Client Configuration (Planned / Ready Schema)
            </h2>
          </div>
          <button
            type="button"
            className="pa-btn small"
            onClick={() => handleCopy("mcp", mcpSnippet)}
          >
            {copiedId === "mcp" ? <Check size={13} /> : <Copy size={13} />}
            {copiedId === "mcp" ? "Copied" : "Copy MCP JSON"}
          </button>
        </div>
        <pre
          style={{
            padding: 12,
            borderRadius: 4,
            background: "var(--pa-bg)",
            border: "1px solid var(--pa-line)",
            fontFamily: "var(--pa-mono)",
            fontSize: 11.5,
            overflowX: "auto",
          }}
        >
          {mcpSnippet}
        </pre>
      </div>
    </div>
  );
}
