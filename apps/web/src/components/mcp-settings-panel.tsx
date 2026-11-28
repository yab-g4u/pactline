"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Check, Copy, KeyRound, RefreshCw, ShieldAlert, Trash2 } from "lucide-react";
import { PACTLINE_REMOTE_MCP_TOOLS } from "@/lib/mcp/remote-tool-specs";

interface ApiKeyRow {
  id: string;
  userId: string;
  name: string;
  keyPrefix: string;
  createdAt: string;
  revokedAt: string | null;
  lastUsedAt: string | null;
  lastToolName: string | null;
}

interface McpCallEventRow {
  id: string;
  apiKeyPrefix: string;
  method: string;
  toolName: string | null;
  status: "ok" | "error";
  error: string | null;
  latencyMs: number;
  requestId: string | null;
  timestamp: string;
}

interface McpConnectionStatus {
  connected: boolean;
  totalCalls: number;
  lastConnectedAt: string | null;
  lastCallAt: string | null;
  lastToolName: string | null;
  lastStatus: "ok" | "error" | null;
  recentEvents: McpCallEventRow[];
}

interface McpStateResponse {
  keys: ApiKeyRow[];
  status: McpConnectionStatus;
  usageSummary: {
    totalRequests: number;
    completedRequests: number;
    failedRequests: number;
    totalTokens: number;
    totalCostUsd: number;
  };
}

type GuideTab = "inspector" | "json" | "curl" | "claude";

function formatUtc(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toISOString().replace("T", " ").slice(0, 19) + " UTC";
}

