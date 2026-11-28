"use client";

import "./mcp-console.css";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Check,
  Copy,
  KeyRound,
  Play,
  RefreshCw,
  Terminal,
  Trash2,
} from "lucide-react";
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

type ClientId =
  | "claude"
  | "chatgpt"
  | "claude-code"
  | "inspector"
  | "cursor"
  | "windsurf"
  | "json"
  | "cli";

type ToolSampleName =
  | "tools/list"
  | "search_providers"
  | "compare_models"
  | "get_usage"
  | "run_inference";

const DEFAULT_TOOL_PARAMS: Record<ToolSampleName, string> = {
  "tools/list": "{}",
  search_providers: JSON.stringify({ onlyAvailable: false }, null, 2),
  compare_models: JSON.stringify(
    { modelIds: ["openai-fast", "llama-3.3-70b-versatile"] },
    null,
    2,
  ),
  get_usage: JSON.stringify({ limit: 10 }, null, 2),
  run_inference: JSON.stringify(
    {
      providerId: "pollinations",
      modelId: "openai-fast",
      prompt: "Summarize Pactline settlement guarantees in one sentence.",
    },
    null,
    2,
  ),
};

function formatUtc(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toISOString().replace("T", " ").slice(0, 19) + " UTC";
}

function ClientIcon({ id }: { id: ClientId }) {
  switch (id) {
    case "claude":
    case "claude-code":
      return (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
          <path d="M12 2v20M4.93 4.93l14.14 14.14M2 12h20M4.93 19.07L19.07 4.93" />
        </svg>
      );
    case "chatgpt":
      return (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round">
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 3.5v17M4.6 7.8l14.8 8.4M19.4 7.8L4.6 16.2" opacity=".7" />
        </svg>
      );
    case "inspector":
      return (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <circle cx="11" cy="11" r="6.5" />
          <path d="M16 16l4.5 4.5" />
        </svg>
      );
    case "cursor":
      return (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
          <path d="M12 2.5l8.5 4.9v9.2L12 21.5l-8.5-4.9V7.4z" />
          <path d="M12 12l8.5-4.6M12 12v9.5M12 12L3.5 7.4" />
        </svg>
      );
    case "windsurf":
      return (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 17c4-6 8-6 12 0M6 11c3.5-5 7.5-5 11 0M8 6c2.5-3.5 5.5-3.5 8 0" />
        </svg>
      );
    case "json":
      return (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <path d="M8 4c-2 0-3 1-3 3v3c0 1.2-.8 2-2 2 1.2 0 2 .8 2 2v3c0 2 1 3 3 3M16 4c2 0 3 1 3 3v3c0 1.2.8 2 2 2-1.2 0-2 .8-2 2v3c0 2-1 3-3 3" />
        </svg>
      );
    case "cli":
      return <Terminal size={14} />;
  }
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
  const [keyName, setKeyName] = useState("Cursor MCP");
  const [newPlaintextKey, setNewPlaintextKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [activeClient, setActiveClient] = useState<ClientId>("cursor");

  // Live MCP Tester state
  const [testApiKey, setTestApiKey] = useState("");
  const [selectedTool, setSelectedTool] = useState<ToolSampleName>("search_providers");
  const [testParams, setTestParams] = useState(DEFAULT_TOOL_PARAMS.search_providers);
  const [testRunning, setTestRunning] = useState(false);
  const [testResult, setTestResult] = useState<{
    status: number;
    latencyMs: number;
    body: string;
  } | null>(null);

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
      setTestApiKey(body.plaintextKey);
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

  async function handleRunLiveMcpTest() {
    if (testRunning) return;
    const token = testApiKey.trim();
    if (!token) {
      setError("Generate or paste an active Pactline API key first to test /api/mcp.");
      return;
    }

    let parsedArgs: unknown = {};
    try {
      parsedArgs = testParams.trim() ? JSON.parse(testParams) : {};
    } catch {
      setError("Tool arguments must be valid JSON.");
      return;
    }

    setTestRunning(true);
    setError(null);
    const started = performance.now();
    try {
      const payload =
        selectedTool === "tools/list"
          ? { jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }
          : {
              jsonrpc: "2.0",
              id: 1,
              method: "tools/call",
              params: {
                name: selectedTool,
                arguments: parsedArgs,
              },
            };

      const res = await fetch("/api/mcp", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
          authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const text = await res.text();
      let formatted = text;
      try {
        formatted = JSON.stringify(JSON.parse(text), null, 2);
      } catch {
        // leave plain/SSE response as-is
      }
      setTestResult({
        status: res.status,
        latencyMs: Math.round(performance.now() - started),
        body: formatted,
      });
      await loadState();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setTestRunning(false);
    }
  }

  const displayToken = newPlaintextKey ?? "<YOUR_PACTLINE_API_KEY>";

  const clientGuides: Record<
    ClientId,
    {
      label: string;
      step1Title: string;
      step1Desc: string;
      code: string;
      step2Title: string;
      step2Desc: React.ReactNode;
      step3Title: string;
      step3Desc: string;
    }
  > = {
    claude: {
      label: "Claude",
      step1Title: "Copy the connector details",
      step1Desc: "Grab the remote Streamable HTTP URL and Bearer header for Claude.",
      code: `URL: ${mcpEndpointUrl}

Header:
Authorization: Bearer ${displayToken}`,
      step2Title: "Add custom connector",
      step2Desc: (
        <>
          Open <code>Customize → Connectors → + → Add custom connector</code> in Claude Web (or{" "}
          <code>claude_desktop_config.json</code>), paste the public HTTPS URL and Bearer header.
          Requires a publicly reachable HTTPS domain.
        </>
      ),
      step3Title: "Enable inside chat",
      step3Desc:
        "Toggle Pactline on under chat connectors, then ask Claude to list providers, compare models, or run inference.",
    },
    chatgpt: {
      label: "ChatGPT",
      step1Title: "Copy the server config",
      step1Desc: "Use Pactline's Streamable HTTP MCP endpoint and your developer token.",
      code: `{
  "name": "pactline",
  "transport": "streamable-http",
  "url": "${mcpEndpointUrl}",
  "headers": {
    "Authorization": "Bearer ${displayToken}"
  }
}`,
      step2Title: "Register MCP connector",
      step2Desc: (
        <>
          In ChatGPT Developer Mode / Connectors, add a new MCP server with{" "}
          <code>Streamable HTTP</code> transport and your public Pactline URL.
        </>
      ),
      step3Title: "Verify tool discovery",
      step3Desc:
        "Confirm search_providers, compare_models, run_inference, and get_usage appear in your active connector tools.",
    },
    "claude-code": {
      label: "Claude Code",
      step1Title: "Copy the CLI command",
      step1Desc: "Register Pactline directly from your terminal using Claude Code.",
      code: `claude mcp add --transport http pactline \\
  ${mcpEndpointUrl} \\
  --header "Authorization: Bearer ${displayToken}"`,
      step2Title: "Run in your project",
      step2Desc: (
        <>
          Execute the command in your workspace shell. Claude Code saves the server entry into your{" "}
          <code>.mcp.json</code> or user config automatically.
        </>
      ),
      step3Title: "Call Pactline tools",
      step3Desc:
        "Start a Claude Code session and inspect /mcp to verify the connection and start routing inference.",
    },
    inspector: {
      label: "MCP Inspector",
      step1Title: "Launch MCP Inspector",
      step1Desc: "Start the official Model Context Protocol Inspector locally.",
      code: `npx @modelcontextprotocol/inspector

# Transport: Streamable HTTP
# URL: ${mcpEndpointUrl}
# Header: Authorization: Bearer ${displayToken}`,
      step2Title: "Enter endpoint & header",
      step2Desc: (
        <>
          Choose <code>Streamable HTTP</code> in the Inspector sidebar, paste the endpoint URL, and
          add your <code>Authorization</code> Bearer header.
        </>
      ),
      step3Title: "Invoke all 4 tools",
      step3Desc:
        "Click Connect, run tools/list, and test search_providers or run_inference while watching live telemetry below.",
    },
    cursor: {
      label: "Cursor",
      step1Title: "Copy the config",
      step1Desc: "Grab the server entry for your Cursor MCP config.",
      code: `{
  "mcpServers": {
    "pactline": {
      "url": "${mcpEndpointUrl}",
      "headers": {
        "Authorization": "Bearer ${displayToken}"
      }
    }
  }
}`,
      step2Title: "Add it to your config",
      step2Desc: (
        <>
          Paste it into <code>~/.cursor/mcp.json</code> or your project&apos;s{" "}
          <code>.cursor/mcp.json</code> file.
        </>
      ),
      step3Title: "Authenticate & reload",
      step3Desc:
        "Enable Pactline under Cursor Settings → MCP. All four inference and marketplace tools become available in Agent mode.",
    },
    windsurf: {
      label: "Windsurf",
      step1Title: "Copy the config",
      step1Desc: "Grab the remote MCP block for Windsurf Cascade.",
      code: `{
  "mcpServers": {
    "pactline": {
      "serverUrl": "${mcpEndpointUrl}",
      "headers": {
        "Authorization": "Bearer ${displayToken}"
      }
    }
  }
}`,
      step2Title: "Add it to mcp_config.json",
      step2Desc: (
        <>
          Paste into <code>~/.codeium/windsurf/mcp_config.json</code> and refresh MCP servers inside
          Cascade.
        </>
      ),
      step3Title: "Confirm connection",
      step3Desc:
        "Verify the 4 Pactline tools appear in Windsurf's tool drawer and check the audit trail below.",
    },
    json: {
      label: "Streamable JSON",
      step1Title: "Copy the JSON spec",
      step1Desc: "Standard Streamable HTTP configuration for any compatible agent runtime.",
      code: JSON.stringify(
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
      ),
      step2Title: "Save to client manifest",
      step2Desc: (
        <>
          Merge the <code>pactline</code> entry into your client&apos;s <code>mcpServers</code>{" "}
          configuration file.
        </>
      ),
      step3Title: "Send Bearer header",
      step3Desc:
        "Every request isolates usage and execution records strictly to your Pactline developer account.",
    },
    cli: {
      label: ">_ CLI",
      step1Title: "Copy the cURL request",
      step1Desc: "Verify the JSON-RPC Streamable HTTP endpoint directly from your shell.",
      code: `curl -sS -X POST "${mcpEndpointUrl}" \\
  -H "Content-Type: application/json" \\
  -H "Accept: application/json, text/event-stream" \\
  -H "Authorization: Bearer ${displayToken}" \\
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'`,
      step2Title: "Run in your terminal",
      step2Desc: (
        <>
          Replace <code>&lt;YOUR_PACTLINE_API_KEY&gt;</code> with a generated key below and execute
          the request in bash or zsh.
        </>
      ),
      step3Title: "Inspect live audit",
      step3Desc:
        "Successful calls immediately increment Total MCP Calls and appear in the real audit log below.",
    },
  };

  const currentGuide = clientGuides[activeClient];

  const clientTabs: Array<{ id: ClientId; label: string }> = [
    { id: "claude", label: "Claude" },
    { id: "chatgpt", label: "ChatGPT" },
    { id: "claude-code", label: "Claude Code" },
    { id: "inspector", label: "MCP Inspector" },
    { id: "cursor", label: "Cursor" },
    { id: "windsurf", label: "Windsurf" },
    { id: "json", label: "Streamable JSON" },
    { id: "cli", label: "CLI" },
  ];

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="mcp-page">
      <div className="mcp-grid-bg" aria-hidden="true" />

      <div className="mcp-container">
        {/* Hero cloned from reference UI */}
        <section className="mcp-hero">
          <div className="mcp-dock" aria-label="Supported MCP clients">
            <button
              type="button"
              className="mcp-dock-tile edge"
              onClick={() => setActiveClient("windsurf")}
              title="Windsurf"
            >
              <ClientIcon id="windsurf" />
            </button>
            <button
              type="button"
              className="mcp-dock-tile mid"
              onClick={() => setActiveClient("chatgpt")}
              title="ChatGPT"
            >
              <ClientIcon id="chatgpt" />
            </button>
            <button
              type="button"
              className="mcp-dock-tile near"
              onClick={() => setActiveClient("claude")}
              title="Claude"
            >
              <ClientIcon id="claude" />
            </button>

            <div className="mcp-dock-tile center" aria-label="Pactline MCP">
              <svg width="28" height="28" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                <rect x="1" y="2" width="18" height="3.4" rx=".6" />
                <rect x="1" y="8.3" width="11" height="3.4" rx=".6" />
                <rect x="14" y="8.3" width="5" height="3.4" rx=".6" />
                <rect x="1" y="14.6" width="18" height="3.4" rx=".6" opacity=".55" />
              </svg>
            </div>

            <button
              type="button"
              className="mcp-dock-tile near"
              onClick={() => setActiveClient("cursor")}
              title="Cursor"
            >
              <ClientIcon id="cursor" />
            </button>
            <button
              type="button"
              className="mcp-dock-tile mid"
              onClick={() => setActiveClient("inspector")}
              title="MCP Inspector"
            >
              <ClientIcon id="inspector" />
            </button>
            <button
              type="button"
              className="mcp-dock-tile edge"
              onClick={() => setActiveClient("cli")}
              title="Pactline CLI"
            >
              <ClientIcon id="cli" />
            </button>
          </div>

          <h1 className="mcp-hero-title">
            Pactline MCP. <span>All of Pactline, inside your agent.</span>
          </h1>
          <p className="mcp-hero-sub">
            Connect any AI agent to Pactline in under a minute and discover providers, compare
            models, and run inference right where you already work. Prefer the terminal?{" "}
            <button
              type="button"
              className="mcp-inline-link"
              onClick={() => setActiveClient("cli")}
            >
              Use the CLI
            </button>
            .
          </p>
          <div className="mcp-hero-secondary">
            <span>Ready to authenticate?</span>
            <button
              type="button"
              className="mcp-inline-link"
              onClick={() => scrollToSection("mcp-keys-console")}
            >
              Generate an API key below
            </button>
            <span aria-hidden="true">·</span>
            <Link href="/docs/agent-integration/mcp-overview" className="mcp-inline-link">
              Read MCP docs
            </Link>
          </div>
        </section>

        {/* Main 3-step Setup Card cloned from reference UI */}
        <section className="mcp-setup-card" aria-label="MCP client setup">
          <div className="mcp-client-bar" role="tablist" aria-label="MCP client selector">
            {clientTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeClient === tab.id}
                className={`mcp-client-tab${activeClient === tab.id ? " active" : ""}`}
                onClick={() => setActiveClient(tab.id)}
              >
                <ClientIcon id={tab.id} />
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          <div className="mcp-steps-grid">
            <div className="mcp-step-col">
              <div className="mcp-step-head">
                <span className="mcp-step-num">1</span>
                <h2 className="mcp-step-title">{currentGuide.step1Title}</h2>
              </div>
              <p className="mcp-step-desc">{currentGuide.step1Desc}</p>
              <div className="mcp-code-box">
                <button
                  type="button"
                  className="mcp-code-copy"
                  onClick={() => void copyText(`setup-${activeClient}`, currentGuide.code)}
                  aria-label="Copy configuration snippet"
                  title="Copy configuration snippet"
                >
                  {copiedId === `setup-${activeClient}` ? (
                    <Check size={13} />
                  ) : (
                    <Copy size={13} />
                  )}
                </button>
                <pre>{currentGuide.code}</pre>
              </div>
            </div>

            <div className="mcp-step-col">
              <div className="mcp-step-head">
                <span className="mcp-step-num">2</span>
                <h2 className="mcp-step-title">{currentGuide.step2Title}</h2>
              </div>
              <p className="mcp-step-desc">{currentGuide.step2Desc}</p>
              <div className="mcp-meta-line" style={{ marginTop: "auto" }}>
                Endpoint · {mcpEndpointUrl}
              </div>
            </div>

            <div className="mcp-step-col">
              <div className="mcp-step-head">
                <span className="mcp-step-num">3</span>
                <h2 className="mcp-step-title">{currentGuide.step3Title}</h2>
              </div>
              <p className="mcp-step-desc">{currentGuide.step3Desc}</p>
              <div className="mcp-step-actions">
                <button
                  type="button"
                  className="mcp-btn primary sm"
                  onClick={() => scrollToSection("mcp-keys-console")}
                >
                  <KeyRound size={12} />
                  {newPlaintextKey ? "Key Ready in Snippet" : "Create API Key"}
                </button>
                <button
                  type="button"
                  className="mcp-btn sm"
                  onClick={() => scrollToSection("mcp-live-tester")}
                >
                  <Play size={12} />
                  Test Live Endpoint
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Developer Integration & Connection Console Continuation */}
        <div className="mcp-console-section">
          <div className="mcp-console-header">
            <div>
              <div className="mcp-eyebrow">Developer Integration &amp; Connection Console</div>
              <h2>Credentials, Live Telemetry &amp; Tool Runner</h2>
            </div>
            <nav className="mcp-console-nav" aria-label="Console sections">
              <a href="#mcp-telemetry">Endpoint &amp; Telemetry</a>
              <a href="#mcp-keys-console">API Keys</a>
              <a href="#mcp-live-tester">Tool Runner</a>
              <a href="#mcp-audit-log">Audit Log</a>
              <a href="#mcp-troubleshooting">Troubleshooting</a>
            </nav>
          </div>

          {error ? (
            <div className="mcp-error" role="alert">
              {error}
            </div>
          ) : null}

          {/* Row 1: Endpoint + Telemetry */}
          <div id="mcp-telemetry" className="mcp-bento-2">
            <section className="mcp-panel">
              <div className="mcp-panel-head">
                <div>
                  <span className="mcp-meta-line">Streamable HTTP Endpoint</span>
                  <h3 className="mcp-panel-title" style={{ marginTop: 4 }}>
                    Remote MCP Server
                  </h3>
                </div>
                <span className="mcp-meta-line">MCP SDK · /api/mcp</span>
              </div>

              <p className="mcp-panel-sub">
                Stateless Streamable HTTP endpoint authenticated via Pactline API keys. Upstream
                provider keys remain strictly server-side.
              </p>

              <div className="mcp-endpoint-bar">
                <code>{mcpEndpointUrl}</code>
                <button
                  type="button"
                  className="mcp-btn sm"
                  onClick={() => void copyText("endpoint", mcpEndpointUrl)}
                >
                  {copiedId === "endpoint" ? <Check size={12} /> : <Copy size={12} />}
                  {copiedId === "endpoint" ? "Copied" : "Copy"}
                </button>
              </div>

              <div className="mcp-kv-list">
                <div className="mcp-kv-row">
                  <span className="mcp-kv-label">Transport</span>
                  <span className="mcp-kv-val">Streamable HTTP (POST / GET / DELETE)</span>
                </div>
                <div className="mcp-kv-row">
                  <span className="mcp-kv-label">Authentication</span>
                  <span className="mcp-kv-val">Authorization: Bearer pk_pact_…</span>
                </div>
                <div className="mcp-kv-row">
                  <span className="mcp-kv-label">Developer Scope</span>
                  <span className="mcp-kv-val">
                    {user.email} · {user.id}
                  </span>
                </div>
              </div>
            </section>

            <section className="mcp-panel">
              <div className="mcp-panel-head">
                <div>
                  <span className="mcp-meta-line">Measured Connection Telemetry</span>
                  <h3 className="mcp-panel-title" style={{ marginTop: 4 }}>
                    Live Status &amp; Usage Ledger
                  </h3>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span className={`mcp-status-text ${status.connected ? "ok" : "idle"}`}>
                    {status.connected ? "Connected" : "Awaiting connection"}
                  </span>
                  <button
                    type="button"
                    className="mcp-btn sm"
                    onClick={() => void loadState()}
                    disabled={loading}
                  >
                    <RefreshCw size={12} />
                    Refresh
                  </button>
                </div>
              </div>

              <div className="mcp-metrics-grid">
                <div className="mcp-metric-cell">
                  <span className="mcp-metric-label">Total MCP Calls</span>
                  <span className="mcp-metric-val">{status.totalCalls}</span>
                </div>
                <div className="mcp-metric-cell">
                  <span className="mcp-metric-label">Tokens Metered</span>
                  <span className="mcp-metric-val">{usageSummary.totalTokens}</span>
                </div>
                <div className="mcp-metric-cell">
                  <span className="mcp-metric-label">Catalog Spend</span>
                  <span className="mcp-metric-val">
                    ${usageSummary.totalCostUsd.toFixed(6)}
                  </span>
                </div>
              </div>

              <div className="mcp-kv-list">
                <div className="mcp-kv-row">
                  <span className="mcp-kv-label">Last Connected</span>
                  <span className="mcp-kv-val">{formatUtc(status.lastConnectedAt)}</span>
                </div>
                <div className="mcp-kv-row">
                  <span className="mcp-kv-label">Last Tool / Method</span>
                  <span className="mcp-kv-val">
                    {status.lastToolName ?? "No calls recorded yet"}
                  </span>
                </div>
                <div className="mcp-kv-row">
                  <span className="mcp-kv-label">Last Call Status</span>
                  <span
                    className={`mcp-kv-val ${
                      status.lastStatus === "ok"
                        ? "mcp-status-text ok"
                        : status.lastStatus === "error"
                          ? "mcp-status-text bad"
                          : ""
                    }`}
                  >
                    {status.lastStatus ?? "—"}
                  </span>
                </div>
              </div>
            </section>
          </div>

          {/* Row 2: API Keys Management */}
          <section id="mcp-keys-console" className="mcp-panel">
            <div className="mcp-panel-head">
              <div>
                <span className="mcp-meta-line">Developer Credentials</span>
                <h3 className="mcp-panel-title" style={{ marginTop: 4 }}>
                  Pactline MCP API Keys
                </h3>
                <p className="mcp-panel-sub" style={{ marginTop: 4 }}>
                  Keys are SHA-256 hashed at rest and scope <code>run_inference</code> and{" "}
                  <code>get_usage</code> records to your developer account.
                </p>
              </div>
            </div>

            <form
              onSubmit={handleCreateKey}
              style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}
            >
              <input
                type="text"
                className="mcp-input"
                style={{ width: 280, maxWidth: "100%" }}
                placeholder="Key label (e.g. Cursor Local)"
                value={keyName}
                onChange={(e) => setKeyName(e.target.value)}
                maxLength={64}
                required
              />
              <button type="submit" className="mcp-btn primary" disabled={busy}>
                <KeyRound size={14} />
                {busy ? "Generating…" : "Create API Key"}
              </button>
            </form>

            {newPlaintextKey ? (
              <div className="mcp-key-reveal">
                <div className="mcp-panel-head">
                  <strong style={{ fontSize: 13, color: "var(--mcp-fg)" }}>
                    Copy your new API key now — it is shown once and pre-filled in your setup
                    snippets above:
                  </strong>
                  <button
                    type="button"
                    className="mcp-btn primary sm"
                    onClick={() => void copyText("new-key", newPlaintextKey)}
                  >
                    {copiedId === "new-key" ? <Check size={12} /> : <Copy size={12} />}
                    {copiedId === "new-key" ? "Copied Key" : "Copy API Key"}
                  </button>
                </div>
                <code
                  style={{
                    fontFamily: "var(--mcp-mono)",
                    fontSize: 12,
                    color: "var(--mcp-ok)",
                    wordBreak: "break-all",
                  }}
                >
                  {newPlaintextKey}
                </code>
              </div>
            ) : null}

            {keys.length === 0 ? (
              <div className="mcp-empty">
                No MCP API keys created yet. Generate your first key above to connect Claude,
                Cursor, or the live tool runner below.
              </div>
            ) : (
              <div className="mcp-table-wrap">
                <table className="mcp-table">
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
                        <tr key={key.id}>
                          <td style={{ color: "var(--mcp-fg)", fontWeight: 500 }}>{key.name}</td>
                          <td style={{ fontFamily: "var(--mcp-mono)" }}>{key.keyPrefix}…</td>
                          <td style={{ fontFamily: "var(--mcp-mono)" }}>
                            {formatUtc(key.createdAt)}
                          </td>
                          <td style={{ fontFamily: "var(--mcp-mono)" }}>
                            {key.lastUsedAt
                              ? `${formatUtc(key.lastUsedAt)}${key.lastToolName ? ` (${key.lastToolName})` : ""}`
                              : "Never"}
                          </td>
                          <td>
                            <span className={`mcp-status-text ${isRevoked ? "bad" : "ok"}`}>
                              {isRevoked ? "Revoked" : "Active"}
                            </span>
                          </td>
                          <td>
                            {isRevoked ? (
                              <span style={{ color: "var(--mcp-mute)", fontFamily: "var(--mcp-mono)" }}>
                                Revoked
                              </span>
                            ) : (
                              <button
                                type="button"
                                className="mcp-btn sm"
                                onClick={() => void handleRevokeKey(key.id)}
                                disabled={revokingId === key.id}
                              >
                                <Trash2 size={12} />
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

          {/* Row 3: Interactive Tool Catalog & Live Endpoint Runner */}
          <div id="mcp-live-tester" className="mcp-bento-2">
            <section className="mcp-panel">
              <div>
                <span className="mcp-meta-line">
                  Registered MCP Tools ({PACTLINE_REMOTE_MCP_TOOLS.length})
                </span>
                <h3 className="mcp-panel-title" style={{ marginTop: 4 }}>
                  Tool Contract Reference
                </h3>
                <p className="mcp-panel-sub" style={{ marginTop: 4 }}>
                  Click any tool to load its schema and arguments into the live JSON-RPC tester.
                </p>
              </div>

              <div className="mcp-tool-list">
                <button
                  type="button"
                  className={`mcp-tool-btn${selectedTool === "tools/list" ? " active" : ""}`}
                  onClick={() => {
                    setSelectedTool("tools/list");
                    setTestParams(DEFAULT_TOOL_PARAMS["tools/list"]);
                  }}
                >
                  <span className="mcp-tool-name">tools/list</span>
                  <span className="mcp-tool-summary">
                    Discover all registered Pactline MCP tools and JSON schemas.
                  </span>
                  <span className="mcp-tool-params">params: none</span>
                </button>

                {PACTLINE_REMOTE_MCP_TOOLS.map((tool) => (
                  <button
                    key={tool.name}
                    type="button"
                    className={`mcp-tool-btn${selectedTool === tool.name ? " active" : ""}`}
                    onClick={() => {
                      setSelectedTool(tool.name);
                      setTestParams(DEFAULT_TOOL_PARAMS[tool.name]);
                    }}
                  >
                    <span className="mcp-tool-name">{tool.name}</span>
                    <span className="mcp-tool-summary">{tool.summary}</span>
                    <span className="mcp-tool-params">{tool.parameters}</span>
                  </button>
                ))}
              </div>
            </section>

            <section className="mcp-panel">
              <div className="mcp-panel-head">
                <div>
                  <span className="mcp-meta-line">Streamable HTTP Inspector</span>
                  <h3 className="mcp-panel-title" style={{ marginTop: 4 }}>
                    Live Endpoint Tester
                  </h3>
                </div>
                <span className="mcp-meta-line">POST /api/mcp</span>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <span className="mcp-meta-line">Bearer API Key (session memory only)</span>
                  <input
                    type="password"
                    className="mcp-input"
                    placeholder="Paste pk_pact_… or create a key above"
                    value={testApiKey}
                    onChange={(e) => setTestApiKey(e.target.value)}
                  />
                </label>

                <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <span className="mcp-meta-line">
                    {selectedTool === "tools/list"
                      ? "Method: tools/list"
                      : `Tool Arguments (${selectedTool})`}
                  </span>
                  <textarea
                    className="mcp-textarea"
                    value={testParams}
                    onChange={(e) => setTestParams(e.target.value)}
                    disabled={selectedTool === "tools/list"}
                  />
                </label>

                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                  <span className="mcp-meta-line">
                    {testResult
                      ? `HTTP ${testResult.status} · ${testResult.latencyMs} ms`
                      : "Executes real JSON-RPC 2.0 request"}
                  </span>
                  <button
                    type="button"
                    className="mcp-btn primary"
                    onClick={() => void handleRunLiveMcpTest()}
                    disabled={testRunning}
                  >
                    <Play size={13} />
                    {testRunning ? "Executing…" : `Run ${selectedTool}`}
                  </button>
                </div>

                {testResult ? (
                  <pre className="mcp-response-pre">{testResult.body}</pre>
                ) : (
                  <div className="mcp-empty">
                    Select a tool on the left, supply an active Pactline API key, and click Run to
                    verify real tool responses and populate your telemetry log.
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* Row 4: Real MCP Audit Log */}
          <section id="mcp-audit-log" className="mcp-panel">
            <div className="mcp-panel-head">
              <div>
                <span className="mcp-meta-line">Real Audit Trail</span>
                <h3 className="mcp-panel-title" style={{ marginTop: 4 }}>
                  Recent MCP Requests
                </h3>
              </div>
              <span className="mcp-meta-line">
                {status.recentEvents.length} recorded event(s)
              </span>
            </div>

            {status.recentEvents.length === 0 ? (
              <div className="mcp-empty">
                No MCP requests recorded yet. Run a request in the Live Endpoint Tester or connect
                an external client to see real audit logs here.
              </div>
            ) : (
              <div className="mcp-table-wrap">
                <table className="mcp-table">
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
                      <tr key={evt.id}>
                        <td style={{ fontFamily: "var(--mcp-mono)" }}>
                          {formatUtc(evt.timestamp)}
                        </td>
                        <td style={{ fontFamily: "var(--mcp-mono)", color: "var(--mcp-fg)" }}>
                          {evt.toolName ? `${evt.method} · ${evt.toolName}` : evt.method}
                        </td>
                        <td style={{ fontFamily: "var(--mcp-mono)" }}>{evt.apiKeyPrefix}…</td>
                        <td>
                          <span className={`mcp-status-text ${evt.status === "ok" ? "ok" : "bad"}`}>
                            {evt.status}
                          </span>
                        </td>
                        <td style={{ fontFamily: "var(--mcp-mono)" }}>{evt.latencyMs} ms</td>
                        <td style={{ fontFamily: "var(--mcp-mono)" }}>
                          {evt.requestId ?? "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Row 5: Troubleshooting */}
          <section id="mcp-troubleshooting" className="mcp-panel">
            <div className="mcp-panel-head">
              <div>
                <span className="mcp-meta-line">Diagnostics &amp; Setup Notes</span>
                <h3 className="mcp-panel-title" style={{ marginTop: 4 }}>
                  Troubleshooting Client Connections
                </h3>
              </div>
              <Link href="/docs/start-here/quickstart" className="mcp-btn sm">
                Read Integration Docs →
              </Link>
            </div>
            <div className="mcp-kv-list">
              <div className="mcp-kv-row">
                <span className="mcp-kv-label">HTTP 401 Unauthorized</span>
                <span className="mcp-kv-val">
                  Verify Bearer header starts with pk_pact_ and has not been revoked above.
                </span>
              </div>
              <div className="mcp-kv-row">
                <span className="mcp-kv-label">Provider not configured in run_inference</span>
                <span className="mcp-kv-val">
                  Use keyless pollinations or inspect Settings → API Keys for configured upstream keys.
                </span>
              </div>
              <div className="mcp-kv-row">
                <span className="mcp-kv-label">Status stays &quot;Awaiting connection&quot;</span>
                <span className="mcp-kv-val">
                  Run tools/list in Live Endpoint Tester or restart your IDE after saving MCP JSON.
                </span>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
