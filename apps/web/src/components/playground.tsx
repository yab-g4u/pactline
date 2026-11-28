"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { appendActivity, useActivity } from "@/lib/activity";
import {
  formatUsd,
  type ProviderId,
  type ProviderView,
  type TokenUsage,
} from "@/lib/catalog";
import { formatRelative, formatTime } from "@/lib/format";
import { evaluateGuarantee, type GatewaySample } from "@/lib/guarantees";
import { useGuaranteeTerms } from "@/lib/guarantee-store";
import { probeLabel, probeTone } from "@/lib/probe-status";
import { useWorkspaceSession } from "@/components/session-context";
import { InlineAlert, PageHeader } from "@/components/ui";

interface InferenceResult {
  providerId: ProviderId;
  providerName: string;
  providerKind: "local" | "cloud";
  modelId: string;
  upstreamModel: string;
  text: string;
  usage: TokenUsage | null;
  latencyMs: number;
  receivedAt: string;
  upstreamId: string | null;
  cost: { inputUsd: number; outputUsd: number; totalUsd: number } | null;
  evidence: string;
}

const PROMPTS = [
  "Explain in two sentences why measurable service guarantees matter for AI inference.",
  "Write a short release note for a developer tool that adds a unified inference gateway.",
  "Summarise the trade-offs between local and hosted inference for a startup.",
];

