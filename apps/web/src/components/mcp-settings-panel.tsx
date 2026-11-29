"use client";

import "./mcp-console.css";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Check,
  Copy,
  Download,
  KeyRound,
  Play,
  RefreshCw,
  ShieldCheck,
  Terminal,
  Trash2,
} from "lucide-react";
import { copyToClipboard } from "@/lib/clipboard";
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

interface HandshakeStepResult {
  step: string;
  ok: boolean;
  detail: string;
  latencyMs: number;
}

type ClientId =
  | "claude-code"
  | "cursor"
  | "vscode"
  | "codex"
  | "claude"
  | "windsurf"
  | "chatgpt"
  | "inspector"
  | "json"
  | "cli";

type ToolSampleName =
  | "initialize"
  | "tools/list"
  | "search_providers"
  | "compare_models"
  | "run_inference"
  | "get_usage";

const DEFAULT_TOOL_PARAMS: Record<ToolSampleName, string> = {
  initialize: JSON.stringify(
    {
      protocolVersion: "2025-03-26",
      capabilities: {},
      clientInfo: { name: "pactline-console", version: "1.0.0" },
    },
    null,
    2,
  ),
  "tools/list": "{}",
  search_providers: JSON.stringify({ onlyAvailable: false }, null, 2),
  compare_models: JSON.stringify(
    { modelIds: ["openai-fast", "llama-3.3-70b-versatile"] },
    null,
    2,
  ),
  run_inference: JSON.stringify(
    {
      providerId: "pollinations",
      modelId: "openai-fast",
      prompt: "Summarize Pactline settlement guarantees in one sentence.",
    },
    null,
    2,
  ),
  get_usage: JSON.stringify({ limit: 10 }, null, 2),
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
    case "codex":
      return (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round">
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 3.5v17M4.6 7.8l14.8 8.4M19.4 7.8L4.6 16.2" opacity=".7" />
        </svg>
      );
    case "vscode":
      return (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M16.5 3.5L20 5.2v13.6l-3.5 1.7-8.5-7.8-4 3-1.5-1.2 4.1-3.5-4.1-3.5L4 6.3l4 3 8.5-5.8z" />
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
  const [origin, setOrigin] = useState("http://localhost:3000");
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
  const [keyName, setKeyName] = useState("Claude Code / Cursor");
  const [newPlaintextKey, setNewPlaintextKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [activeClient, setActiveClient] = useState<ClientId>("claude-code");
  const [autoRefresh, setAutoRefresh] = useState(true);

  // Live MCP Tester state
  const [testApiKey, setTestApiKey] = useState("");
  const [selectedTool, setSelectedTool] = useState<ToolSampleName>("search_providers");
  const [testParams, setTestParams] = useState(DEFAULT_TOOL_PARAMS.search_providers);
  const [testRunning, setTestRunning] = useState(false);
  const [handshakeRunning, setHandshakeRunning] = useState(false);
  const [testerError, setTesterError] = useState<string | null>(null);
  const [handshakeSteps, setHandshakeSteps] = useState<HandshakeStepResult[] | null>(null);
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
  const isPrivatePreviewHost = useMemo(
    () => origin.includes("ais-dev-") && origin.endsWith(".run.app"),
    [origin],
  );

  const loadState = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
      setError(null);
    }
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
      if (!silent) {
        setError(cause instanceof Error ? cause.message : String(cause));
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadState(false);
  }, [loadState]);

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        void loadState(true);
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [autoRefresh, loadState]);

  async function copyText(id: string, value: string) {
    const ok = await copyToClipboard(value);
    if (ok) {
      setError(null);
      setCopiedId(id);
      setTimeout(() => {
        setCopiedId((cur) => (cur === id ? null : cur));
      }, 1800);
    } else {
      setError("Clipboard permission denied. Select and copy the text manually.");
    }
  }

  async function issueApiKey(label: string): Promise<string | null> {
    if (busy) return null;
    setBusy(true);
    setError(null);
    setTesterError(null);
    try {
      const res = await fetch("/api/mcp/keys", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: label }),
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
      return body.plaintextKey;
    } catch (cause) {
      const msg = cause instanceof Error ? cause.message : String(cause);
      setError(msg);
      setTesterError(msg);
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateKey(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const created = await issueApiKey(keyName);
    if (created) {
      setKeyName("Remote MCP Client");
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

  async function ensureActiveToken(): Promise<string | null> {
    const existing = testApiKey.trim() || newPlaintextKey?.trim() || "";
    if (existing) {
      if (!testApiKey.trim()) {
        setTestApiKey(existing);
      }
      return existing;
    }
    return issueApiKey("Console Quick Test");
  }

  async function sendMcpJsonRpc(token: string, payload: unknown) {
    const started = performance.now();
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
    const latencyMs = Math.round(performance.now() - started);
    let parsed: unknown = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
    return { status: res.status, latencyMs, text, parsed };
  }

  async function handleRunLiveMcpTest() {
    if (testRunning || handshakeRunning) return;
    setTesterError(null);

    let parsedArgs: Record<string, unknown> = {};
    try {
      parsedArgs = testParams.trim() ? (JSON.parse(testParams) as Record<string, unknown>) : {};
    } catch {
      setTesterError("Tool arguments must be valid JSON.");
      return;
    }

    const token = await ensureActiveToken();
    if (!token) return;

    setTestRunning(true);
    try {
      const payload =
        selectedTool === "initialize"
          ? { jsonrpc: "2.0", id: 1, method: "initialize", params: parsedArgs }
          : selectedTool === "tools/list"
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

      const result = await sendMcpJsonRpc(token, payload);
      setTestResult({
        status: result.status,
        latencyMs: result.latencyMs,
        body: result.parsed ? JSON.stringify(result.parsed, null, 2) : result.text,
      });
      await loadState(true);
    } catch (cause) {
      setTesterError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setTestRunning(false);
    }
  }

  async function handleRunFullHandshake() {
    if (testRunning || handshakeRunning) return;
    setTesterError(null);
    const token = await ensureActiveToken();
    if (!token) return;

    setHandshakeRunning(true);
    const steps: HandshakeStepResult[] = [];
    try {
      // Step 1: initialize
      const initRes = await sendMcpJsonRpc(token, {
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2025-03-26",
          capabilities: {},
          clientInfo: { name: "pactline-handshake-check", version: "1.0.0" },
        },
      });
      const initProtocol =
        (initRes.parsed as { result?: { protocolVersion?: string } } | null)?.result
          ?.protocolVersion ?? null;
      steps.push({
        step: "1. POST /api/mcp (initialize)",
        ok: initRes.status === 200 && Boolean(initProtocol),
        detail: initProtocol
          ? `Protocol ${initProtocol}`
          : `HTTP ${initRes.status}`,
        latencyMs: initRes.latencyMs,
      });

      // Step 2: notifications/initialized
      const notifyRes = await sendMcpJsonRpc(token, {
        jsonrpc: "2.0",
        method: "notifications/initialized",
      });
      steps.push({
        step: "2. POST /api/mcp (notifications/initialized)",
        ok: notifyRes.status === 202 || notifyRes.status === 200,
        detail: `HTTP ${notifyRes.status}`,
        latencyMs: notifyRes.latencyMs,
      });

      // Step 3: tools/list
      const listRes = await sendMcpJsonRpc(token, {
        jsonrpc: "2.0",
        id: 2,
        method: "tools/list",
        params: {},
      });
      const toolsList =
        (listRes.parsed as { result?: { tools?: Array<{ name: string }> } } | null)?.result
          ?.tools ?? [];
      steps.push({
        step: "3. POST /api/mcp (tools/list)",
        ok: listRes.status === 200 && toolsList.length === 4,
        detail: `${toolsList.length} tools (${toolsList.map((t) => t.name).join(", ")})`,
        latencyMs: listRes.latencyMs,
      });

      // Step 4: tools/call search_providers
      const searchRes = await sendMcpJsonRpc(token, {
        jsonrpc: "2.0",
        id: 3,
        method: "tools/call",
        params: {
          name: "search_providers",
          arguments: { onlyAvailable: false },
        },
      });
      steps.push({
        step: "4. POST /api/mcp (tools/call → search_providers)",
        ok: searchRes.status === 200 && !((searchRes.parsed as { result?: { isError?: boolean } } | null)?.result?.isError),
        detail: `HTTP ${searchRes.status}`,
        latencyMs: searchRes.latencyMs,
      });

      setHandshakeSteps(steps);
      setTestResult({
        status: searchRes.status,
        latencyMs: steps.reduce((sum, s) => sum + s.latencyMs, 0),
        body: searchRes.parsed ? JSON.stringify(searchRes.parsed, null, 2) : searchRes.text,
      });
      await loadState(true);
    } catch (cause) {
      setTesterError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setHandshakeRunning(false);
    }
  }

  const displayToken =
    newPlaintextKey?.trim() || testApiKey.trim() || "<YOUR_PACTLINE_API_KEY>";

  const mcpJsonManifest = useMemo(
    () =>
      JSON.stringify(
        {
          mcpServers: {
            pactline: {
              type: "http",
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
    [displayToken, mcpEndpointUrl],
  );

  function handleDownloadManifest() {
    const blob = new Blob([mcpJsonManifest + "\n"], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = ".mcp.json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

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
    "claude-code": {
      label: "Claude Code",
      step1Title: "Add Pactline via CLI or .mcp.json",
      step1Desc: "Register the remote Streamable HTTP MCP server in Claude Code.",
      code: `claude mcp add --transport http pactline \\
  "${mcpEndpointUrl}" \\
  --header "Authorization: Bearer ${displayToken}"`,
      step2Title: "Or drop .mcp.json in your repo",
      step2Desc: (
        <>
          Claude Code automatically discovers project-scoped <code>.mcp.json</code> files using{" "}
          <code>&quot;type&quot;: &quot;http&quot;</code>, or saves the CLI registration to your
          user profile.
        </>
      ),
      step3Title: "Verify inside Claude Code",
      step3Desc:
        "Run /mcp inside Claude Code to verify the 4 Pactline tools (search_providers, compare_models, run_inference, get_usage) are connected.",
    },
    cursor: {
      label: "Cursor",
      step1Title: "Copy the Cursor MCP config",
      step1Desc: "Add Pactline to your global or project Cursor MCP manifest.",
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
      step2Title: "Save to .cursor/mcp.json",
      step2Desc: (
        <>
          Paste into <code>~/.cursor/mcp.json</code> (global) or <code>.cursor/mcp.json</code>{" "}
          (project). Cursor natively speaks Streamable HTTP over <code>POST /api/mcp</code>.
        </>
      ),
      step3Title: "Enable in Cursor Settings",
      step3Desc:
        "Open Cursor Settings → Tools & MCP and toggle pactline on. All 4 inference and discovery tools become callable in Agent mode.",
    },
    vscode: {
      label: "VS Code",
      step1Title: "Copy .vscode/mcp.json",
      step1Desc: "VS Code Copilot Chat uses the \"servers\" top-level key for MCP.",
      code: `{
  "servers": {
    "pactline": {
      "type": "http",
      "url": "${mcpEndpointUrl}",
      "headers": {
        "Authorization": "Bearer ${displayToken}"
      }
    }
  }
}`,
      step2Title: "Save to .vscode/mcp.json",
      step2Desc: (
        <>
          Add this file to <code>.vscode/mcp.json</code> (or your VS Code User{" "}
          <code>mcp.json</code>) and click <code>Start</code> above the server entry.
        </>
      ),
      step3Title: "Use in Copilot Agent Mode",
      step3Desc:
        "Switch VS Code Chat to Agent mode and click the tools icon to confirm Pactline's 4 tools are active.",
    },
    codex: {
      label: "Codex CLI",
      step1Title: "Add to ~/.codex/config.toml",
      step1Desc: "OpenAI Codex CLI configures remote HTTP MCP servers in TOML.",
      code: `[mcp_servers.pactline]
url = "${mcpEndpointUrl}"
http_headers = { "Authorization" = "Bearer ${displayToken}" }`,
      step2Title: "Configure Codex profile",
      step2Desc: (
        <>
          Append the block to <code>~/.codex/config.toml</code> (or export{" "}
          <code>PACTLINE_API_KEY</code> and set{" "}
          <code>bearer_token_env_var = &quot;PACTLINE_API_KEY&quot;</code>).
        </>
      ),
      step3Title: "Verify with Codex",
      step3Desc:
        "Start a Codex session and ask it to run search_providers or compare_models on Pactline.",
    },
    claude: {
      label: "Claude Desktop",
      step1Title: "Use mcp-remote stdio bridge",
      step1Desc:
        "Claude Desktop's local config only launches stdio commands; mcp-remote bridges directly to /api/mcp.",
      code: `{
  "mcpServers": {
    "pactline": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "${mcpEndpointUrl}",
        "--header",
        "Authorization: Bearer ${displayToken}"
      ]
    }
  }
}`,
      step2Title: "Save to claude_desktop_config.json",
      step2Desc: (
        <>
          Paste into <code>claude_desktop_config.json</code> (requires Node.js on PATH) and restart
          Claude Desktop so it spawns the bridge cleanly.
        </>
      ),
      step3Title: "Check the hammer / tools icon",
      step3Desc:
        "Once restarted, ask Claude to list available Pactline inference providers or run a prompt through pollinations/openai-fast.",
    },
    windsurf: {
      label: "Windsurf",
      step1Title: "Copy the Windsurf MCP config",
      step1Desc: "Windsurf Cascade uses \"serverUrl\" for remote Streamable HTTP servers.",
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
      step2Title: "Add to mcp_config.json",
      step2Desc: (
        <>
          Paste into <code>~/.codeium/windsurf/mcp_config.json</code> and click Refresh in Cascade
          MCP settings.
        </>
      ),
      step3Title: "Confirm connection",
      step3Desc:
        "Verify the 4 Pactline tools appear in Windsurf's tool drawer and watch live calls appear in the audit trail below.",
    },
    chatgpt: {
      label: "ChatGPT",
      step1Title: "Copy the connector details",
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
          <code>Streamable HTTP</code> transport and a publicly reachable HTTPS Pactline URL.
        </>
      ),
      step3Title: "Verify tool discovery",
      step3Desc:
        "Confirm search_providers, compare_models, run_inference, and get_usage appear in your active connector tools.",
    },
    inspector: {
      label: "MCP Inspector",
      step1Title: "Launch MCP Inspector",
      step1Desc: "Test Pactline with the official Model Context Protocol Inspector.",
      code: `npx @modelcontextprotocol/inspector

# Transport: Streamable HTTP
# URL: ${mcpEndpointUrl}
# Header: Authorization: Bearer ${displayToken}`,
      step2Title: "Connect over Streamable HTTP",
      step2Desc: (
        <>
          Choose <code>Streamable HTTP</code> in the Inspector sidebar, paste the endpoint URL, and
          add your <code>Authorization</code> Bearer header (CORS preflight is enabled).
        </>
      ),
      step3Title: "Invoke all 4 tools",
      step3Desc:
        "Click Connect, run tools/list, and test search_providers or run_inference while watching live telemetry below.",
    },
    json: {
      label: "Streamable JSON",
      step1Title: "Copy or download .mcp.json",
      step1Desc: "Standard Streamable HTTP configuration for compatible agent runtimes.",
      code: mcpJsonManifest,
      step2Title: "Save to client manifest",
      step2Desc: (
        <>
          Merge the <code>pactline</code> entry into your coding agent&apos;s{" "}
          <code>mcpServers</code> configuration file or download <code>.mcp.json</code>.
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
          Also works with standard <code>Accept: application/json</code> clients. Replace{" "}
          <code>&lt;YOUR_PACTLINE_API_KEY&gt;</code> if you haven&apos;t created a key below yet.
        </>
      ),
      step3Title: "Inspect live audit",
      step3Desc:
        "Successful calls immediately increment Total MCP Calls and appear in the live audit log below.",
    },
  };

  const currentGuide = clientGuides[activeClient];

  const clientTabs: Array<{ id: ClientId; label: string }> = [
    { id: "claude-code", label: "Claude Code" },
    { id: "cursor", label: "Cursor" },
    { id: "vscode", label: "VS Code" },
    { id: "codex", label: "Codex CLI" },
    { id: "claude", label: "Claude Desktop" },
    { id: "windsurf", label: "Windsurf" },
    { id: "chatgpt", label: "ChatGPT" },
    { id: "inspector", label: "MCP Inspector" },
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
        {/* Hero */}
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
              onClick={() => setActiveClient("vscode")}
              title="VS Code"
            >
              <ClientIcon id="vscode" />
            </button>
            <button
              type="button"
              className="mcp-dock-tile near"
              onClick={() => setActiveClient("claude-code")}
              title="Claude Code"
            >
              <ClientIcon id="claude-code" />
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
              onClick={() => setActiveClient("codex")}
              title="Codex CLI"
            >
              <ClientIcon id="codex" />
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
            Connect Claude Code, Cursor, VS Code, Codex CLI, or any Streamable HTTP agent to
            discover providers, compare models, and run inference through natural language. Prefer
            the terminal?{" "}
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
            <button
              type="button"
              className="mcp-inline-link"
              onClick={() => scrollToSection("mcp-live-tester")}
            >
              Verify handshake
            </button>
            <span aria-hidden="true">·</span>
            <Link href="/docs/agent-integration/mcp-overview" className="mcp-inline-link">
              Read MCP docs
            </Link>
          </div>
        </section>

        {/* Main 3-step Setup Card */}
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
              {isPrivatePreviewHost ? (
                <div className="mcp-note-box">
                  Running inside a private preview session. Local desktop tools (Claude Code,
                  Cursor, VS Code, Codex) require a publicly deployed HTTPS URL or{" "}
                  <code>http://localhost:3000/api/mcp</code>.
                </div>
              ) : null}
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
                  onClick={() => {
                    if (newPlaintextKey || testApiKey.trim()) {
                      scrollToSection("mcp-live-tester");
                    } else {
                      void issueApiKey(keyName || "Coding Agent").then(() => {
                        scrollToSection("mcp-keys-console");
                      });
                    }
                  }}
                  disabled={busy}
                >
                  <KeyRound size={12} />
                  {newPlaintextKey || testApiKey.trim()
                    ? "Key Ready in Snippet"
                    : busy
                      ? "Generating…"
                      : "Generate API Key"}
                </button>
                <button
                  type="button"
                  className="mcp-btn sm"
                  onClick={handleDownloadManifest}
                >
                  <Download size={12} />
                  .mcp.json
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

        {/* Developer Integration & Connection Console */}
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
                Stateless Streamable HTTP endpoint (<code>POST /api/mcp</code>) authenticated via
                Pactline API keys. Supports both <code>application/json</code> and{" "}
                <code>text/event-stream</code> Accept negotiation plus CORS for MCP Inspector.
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
                  <span className="mcp-kv-val">Streamable HTTP (POST /api/mcp · 405 GET/DELETE)</span>
                </div>
                <div className="mcp-kv-row">
                  <span className="mcp-kv-label">Authentication</span>
                  <span className="mcp-kv-val">Authorization: Bearer pk_pact_… or x-api-key</span>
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
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <span className={`mcp-status-text ${status.connected ? "ok" : "idle"}`}>
                    {status.connected ? "Connected" : "Awaiting connection"}
                  </span>
                  <button
                    type="button"
                    className={`mcp-toggle-pill${autoRefresh ? " active" : ""}`}
                    onClick={() => setAutoRefresh((v) => !v)}
                    title="Poll telemetry every 5 seconds"
                  >
                    <span>{autoRefresh ? "Live 5s" : "Paused"}</span>
                  </button>
                  <button
                    type="button"
                    className="mcp-btn sm"
                    onClick={() => void loadState(false)}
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
                placeholder="Key label (e.g. Claude Code, Cursor)"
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
                    snippets and tester:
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
                No MCP API keys created yet. Generate your first key above to connect Claude Code,
                Cursor, VS Code, Codex, or the live tool runner below.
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
                  Click any protocol method or tool to load its JSON-RPC payload into the live
                  tester.
                </p>
              </div>

              <div className="mcp-tool-list">
                <button
                  type="button"
                  className={`mcp-tool-btn${selectedTool === "initialize" ? " active" : ""}`}
                  onClick={() => {
                    setSelectedTool("initialize");
                    setTestParams(DEFAULT_TOOL_PARAMS.initialize);
                  }}
                >
                  <span className="mcp-tool-name">initialize</span>
                  <span className="mcp-tool-summary">
                    Negotiate MCP protocol version and server capabilities with POST /api/mcp.
                  </span>
                  <span className="mcp-tool-params">protocolVersion, capabilities, clientInfo</span>
                </button>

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
                <button
                  type="button"
                  className="mcp-btn sm"
                  onClick={() => void handleRunFullHandshake()}
                  disabled={handshakeRunning || testRunning || busy}
                  title="Runs initialize → notifications/initialized → tools/list → search_providers"
                >
                  <ShieldCheck size={13} />
                  {handshakeRunning ? "Verifying…" : "Verify Full Handshake"}
                </button>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <span className="mcp-meta-line">
                    Bearer API Key (auto-generates on Run if blank)
                  </span>
                  <div className="mcp-inline-row">
                    <input
                      type="password"
                      className="mcp-input"
                      placeholder="Paste pk_pact_… or click Generate"
                      value={testApiKey}
                      onChange={(e) => setTestApiKey(e.target.value)}
                    />
                    <button
                      type="button"
                      className="mcp-btn sm"
                      onClick={() => void issueApiKey("Live Tester Key")}
                      disabled={busy}
                    >
                      <KeyRound size={12} />
                      {busy ? "Issuing…" : "Generate Key"}
                    </button>
                  </div>
                </div>

                <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <span className="mcp-meta-line">
                    {selectedTool === "tools/list"
                      ? "Method: tools/list"
                      : selectedTool === "initialize"
                        ? "Initialize Params"
                        : `Tool Arguments (${selectedTool})`}
                  </span>
                  <textarea
                    className="mcp-textarea"
                    value={testParams}
                    onChange={(e) => setTestParams(e.target.value)}
                    disabled={selectedTool === "tools/list"}
                  />
                </label>

                {testerError ? (
                  <div className="mcp-error" role="alert">
                    {testerError}
                  </div>
                ) : null}

                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                    flexWrap: "wrap",
                  }}
                >
                  <span className="mcp-meta-line">
                    {testResult
                      ? `HTTP ${testResult.status} · ${testResult.latencyMs} ms`
                      : "Executes real JSON-RPC 2.0 request against /api/mcp"}
                  </span>
                  <button
                    type="button"
                    className="mcp-btn primary"
                    onClick={() => void handleRunLiveMcpTest()}
                    disabled={testRunning || handshakeRunning || busy}
                  >
                    <Play size={13} />
                    {testRunning ? "Executing…" : `Run ${selectedTool}`}
                  </button>
                </div>

                {handshakeSteps ? (
                  <div className="mcp-handshake-list" aria-label="Handshake verification results">
                    {handshakeSteps.map((step) => (
                      <div
                        key={step.step}
                        className={`mcp-handshake-step ${step.ok ? "ok" : "bad"}`}
                      >
                        <span>
                          {step.ok ? "PASS" : "FAIL"} · {step.step}
                        </span>
                        <span>
                          {step.detail} ({step.latencyMs} ms)
                        </span>
                      </div>
                    ))}
                  </div>
                ) : null}

                {testResult ? (
                  <pre className="mcp-response-pre">{testResult.body}</pre>
                ) : (
                  <div className="mcp-empty">
                    Select any method or tool on the left and click Run (or Verify Full Handshake)
                    to test live MCP JSON-RPC responses and populate telemetry.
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
                an external coding agent to see real audit logs here.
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
              <Link href="/docs/agent-integration/connecting-mcp-clients" className="mcp-btn sm">
                Read Integration Docs →
              </Link>
            </div>
            <div className="mcp-kv-list">
              <div className="mcp-kv-row">
                <span className="mcp-kv-label">HTTP 401 Unauthorized</span>
                <span className="mcp-kv-val">
                  Verify Authorization: Bearer pk_pact_… (or x-api-key) is active and not revoked.
                </span>
              </div>
              <div className="mcp-kv-row">
                <span className="mcp-kv-label">Claude Desktop local config</span>
                <span className="mcp-kv-val">
                  Claude Desktop requires the npx mcp-remote stdio bridge shown in the Claude
                  Desktop tab.
                </span>
              </div>
              <div className="mcp-kv-row">
                <span className="mcp-kv-label">Provider not configured in run_inference</span>
                <span className="mcp-kv-val">
                  Use keyless pollinations (openai-fast) or set OPENAI_API_KEY / GROQ_API_KEY on the
                  server.
                </span>
              </div>
              <div className="mcp-kv-row">
                <span className="mcp-kv-label">Status stays &quot;Awaiting connection&quot;</span>
                <span className="mcp-kv-val">
                  Click Verify Full Handshake above or reload MCP servers in your IDE after saving
                  config.
                </span>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