export function McpSettingsPanel({
  user,
}: {
  user: { id: string; name: string; email: string; role: string };
}) {
  const [origin, setOrigin] = useState("https://your-pactline-domain.com");
  const [keys, setKeys] = useState<ApiKeyRow[]>([]);
  const [status, setStatus] = useState<McpConnectionStatus>({
    connected: false,
    totalCalls: 0,
    lastConnectedAt: null,
    lastCallAt: null,
    lastToolName: null,
    lastStatus: null,
    recentEvents: [],
  });
  const [usageSummary, setUsageSummary] = useState<McpStateResponse["usageSummary"]>({
    totalRequests: 0,
    completedRequests: 0,
    failedRequests: 0,
    totalTokens: 0,
    totalCostUsd: 0,
  });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [keyName, setKeyName] = useState("Remote MCP Client");
  const [newPlaintextKey, setNewPlaintextKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [guideTab, setGuideTab] = useState<GuideTab>("inspector");

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
    }
  }, []);

  const mcpEndpointUrl = useMemo(() => `${origin}/api/mcp`, [origin]);

  const loadState = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/mcp/keys", {
        cache: "no-store",
        credentials: "same-origin",
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? "Failed to load MCP configuration");
      }
      const data = (await res.json()) as McpStateResponse;
      setKeys(data.keys ?? []);
      setStatus(data.status);
      setUsageSummary(data.usageSummary);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  async function copyText(id: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      setTimeout(() => {
        setCopiedId((cur) => (cur === id ? null : cur));
      }, 1800);
    } catch {
      setError("Clipboard permission denied. Select and copy the text manually.");
    }
  }

  async function handleCreateKey(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setNewPlaintextKey(null);
    try {
      const res = await fetch("/api/mcp/keys", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: keyName }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        keyRecord?: ApiKeyRow;
        plaintextKey?: string;
        error?: string;
      };
      if (!res.ok || !body.keyRecord || !body.plaintextKey) {
        throw new Error(body.error ?? "Could not create API key");
      }
      setNewPlaintextKey(body.plaintextKey);
      setKeys((prev) => [body.keyRecord!, ...prev]);
      setKeyName("Remote MCP Client");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  async function handleRevokeKey(keyId: string) {
    if (revokingId) return;
    setRevokingId(keyId);
    setError(null);
    try {
      const res = await fetch(`/api/mcp/keys/${encodeURIComponent(keyId)}`, {
        method: "DELETE",
        credentials: "same-origin",
      });
      const body = (await res.json().catch(() => ({}))) as {
        revoked?: ApiKeyRow;
        error?: string;
      };
      if (!res.ok || !body.revoked) {
        throw new Error(body.error ?? "Could not revoke API key");
      }
      setKeys((prev) =>
        prev.map((item) => (item.id === keyId ? body.revoked! : item)),
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setRevokingId(null);
    }
  }

  const displayToken = newPlaintextKey ?? "<YOUR_PACTLINE_API_KEY>";

  const inspectorSnippet = `# 1. Start the official MCP Inspector
npx @modelcontextprotocol/inspector

# 2. In MCP Inspector UI:
#    Transport Type: Streamable HTTP
#    URL: ${mcpEndpointUrl}
#    Header Name: Authorization
#    Header Value: Bearer ${displayToken}`;

  const jsonConfigSnippet = JSON.stringify(
    {
      mcpServers: {
        pactline: {
          type: "streamable-http",
          url: mcpEndpointUrl,
          headers: {
            Authorization: `Bearer ${displayToken}`,
          },
        },
      },
    },
    null,
    2,
  );

  const curlSnippet = `# Initialize session and discover tools over Streamable HTTP
curl -sS -X POST "${mcpEndpointUrl}" \\
  -H "Content-Type: application/json" \\
  -H "Accept: application/json, text/event-stream" \\
  -H "Authorization: Bearer ${displayToken}" \\
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'`;

  const claudeGuideSnippet = `Remote MCP Server URL:
${mcpEndpointUrl}

Custom Header (if supported by your Claude plan/modal):
Authorization: Bearer ${displayToken}`;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {/* Endpoint & Real Connection Status */}
      <div className="pa-grid-2">
        <section className="pa-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
            <span className="micro">Streamable HTTP Endpoint</span>
            <span className="tag measured">MCP SDK · /api/mcp</span>
          </div>
          <h2 style={{ fontSize: 18, fontWeight: 600 }}>Remote MCP Server URL</h2>
          <p style={{ fontSize: 13.5, color: "var(--muted)", lineHeight: 1.55 }}>
            Stateless Streamable HTTP endpoint authenticated with Pactline API keys. Exposes
            provider discovery, comparison, gateway inference, and user-isolated usage tools
            without exposing upstream provider credentials.
          </p>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
              padding: "10px 12px",
              borderRadius: 8,
              border: "1px solid var(--line)",
              background: "var(--paper)",
              overflowX: "auto",
            }}
          >
            <code className="mono small" style={{ wordBreak: "break-all" }}>
              {mcpEndpointUrl}
            </code>
            <button
              type="button"
              className="pa-btn"
              onClick={() => copyText("endpoint", mcpEndpointUrl)}
              style={{ flexShrink: 0 }}
            >
              {copiedId === "endpoint" ? <Check size={13} /> : <Copy size={13} />}
              {copiedId === "endpoint" ? "Copied" : "Copy"}
            </button>
          </div>

          <div className="data-list" style={{ marginTop: 4 }}>
            <div>
              <span>Transport</span>
              <span className="mono small">Streamable HTTP (POST / GET / DELETE)</span>
            </div>
            <div>
              <span>Authentication</span>
              <span className="mono small">Authorization: Bearer pk_pact_… or x-api-key</span>
            </div>
            <div>
              <span>User Scope</span>
              <span className="mono small">{user.email} ({user.id})</span>
            </div>
          </div>
        </section>

        <section className="pa-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
            <span className="micro">Measured Telemetry</span>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span className={`tag ${status.connected ? "ok" : "muted"}`}>
                {status.connected ? "Connected" : "Awaiting connection"}
              </span>
              <button
                type="button"
                className="pa-btn"
                onClick={() => void loadState()}
                disabled={loading}
                aria-label="Refresh MCP status"
              >
                <RefreshCw size={13} />
                Refresh
              </button>
            </div>
          </div>

          <h2 style={{ fontSize: 18, fontWeight: 600 }}>Connection & Last-Call Status</h2>
          <p style={{ fontSize: 13.5, color: "var(--muted)", lineHeight: 1.55 }}>
            Derived strictly from real authenticated requests received at <code className="mono">/api/mcp</code>.
          </p>

          <div className="data-list" style={{ marginTop: 4 }}>
            <div>
              <span>Last Connected</span>
              <span className="mono small">{formatUtc(status.lastConnectedAt)}</span>
            </div>
            <div>
              <span>Last Tool / Method</span>
              <span className="mono small">{status.lastToolName ?? "No calls recorded yet"}</span>
            </div>
            <div>
              <span>Last Call Timestamp</span>
              <span className="mono small">{formatUtc(status.lastCallAt)}</span>
            </div>
            <div>
              <span>Last Call Status</span>
              <span className="mono small">
                {status.lastStatus ? (
                  <span className={`tag ${status.lastStatus === "ok" ? "ok" : "bad"}`}>
                    {status.lastStatus}
                  </span>
                ) : (
                  "—"
                )}
              </span>
            </div>
            <div>
              <span>Total MCP Calls</span>
              <span className="mono small">{status.totalCalls}</span>
            </div>
            <div>
              <span>User Usage Ledger</span>
              <span className="mono small">
                {usageSummary.totalRequests} req · {usageSummary.totalTokens} tok · $
                {usageSummary.totalCostUsd.toFixed(6)}
              </span>
            </div>
          </div>
        </section>
      </div>

      {error ? (
        <div className="error-box" role="alert" style={{ marginTop: 0 }}>
          {error}
        </div>
      ) : null}

      {/* API Keys Management */}
      <section className="pa-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
          <div>
            <span className="micro">Developer Credentials</span>
            <h2 style={{ fontSize: 18, fontWeight: 600, marginTop: 4 }}>Pactline MCP API Keys</h2>
            <p style={{ fontSize: 13.5, color: "var(--muted)", marginTop: 4 }}>
              Create scoped API keys for external MCP clients. Keys are SHA-256 hashed at rest and
              isolate <code className="mono">get_usage</code> and <code className="mono">run_inference</code>{" "}
              records to your developer account.
            </p>
          </div>
        </div>

        <form
          onSubmit={handleCreateKey}
          style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}
        >
          <input
            type="text"
            className="auth-input"
            style={{ maxWidth: 300, height: 38 }}
            placeholder="Key label (e.g. MCP Inspector)"
            value={keyName}
            onChange={(e) => setKeyName(e.target.value)}
            maxLength={64}
            required
          />
          <button type="submit" className="pa-btn primary" disabled={busy}>
            <KeyRound size={14} />
            {busy ? "Generating…" : "Create API Key"}
          </button>
        </form>

        {newPlaintextKey ? (
          <div
            style={{
              padding: "12px 14px",
              borderRadius: 8,
              border: "1px solid var(--accent)",
              background: "rgba(31, 92, 69, 0.08)",
              display: "flex",
              flexDirection: "column",
              gap: 8,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <strong style={{ fontSize: 13.5 }}>
                Copy your new API key now — it will not be shown again:
              </strong>
              <button
                type="button"
                className="pa-btn accent"
                onClick={() => copyText("new-key", newPlaintextKey)}
              >
                {copiedId === "new-key" ? <Check size={13} /> : <Copy size={13} />}
                {copiedId === "new-key" ? "Copied Key" : "Copy API Key"}
              </button>
            </div>
            <code className="mono small" style={{ wordBreak: "break-all" }}>
              {newPlaintextKey}
            </code>
          </div>
        ) : null}

        {keys.length === 0 ? (
          <div className="pa-empty-state" style={{ padding: 20 }}>
            <p style={{ fontSize: 13.5, color: "var(--muted)" }}>
              No MCP API keys created yet. Generate a key above to authenticate external MCP
              clients against <code className="mono">/api/mcp</code>.
            </p>
          </div>
        ) : (
          <div className="table-wrap" style={{ marginTop: 4 }}>
            <table className="market-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Prefix</th>
                  <th>Created</th>
                  <th>Last Used</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {keys.map((key) => {
                  const isRevoked = Boolean(key.revokedAt);
                  return (
                    <tr key={key.id} style={{ cursor: "default" }}>
                      <td style={{ fontWeight: 500 }}>{key.name}</td>
                      <td className="mono small">{key.keyPrefix}…</td>
                      <td className="mono small">{formatUtc(key.createdAt)}</td>
                      <td className="mono small">
                        {key.lastUsedAt
                          ? `${formatUtc(key.lastUsedAt)}${key.lastToolName ? ` (${key.lastToolName})` : ""}`
                          : "Never"}
                      </td>
                      <td>
                        <span className={`tag ${isRevoked ? "bad" : "ok"}`}>
                          {isRevoked ? "Revoked" : "Active"}
                        </span>
                      </td>
                      <td>
                        {isRevoked ? (
                          <span className="mono small" style={{ color: "var(--muted)" }}>
                            Revoked
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="pa-btn"
                            onClick={() => void handleRevokeKey(key.id)}
                            disabled={revokingId === key.id}
                          >
                            <Trash2 size={13} />
                            {revokingId === key.id ? "Revoking…" : "Revoke"}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Copyable Connection Instructions & Claude Web Compatibility */}
      <section className="pa-card">
        <span className="micro">Client Connection Guide</span>
        <h2 style={{ fontSize: 18, fontWeight: 600 }}>Connect an MCP Client</h2>

        <div
          style={{
            padding: "12px 14px",
            borderRadius: 8,
            border: "1px solid var(--line-strong)",
            background: "var(--paper)",
            display: "flex",
            gap: 10,
            alignItems: "flex-start",
          }}
        >
          <ShieldAlert size={16} style={{ flexShrink: 0, marginTop: 2, color: "var(--accent)" }} />
          <div style={{ fontSize: 13, lineHeight: 1.55, color: "var(--muted)" }}>
            <strong style={{ color: "var(--ink)" }}>Claude Web Free Plan Compatibility:</strong>{" "}
            Claude Web Free allows 1 custom remote connector under{" "}
            <strong>Customize → Connectors → + → Add custom connector</strong>, but direct
            connection from Claude Web fails unless: (1) this Pactline server is deployed at a
            publicly reachable HTTPS domain (Anthropic&apos;s cloud cannot reach{" "}
            <code className="mono">localhost</code> or auth-gated preview proxies), and (2) your
            Claude account exposes static <code className="mono">Request headers</code> for{" "}
            <code className="mono">Authorization: Bearer</code> (OAuth/no-auth-only modals cannot
            pass Pactline API keys). Test immediately with <strong>MCP Inspector</strong> or any
            Streamable HTTP client below.
          </div>
        </div>

        <div className="pa-subnav" style={{ marginBottom: 4 }}>
          {(
            [
              { id: "inspector", label: "MCP Inspector" },
              { id: "json", label: "Streamable HTTP JSON" },
              { id: "curl", label: "cURL Test" },
              { id: "claude", label: "Claude Web Guide" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`pa-subnav-link ${guideTab === tab.id ? "active" : ""}`}
              onClick={() => setGuideTab(tab.id)}
              style={{ border: "none", cursor: "pointer" }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {guideTab === "inspector" ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span className="mono small" style={{ color: "var(--muted)" }}>
                Official MCP Inspector (recommended for testing all 4 tools)
              </span>
              <button
                type="button"
                className="pa-btn"
                onClick={() => copyText("inspector", inspectorSnippet)}
              >
                {copiedId === "inspector" ? <Check size={13} /> : <Copy size={13} />}
                {copiedId === "inspector" ? "Copied" : "Copy Instructions"}
              </button>
            </div>
            <pre
              className="mono small"
              style={{
                padding: 12,
                borderRadius: 8,
                border: "1px solid var(--line)",
                background: "var(--paper)",
                overflowX: "auto",
                margin: 0,
              }}
            >
              {inspectorSnippet}
            </pre>
          </div>
        ) : null}

        {guideTab === "json" ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span className="mono small" style={{ color: "var(--muted)" }}>
                Generic remote Streamable HTTP MCP client config
              </span>
              <button
                type="button"
                className="pa-btn"
                onClick={() => copyText("json", jsonConfigSnippet)}
              >
                {copiedId === "json" ? <Check size={13} /> : <Copy size={13} />}
                {copiedId === "json" ? "Copied" : "Copy JSON"}
              </button>
            </div>
            <pre
              className="mono small"
              style={{
                padding: 12,
                borderRadius: 8,
                border: "1px solid var(--line)",
                background: "var(--paper)",
                overflowX: "auto",
                margin: 0,
              }}
            >
              {jsonConfigSnippet}
            </pre>
          </div>
        ) : null}

        {guideTab === "curl" ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span className="mono small" style={{ color: "var(--muted)" }}>
                Verify Streamable HTTP endpoint directly
              </span>
              <button
                type="button"
                className="pa-btn"
                onClick={() => copyText("curl", curlSnippet)}
              >
                {copiedId === "curl" ? <Check size={13} /> : <Copy size={13} />}
                {copiedId === "curl" ? "Copied" : "Copy Command"}
              </button>
            </div>
            <pre
              className="mono small"
              style={{
                padding: 12,
                borderRadius: 8,
                border: "1px solid var(--line)",
                background: "var(--paper)",
                overflowX: "auto",
                margin: 0,
              }}
            >
              {curlSnippet}
            </pre>
          </div>
        ) : null}

        {guideTab === "claude" ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <ol style={{ margin: 0, paddingLeft: 18, fontSize: 13.5, lineHeight: 1.65, color: "var(--muted)" }}>
              <li>Deploy Pactline to a publicly accessible HTTPS URL (not localhost or private preview).</li>
              <li>In Claude Web, open <strong>Customize → Connectors → + → Add custom connector</strong>.</li>
              <li>Paste your public <code className="mono">/api/mcp</code> HTTPS URL and add the Bearer API key under <strong>Request headers</strong> (if enabled on your Claude tier).</li>
              <li>Inside a chat, click <strong>+ → Connectors</strong> and toggle Pactline on.</li>
            </ol>
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button
                type="button"
                className="pa-btn"
                onClick={() => copyText("claude", claudeGuideSnippet)}
              >
                {copiedId === "claude" ? <Check size={13} /> : <Copy size={13} />}
                {copiedId === "claude" ? "Copied" : "Copy URL & Header"}
              </button>
            </div>
            <pre
              className="mono small"
              style={{
                padding: 12,
                borderRadius: 8,
                border: "1px solid var(--line)",
                background: "var(--paper)",
                overflowX: "auto",
                margin: 0,
              }}
            >
              {claudeGuideSnippet}
            </pre>
          </div>
        ) : null}
      </section>

      {/* Four MCP Tools Catalog */}
      <section className="pa-card">
        <span className="micro">Registered MCP Tools ({PACTLINE_REMOTE_MCP_TOOLS.length})</span>
        <h2 style={{ fontSize: 18, fontWeight: 600 }}>Available Remote Tools</h2>
        <div className="table-wrap" style={{ marginTop: 4 }}>
          <table className="market-table">
            <thead>
              <tr>
                <th>Tool Name</th>
                <th>Description</th>
                <th>Inputs</th>
              </tr>
            </thead>
            <tbody>
              {PACTLINE_REMOTE_MCP_TOOLS.map((tool) => (
                <tr key={tool.name} style={{ cursor: "default" }}>
                  <td className="mono" style={{ fontWeight: 600 }}>{tool.name}</td>
                  <td>{tool.summary}</td>
                  <td className="mono small" style={{ color: "var(--muted)" }}>{tool.parameters}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Recent Real MCP Call Events */}
      {status.recentEvents.length > 0 ? (
        <section className="pa-card">
          <span className="micro">Real Audit Log</span>
          <h2 style={{ fontSize: 18, fontWeight: 600 }}>Recent MCP Requests</h2>
          <div className="table-wrap" style={{ marginTop: 4 }}>
            <table className="market-table">
              <thead>
                <tr>
                  <th>Time (UTC)</th>
                  <th>Method / Tool</th>
                  <th>Key</th>
                  <th>Status</th>
                  <th>Latency</th>
                  <th>Request ID</th>
                </tr>
              </thead>
              <tbody>
                {status.recentEvents.map((evt) => (
                  <tr key={evt.id} style={{ cursor: "default" }}>
                    <td className="mono small">{formatUtc(evt.timestamp)}</td>
                    <td className="mono small">
                      {evt.toolName ? `${evt.method} · ${evt.toolName}` : evt.method}
                    </td>
                    <td className="mono small">{evt.apiKeyPrefix}…</td>
                    <td>
                      <span className={`tag ${evt.status === "ok" ? "ok" : "bad"}`}>
                        {evt.status}
                      </span>
                    </td>
                    <td className="mono small">{evt.latencyMs} ms</td>
                    <td className="mono small">{evt.requestId ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
