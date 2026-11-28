"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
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
  const [prompt, setPrompt] = useState(
    "Explain in two concise sentences why an AI inference gateway needs verifiable latency and cost metrics.",
  );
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

  async function runInference() {
    if (running || !prompt.trim()) return;
    setRunning(true);
    setError(null);
    try {
      const res = await fetch("/api/inference", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          providerId: selectedProvider.id,
          modelId: selectedModelId,
          prompt,
        }),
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
    <div className="pa-card">
      <div className="panel-head" style={{ marginBottom: 4 }}>
        <div className="field-row">
          <label>
            <span className="micro">Provider</span>
            <select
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
          <label>
            <span className="micro">Model</span>
            <select
              value={selectedModelId}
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
        <span className="tag measured">POST /api/inference</span>
      </div>

      <label className="prompt-field" style={{ marginTop: 4 }}>
        <span className="micro">Prompt</span>
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          rows={4}
          maxLength={4000}
        />
      </label>

      <div className="console-actions" style={{ marginTop: 6 }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            className="pa-btn primary"
            onClick={runInference}
            disabled={running || !prompt.trim()}
          >
            {running ? <Loader2 size={14} className="pw-spinner" /> : null}
            {running ? "Calling provider…" : "Send Direct Inference →"}
          </button>
          <Link href="/app/workspace/smart-inference-route" className="pa-btn">
            Compare in Workspace
          </Link>
        </div>
        <span className="micro">{prompt.length} / 4000</span>
      </div>

      {error ? (
        <div className="error-box" role="alert">
          <strong>Request failed.</strong> {error}
        </div>
      ) : null}

      <div className={`response-box ${result ? "has-result" : ""}`} style={{ marginTop: 8 }}>
        {result ? (
          <>
            <div className="response-meta">
              <span className="tag measured">Measured response</span>
              <span className="mono small">
                {result.providerName} · {result.upstreamModel}
              </span>
            </div>
            <p className="response-text">{result.text}</p>
            <div className="response-stats">
              <span>
                <b>{result.latencyMs} ms</b> latency
              </span>
              <span>
                <b>{result.usage.totalTokens}</b> tokens
              </span>
              <span>
                <b>{formatUsd(result.cost.totalUsd)}</b> cost
              </span>
              <span>
                <b>{new Date(result.receivedAt).toISOString().slice(11, 19)} UTC</b> received
              </span>
            </div>
          </>
        ) : (
          <div className="response-empty">
            <span className="micro">Measured Output</span>
            <p>
              Real inference responses from {selectedProvider.name} appear here. No mocked
              completions or synthetic latency.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
