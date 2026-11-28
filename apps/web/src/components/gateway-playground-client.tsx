"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Braces, Loader2, Play, SlidersHorizontal, Terminal } from "lucide-react";
import {
  PROVIDERS,
  formatUsd,
  type ModelCatalogEntry,
  type ProviderId,
  type ProviderProbe,
  type TokenUsage,
} from "@/lib/catalog";

type ProviderView = {
  id: ProviderId;
  name: string;
  models: ModelCatalogEntry[];
  keyless: boolean;
  probe: ProviderProbe;
};

type InferenceResult = {
  providerId: ProviderId;
  providerName: string;
  modelId: string;
  upstreamModel: string;
  text: string;
  usage: TokenUsage;
  latencyMs: number;
  receivedAt: string;
  cost: { inputUsd: number; outputUsd: number; totalUsd: number };
};

const INITIAL_PROVIDERS: ProviderView[] = PROVIDERS.map((p) => ({
  id: p.id,
  name: p.name,
  models: p.models,
  keyless: p.keyless,
  probe: {
    providerId: p.id,
    configured: p.keyless,
    measured: false,
    status: "unconfigured",
    latencyMs: null,
    checkedAt: null,
    error: null,
  },
}));

export function GatewayPlaygroundClient({
  initialProviderId = "pollinations",
  initialModelId = "openai-fast",
}: {
  initialProviderId?: ProviderId;
  initialModelId?: string;
} = {}) {
  const [providers, setProviders] = useState<ProviderView[]>(INITIAL_PROVIDERS);
  const [selectedId, setSelectedId] = useState<ProviderId>(initialProviderId);
  const [selectedModelId, setSelectedModelId] = useState(initialModelId);
  const [systemPrompt, setSystemPrompt] = useState(
    "You are a concise technical assistant. Answer directly in plain text.",
  );
  const [showSystem, setShowSystem] = useState(true);
  const [temperature, setTemperature] = useState(0.2);
  const [maxTokens, setMaxTokens] = useState(512);
  const [prompt, setPrompt] = useState(
    "Explain in two concise sentences why an AI inference gateway needs verifiable latency and cost metrics.",
  );
  const [inspectorTab, setInspectorTab] = useState<"response" | "json">("response");
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<InferenceResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/providers")
      .then((res) => res.json())
      .then((data: { providers?: ProviderView[] }) => {
        if (!cancelled && Array.isArray(data.providers)) {
          setProviders(data.providers);
        }
      })
      .catch(() => {
        // Keep initial catalog state cleanly.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const selectedProvider =
    providers.find((p) => p.id === selectedId) ?? providers[0]!;
  const selectedModel =
    selectedProvider.models.find((m) => m.id === selectedModelId) ??
    selectedProvider.models[0];

  const requestPayload = {
    providerId: selectedProvider.id,
    modelId: selectedModel?.id ?? selectedModelId,
    systemPrompt: systemPrompt.trim() || undefined,
    prompt,
    temperature,
    maxTokens,
  };

  async function runInference() {
    if (running || !prompt.trim()) return;
    setRunning(true);
    setError(null);
    setInspectorTab("response");
    try {
      const res = await fetch("/api/inference", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(requestPayload),
      });
      const body = (await res.json()) as Partial<InferenceResult> & { error?: string };
      if (!res.ok || !body.text) {
        throw new Error(body.error ?? `Gateway returned HTTP ${res.status}`);
      }
      setResult(body as InferenceResult);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setRunning(false);
    }
  }

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))",
        gap: 16,
        alignItems: "start",
      }}
    >
      {/* Left Pane: Prompt & Parameter Composer */}
      <section className="pa-card" aria-label="Prompt composer">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 10,
            flexWrap: "wrap",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <SlidersHorizontal size={14} style={{ color: "var(--pa-ac)" }} />
            <strong style={{ fontSize: 14 }}>Model &amp; Parameters</strong>
          </div>
          <span className={`pa-badge ${selectedProvider.probe.configured ? "ok" : "warn"}`}>
            {selectedProvider.probe.configured ? "Configured" : "Key required"}
          </span>
        </div>

        <div className="pa-grid-2">
          <label style={{ display: "flex", flexDirection: "column", gap: 5 }}>
            <span className="micro">Provider</span>
            <select
              className="pa-select"
              value={selectedId}
              disabled={running}
              onChange={(e) => {
                const next = providers.find((p) => p.id === e.target.value);
                if (next) {
                  setSelectedId(next.id);
                  setSelectedModelId(next.models[0]?.id ?? "");
                  setResult(null);
                  setError(null);
                }
              }}
            >
              {providers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {p.probe.configured ? "" : " · key required"}
                </option>
              ))}
            </select>
          </label>

          <label style={{ display: "flex", flexDirection: "column", gap: 5 }}>
            <span className="micro">Model</span>
            <select
              className="pa-select"
              value={selectedModel?.id ?? selectedModelId}
              disabled={running}
              onChange={(e) => setSelectedModelId(e.target.value)}
            >
              {selectedProvider.models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="pa-grid-2">
          <label style={{ display: "flex", flexDirection: "column", gap: 5 }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span className="micro">Temperature</span>
              <span className="pa-num" style={{ fontSize: 11, color: "var(--pa-fg)" }}>
                {temperature.toFixed(2)}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1.5}
              step={0.05}
              value={temperature}
              disabled={running}
              onChange={(e) => setTemperature(Number(e.target.value))}
              style={{ accentColor: "var(--pa-ac)", height: 36 }}
            />
          </label>

          <label style={{ display: "flex", flexDirection: "column", gap: 5 }}>
            <span className="micro">Max Tokens</span>
            <input
              type="number"
              className="pa-input pa-num"
              min={16}
              max={4096}
              step={32}
              value={maxTokens}
              disabled={running}
              onChange={(e) =>
                setMaxTokens(Math.max(16, Math.min(4096, Number(e.target.value) || 512)))
              }
            />
          </label>
        </div>

        <div style={{ borderTop: "1px solid var(--pa-line)", paddingTop: 10 }}>
          <button
            type="button"
            className="mono small"
            style={{ color: "var(--pa-t2)" }}
            onClick={() => setShowSystem((v) => !v)}
          >
            {showSystem ? "▾ System Prompt" : "▸ Add System Prompt"}
          </button>
          {showSystem ? (
            <textarea
              className="pa-textarea"
              style={{ marginTop: 8, minHeight: 74 }}
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              placeholder="Optional system instruction..."
              maxLength={2000}
              disabled={running}
            />
          ) : null}
        </div>

        <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="micro">User Prompt</span>
            <span className="micro pa-num">{prompt.length} / 4000</span>
          </div>
          <textarea
            className="pa-textarea"
            style={{ minHeight: 150 }}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                e.preventDefault();
                void runInference();
              }
            }}
            maxLength={4000}
            disabled={running}
          />
        </label>

        {selectedModel ? (
          <div className="micro" style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
            <span>
              Catalog Rate: ${selectedModel.inputPerMillionUsd.toFixed(2)} in / $
              {selectedModel.outputPerMillionUsd.toFixed(2)} out per 1M
            </span>
            <span>Cmd/Ctrl + Enter to run</span>
          </div>
        ) : null}

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", paddingTop: 4 }}>
          <button
            type="button"
            className="pa-btn primary"
            style={{ flex: 1 }}
            onClick={() => void runInference()}
            disabled={running || !prompt.trim()}
          >
            {running ? <Loader2 size={14} className="pw-spinner" /> : <Play size={14} />}
            {running ? "Executing upstream…" : "Run Inference"}
          </button>
          <Link
            href={`/app/workspace?provider=${encodeURIComponent(selectedProvider.id)}&model=${encodeURIComponent(selectedModel?.id ?? selectedModelId)}`}
            className="pa-btn"
          >
            Open in Workflow
          </Link>
        </div>
      </section>

      {/* Right Pane: Measured Response & JSON Inspector */}
      <section className="pa-card" aria-label="Response inspector" style={{ minHeight: 460 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 10,
            paddingBottom: 10,
            borderBottom: "1px solid var(--pa-line)",
            flexWrap: "wrap",
          }}
        >
          <div style={{ display: "flex", gap: 6 }}>
            <button
              type="button"
              className={`pa-subnav-link${inspectorTab === "response" ? " active" : ""}`}
              onClick={() => setInspectorTab("response")}
            >
              <Terminal size={12} />
              Response
            </button>
            <button
              type="button"
              className={`pa-subnav-link${inspectorTab === "json" ? " active" : ""}`}
              onClick={() => setInspectorTab("json")}
            >
              <Braces size={12} />
              Request &amp; JSON
            </button>
          </div>
          {result ? (
            <span className="pa-badge ok">Measured · {result.latencyMs} ms</span>
          ) : (
            <span className="pa-badge">POST /api/inference</span>
          )}
        </div>

        {error ? (
          <div className="error-box" style={{ marginTop: 0 }} role="alert">
            <strong>Request failed.</strong> {error}
          </div>
        ) : null}

        {inspectorTab === "json" ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div>
              <span className="micro" style={{ marginBottom: 6 }}>
                Request Payload
              </span>
              <pre
                style={{
                  margin: 0,
                  padding: 12,
                  borderRadius: 6,
                  border: "1px solid var(--pa-line)",
                  background: "var(--pa-bg)",
                  fontFamily: "var(--pa-mono)",
                  fontSize: 11.5,
                  lineHeight: 1.55,
                  overflowX: "auto",
                  color: "var(--pa-t1)",
                }}
              >
                {JSON.stringify(requestPayload, null, 2)}
              </pre>
            </div>
            <div>
              <span className="micro" style={{ marginBottom: 6 }}>
                Response Envelope
              </span>
              <pre
                style={{
                  margin: 0,
                  padding: 12,
                  borderRadius: 6,
                  border: "1px solid var(--pa-line)",
                  background: "var(--pa-bg)",
                  fontFamily: "var(--pa-mono)",
                  fontSize: 11.5,
                  lineHeight: 1.55,
                  overflowX: "auto",
                  maxHeight: 240,
                  color: "var(--pa-t1)",
                }}
              >
                {result
                  ? JSON.stringify(result, null, 2)
                  : "Execute a prompt to inspect the raw JSON response."}
              </pre>
            </div>
          </div>
        ) : result ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 14, flex: 1 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
              <span className="mono small" style={{ color: "var(--pa-t2)" }}>
                {result.providerName} · {result.upstreamModel}
              </span>
              <span className="mono small" style={{ color: "var(--pa-mute)" }}>
                {new Date(result.receivedAt).toISOString().slice(11, 19)} UTC
              </span>
            </div>

            <div
              style={{
                flex: 1,
                padding: 14,
                borderRadius: 6,
                border: "1px solid var(--pa-line)",
                background: "var(--pa-bg)",
                whiteSpace: "pre-wrap",
                overflowWrap: "anywhere",
                fontSize: 14,
                lineHeight: 1.65,
                color: "var(--pa-fg)",
              }}
            >
              {result.text}
            </div>

            <div className="pa-grid-4">
              <div className="pa-card" style={{ padding: 10, gap: 4 }}>
                <span className="micro">Latency</span>
                <strong className="pa-num" style={{ fontSize: 16 }}>
                  {result.latencyMs} ms
                </strong>
              </div>
              <div className="pa-card" style={{ padding: 10, gap: 4 }}>
                <span className="micro">Prompt / Comp</span>
                <strong className="pa-num" style={{ fontSize: 16 }}>
                  {result.usage.promptTokens}/{result.usage.completionTokens}
                </strong>
              </div>
              <div className="pa-card" style={{ padding: 10, gap: 4 }}>
                <span className="micro">Total Tokens</span>
                <strong className="pa-num" style={{ fontSize: 16 }}>
                  {result.usage.totalTokens}
                </strong>
              </div>
              <div className="pa-card" style={{ padding: 10, gap: 4 }}>
                <span className="micro">Catalog Cost</span>
                <strong className="pa-num" style={{ fontSize: 16 }}>
                  {formatUsd(result.cost.totalUsd)}
                </strong>
              </div>
            </div>
          </div>
        ) : (
          <div className="pa-empty-state" style={{ flex: 1, justifyContent: "center" }}>
            <span className="micro">Awaiting Request</span>
            <p style={{ fontSize: 13.5, color: "var(--pa-t2)", lineHeight: 1.6 }}>
              Real upstream completions from {selectedProvider.name} appear here with measured
              latency, prompt/completion token counts, and catalog USD cost. No synthetic or mocked
              responses are generated.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