export function Playground({
  providers,
  checkedAt,
  initialProviderId,
  initialModelId,
}: {
  providers: ProviderView[];
  checkedAt: string;
  initialProviderId: string;
  initialModelId: string;
}) {
  const { scope } = useWorkspaceSession();
  const events = useActivity(scope);
  const { terms } = useGuaranteeTerms(scope);

  const [providerId, setProviderId] = useState(initialProviderId);
  const [modelId, setModelId] = useState(initialModelId);
  const [prompt, setPrompt] = useState(PROMPTS[0]);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<InferenceResult | null>(null);
  const [error, setError] = useState<{ message: string; code?: string } | null>(null);

  const provider =
    providers.find((item) => item.id === providerId) ?? providers[0];
  const model = provider?.models.find((item) => item.id === modelId) ?? provider?.models[0];

  const samples = useMemo<GatewaySample[]>(
    () =>
      events
        .filter(
          (event) => event.kind === "inference" && event.providerId === provider?.id,
        )
        .slice(0, 20)
        .map((event) => ({
          latencyMs: event.latencyMs ?? 0,
          ok: event.status === "success",
          at: event.at,
        })),
    [events, provider?.id],
  );
  const guarantee = useMemo(
    () => evaluateGuarantee(samples, terms),
    [samples, terms],
  );
  const providerSamples = events.filter(
    (event) => event.kind === "inference" && event.providerId === provider?.id,
  );

  function chooseProvider(nextId: string) {
    const next = providers.find((item) => item.id === nextId);
    if (!next) return;
    setProviderId(next.id);
    setModelId(next.models[0]?.id ?? "");
    setResult(null);
    setError(null);
  }

  function chooseModel(nextId: string) {
    setModelId(nextId);
    setResult(null);
    setError(null);
  }

  async function run() {
    if (!provider || !model || running) return;
    if (prompt.trim().length === 0) {
      setError({ message: "Enter a prompt before sending a request." });
      return;
    }

    setRunning(true);
    setError(null);
    setResult(null);
    const startedAt = performance.now();
    try {
      const response = await fetch("/api/inference", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          providerId: provider.id,
          modelId: model.id,
          prompt,
        }),
      });
      const body = (await response.json()) as Partial<InferenceResult> & {
        error?: string;
        code?: string;
        latencyMs?: number;
      };
      const latencyMs = body.latencyMs ?? Math.round(performance.now() - startedAt);

      if (!response.ok || !body.text) {
        const message = body.error ?? "Inference request failed.";
        appendActivity(scope, {
          kind: "inference",
          status: "failure",
          providerId: provider.id,
          providerName: provider.name,
          modelId: model.id,
          latencyMs,
          detail: message,
        });
        setError({ message, code: body.code });
        return;
      }

      const next = body as InferenceResult;
      setResult(next);
      appendActivity(scope, {
        kind: "inference",
        status: "success",
        providerId: provider.id,
        providerName: provider.name,
        modelId: model.id,
        latencyMs: next.latencyMs,
        tokens: next.usage?.totalTokens,
        costUsd: next.cost?.totalUsd,
        detail: next.text.slice(0, 140),
      });
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause);
      appendActivity(scope, {
        kind: "inference",
        status: "failure",
        providerId: provider.id,
        providerName: provider.name,
        modelId: model.id,
        latencyMs: Math.round(performance.now() - startedAt),
        detail: message,
      });
      setError({ message });
    } finally {
      setRunning(false);
    }
  }

  if (!provider || !model) {
    return (
      <div className="page">
        <PageHeader title="Playground" />
        <InlineAlert tone="error" title="No provider available">
          The catalog is empty. Check the server configuration and reload.
        </InlineAlert>
      </div>
    );
  }

  const guaranteeTone =
    guarantee.status === "eligible"
      ? "ok"
      : guarantee.status === "within-terms"
        ? "muted"
        : "warn";
  const guaranteeLabel =
    guarantee.status === "eligible"
      ? "Waiver eligible"
      : guarantee.status === "within-terms"
        ? "Within terms"
        : "Collecting evidence";

  return (
    <div className="page">
      <PageHeader
        eyebrow="Test"
        title="Playground"
        description="Send a real prompt through the gateway. The response, token usage, and latency come from the selected provider — nothing is simulated."
        actions={
          <span className="probe-stamp">Evidence probed {formatRelative(checkedAt)}</span>
        }
      />

      <div className="playground-grid">
        <div className="playground-main">
          <section className="card">
            <div className="card-head">
              <div>
                <span className="micro">Request</span>
                <h2>Compose and send</h2>
              </div>
              <span className="tag tag-ok">Real inference</span>
            </div>

            <div className="field-grid">
              <label className="select-field">
                <span className="micro">Provider</span>
                <select
                  value={provider.id}
                  disabled={running}
                  onChange={(event) => chooseProvider(event.target.value)}
                >
                  {providers.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                      {item.probe.configured ? "" : " · key required"}
                    </option>
                  ))}
                </select>
              </label>
              <label className="select-field">
                <span className="micro">Model</span>
                <select
                  value={model.id}
                  disabled={running}
                  onChange={(event) => chooseModel(event.target.value)}
                >
                  {provider.models.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="prompt-field">
              <span className="micro">Prompt</span>
              <textarea
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
                rows={5}
                maxLength={4000}
                disabled={running}
                placeholder="Ask the selected model something."
              />
            </label>

            <div className="prompt-presets">
              {PROMPTS.map((preset, index) => (
                <button
                  key={preset}
                  type="button"
                  className="preset"
                  onClick={() => setPrompt(preset)}
                  disabled={running}
                >
                  Example {index + 1}
                </button>
              ))}
              <span className="prompt-count">{prompt.length} / 4000</span>
            </div>

            <div className="form-actions">
              <button
                className="btn btn-primary"
                type="button"
                onClick={run}
                disabled={running || prompt.trim().length === 0}
              >
                {running ? "Waiting for provider…" : "Send inference request"}
              </button>
              <Link
                className="btn btn-ghost"
                href={`/app/marketplace/${provider.id}`}
              >
                Provider profile
              </Link>
            </div>

            {error ? (
              <InlineAlert tone="error" title="Request failed">
                {error.message}
                {error.code === "provider_rate_limited" ? (
                  <p className="alert-hint">
                    This provider is rate-limited on its free tier. Wait and retry, or
                    switch to the local runtime or LLM7.
                  </p>
                ) : null}
                {error.code === "local_runtime_unreachable" ? (
                  <p className="alert-hint">
                    Start Ollama on the host running Pactline, then send the request
                    again.
                  </p>
                ) : null}
                {error.code === "provider_unconfigured" ? (
                  <p className="alert-hint">
                    Add the provider&apos;s server-side key to the environment and
                    restart the web app.
                  </p>
                ) : null}
                <div className="alert-actions">
                  {provider.id !== "local" ? (
                    <button
                      className="btn btn-ghost btn-xs"
                      type="button"
                      onClick={() => chooseProvider("local")}
                    >
                      Switch to local
                    </button>
                  ) : null}
                  {provider.id !== "llm7" ? (
                    <button
                      className="btn btn-ghost btn-xs"
                      type="button"
                      onClick={() => chooseProvider("llm7")}
                    >
                      Switch to LLM7
                    </button>
                  ) : null}
                </div>
              </InlineAlert>
            ) : null}
          </section>

          <section className="card response-card">
            <div className="card-head">
              <div>
                <span className="micro">Response</span>
                <h2>{result ? "Measured output" : "Waiting for a request"}</h2>
              </div>
              {result ? (
                <span className="tag tag-ok">Measured</span>
              ) : (
                <span className="tag tag-muted">No data</span>
              )}
            </div>

            {result ? (
              <>
                <div className="response-meta">
                  <span>
                    {result.providerName} · {result.upstreamModel}
                  </span>
                  <span className="mono">{formatTime(result.receivedAt)}</span>
                </div>
                <p className="response-text">{result.text}</p>
                <div className="metric-grid">
                  <div>
                    <span className="micro">Latency</span>
                    <strong>{result.latencyMs} ms</strong>
                    <span>Measured</span>
                  </div>
                  <div>
                    <span className="micro">Tokens</span>
                    <strong>{result.usage ? result.usage.totalTokens : "Not reported"}</strong>
                    <span>
                      {result.usage
                        ? `${result.usage.promptTokens} in · ${result.usage.completionTokens} out`
                        : "Provider omitted usage"}
                    </span>
                  </div>
                  <div>
                    <span className="micro">Estimated cost</span>
                    <strong>{result.cost ? formatUsd(result.cost.totalUsd) : "Unavailable"}</strong>
                    <span>{result.cost ? "Catalog prices" : "Requires reported token usage"}</span>
                  </div>
                  <div>
                    <span className="micro">Evidence</span>
                    <strong className="capitalize">{result.evidence}</strong>
                    <span>{result.upstreamId ? "Upstream id recorded" : "No upstream id"}</span>
                  </div>
                </div>
              </>
            ) : (
              <div className="response-empty">
                <p>
                  A real response from {provider.name} will appear here with measured
                  latency, token usage, and a catalog-based cost estimate.
                </p>
                <span className="micro">
                  No canned output · no fabricated metrics
                </span>
              </div>
            )}
          </section>
        </div>

        <aside className="playground-side">
          <section className="card">
            <div className="card-head">
              <div>
                <span className="micro">Selected provider</span>
                <h2>{provider.name}</h2>
              </div>
              <span className={`status status-${probeTone(provider.probe)}`}>
                <i />
                {probeLabel(provider.probe)}
              </span>
            </div>
            <div className="kv-list">
              <div>
                <span>Runtime</span>
                <strong>{provider.kind === "local" ? "Local" : "Cloud"}</strong>
              </div>
              <div>
                <span>Probe latency</span>
                <strong>
                  {provider.probe.latencyMs === null
                    ? "—"
                    : `${provider.probe.latencyMs} ms`}
                </strong>
              </div>
              <div>
                <span>Input / 1M</span>
                <strong>
                  {model.inputPerMillionUsd === 0
                    ? "Free"
                    : `$${model.inputPerMillionUsd.toFixed(2)}`}
                </strong>
              </div>
              <div>
                <span>Output / 1M</span>
                <strong>
                  {model.outputPerMillionUsd === 0
                    ? "Free"
                    : `$${model.outputPerMillionUsd.toFixed(2)}`}
                </strong>
              </div>
            </div>
            <p className="fine-print">
              Inference is off-chain and separate from USDC settlement. The cost
              estimate uses catalog prices and measured tokens.
            </p>
          </section>

          <section className="card">
            <div className="card-head">
              <div>
                <span className="micro">Service guarantee</span>
                <h2>Measured samples</h2>
              </div>
              <span className={`tag tag-${guaranteeTone}`}>{guaranteeLabel}</span>
            </div>
            <div className="metric-row">
              <div>
                <span className="micro">Samples</span>
                <strong>{guarantee.sampleCount}</strong>
              </div>
              <div>
                <span className="micro">Success</span>
                <strong>
                  {guarantee.sampleCount === 0
                    ? "—"
                    : `${(guarantee.successRate * 100).toFixed(1)}%`}
                </strong>
              </div>
              <div>
                <span className="micro">p95</span>
                <strong>
                  {guarantee.p95LatencyMs === null ? "—" : `${guarantee.p95LatencyMs} ms`}
                </strong>
              </div>
            </div>
            <p className="card-note">
              {guarantee.status === "insufficient-evidence"
                ? `${terms.minSamples - guarantee.sampleCount} more sample(s) needed before the policy can decide.`
                : guarantee.status === "eligible"
                  ? guarantee.reasons.join(". ")
                  : "The measured samples are inside the current policy."}
            </p>
            <Link className="text-link" href="/app/payments">
              Configure terms →
            </Link>
          </section>

          <section className="card">
            <div className="card-head">
              <div>
                <span className="micro">This session</span>
                <h2>Recent samples</h2>
              </div>
              <span className="mono">{providerSamples.length}</span>
            </div>
            {providerSamples.length === 0 ? (
              <p className="card-note">
                No samples for this provider yet. Each request adds one measured
                outcome.
              </p>
            ) : (
              <div className="sample-list">
                {providerSamples.slice(0, 5).map((sample) => (
                  <div className="sample-row" key={sample.id}>
                    <span
                      className={`dot ${
                        sample.status === "success" ? "dot-ok" : "dot-bad"
                      }`}
                    />
                    <span className="mono">{sample.latencyMs ?? 0} ms</span>
                    <span>{sample.status === "success" ? "success" : "failure"}</span>
                    <span className="mono small">{formatTime(sample.at)}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
