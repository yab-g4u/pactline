"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useActivity } from "@/lib/activity";
import type { ProviderView } from "@/lib/catalog";
import { formatPricePerMillion } from "@/lib/catalog";
import { formatRelative, formatTime } from "@/lib/format";
import { evaluateGuarantee, type GatewaySample } from "@/lib/guarantees";
import { useGuaranteeTerms } from "@/lib/guarantee-store";
import { probeLabel, probeTone } from "@/lib/probe-status";
import { useWorkspaceSession } from "@/components/session-context";
import { InlineAlert, PageHeader } from "@/components/ui";

function ProbeChart({ provider }: { provider: ProviderView }) {
  const points = provider.probe.history.filter((point) => point.latencyMs !== null);
  if (points.length < 2) {
    return (
      <p className="card-note">
        {points.length === 0
          ? "No measured points yet. Refresh the evidence to add a probe."
          : "One measured point collected. Refresh again to build a latency history."}
      </p>
    );
  }
  const max = Math.max(...points.map((point) => point.latencyMs ?? 0), 1);
  return (
    <div className="probe-chart" aria-label="Measured probe latency history">
      {points.map((point) => (
        <span
          key={point.checkedAt}
          className={`probe-bar probe-bar-${point.status}`}
          style={{ height: `${Math.max(8, ((point.latencyMs ?? 0) / max) * 100)}%` }}
          title={`${point.latencyMs} ms · ${formatTime(point.checkedAt)}`}
        />
      ))}
    </div>
  );
}

export function ProviderProfile({
  provider: initialProvider,
  checkedAt,
}: {
  provider: ProviderView;
  checkedAt: string;
}) {
  const { scope } = useWorkspaceSession();
  const events = useActivity(scope);
  const { terms } = useGuaranteeTerms(scope);
  const [provider, setProvider] = useState(initialProvider);
  const [probedAt, setProbedAt] = useState(checkedAt);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const samples = useMemo<GatewaySample[]>(
    () =>
      events
        .filter(
          (event) =>
            event.kind === "inference" && event.providerId === provider.id,
        )
        .slice(0, 20)
        .map((event) => ({
          latencyMs: event.latencyMs ?? 0,
          ok: event.status === "success",
          at: event.at,
        })),
    [events, provider.id],
  );
  const guarantee = useMemo(
    () => evaluateGuarantee(samples, terms),
    [samples, terms],
  );

  async function refresh() {
    setRefreshing(true);
    setError(null);
    try {
      const response = await fetch("/api/providers?refresh=1", { cache: "no-store" });
      if (!response.ok) {
        throw new Error("Provider probe failed");
      }
      const body = (await response.json()) as {
        checkedAt?: string;
        providers?: ProviderView[];
      };
      const next = body.providers?.find((item) => item.id === provider.id);
      if (next) {
        setProvider(next);
        setProbedAt(body.checkedAt ?? new Date().toISOString());
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <div className="page">
      <div className="breadcrumb">
        <Link href="/app/marketplace">Marketplace</Link>
        <span>/</span>
        <span>{provider.name}</span>
      </div>

      <PageHeader
        eyebrow={provider.kind === "local" ? "Local runtime" : "Cloud provider"}
        title={provider.name}
        description={provider.description}
        actions={
          <>
            <button
              className="btn btn-ghost btn-sm"
              type="button"
              onClick={refresh}
              disabled={refreshing}
            >
              {refreshing ? "Probing…" : "Refresh evidence"}
            </button>
            <Link
              className="btn btn-primary btn-sm"
              href={`/app/gateway/playground?provider=${encodeURIComponent(provider.id)}&model=${encodeURIComponent(
                provider.models[0]?.id ?? "",
              )}`}
            >
              Test this provider
            </Link>
          </>
        }
      />

      {error ? <p className="inline-error">{error}</p> : null}

      <div className="detail-grid">
        <section className="card">
          <div className="card-head">
            <div>
              <span className="micro">Models and catalog pricing</span>
              <h2>Supported models</h2>
            </div>
            <span className="tag tag-muted">Catalog</span>
          </div>
          <div className="table-wrap flat">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Model</th>
                  <th>Input / 1M</th>
                  <th>Output / 1M</th>
                  <th>Cost basis</th>
                </tr>
              </thead>
              <tbody>
                {provider.models.map((model) => (
                  <tr key={model.id}>
                    <td>
                      <span className="mono">{model.id}</span>
                      <span className="cell-note">{model.label}</span>
                    </td>
                    <td className="mono">{formatPricePerMillion(model.inputPerMillionUsd)}</td>
                    <td className="mono">{formatPricePerMillion(model.outputPerMillionUsd)}</td>
                    <td>
                      <span className="tag tag-muted">
                        {model.inputPerMillionUsd === 0 && model.outputPerMillionUsd === 0
                          ? "No provider charge"
                          : "Catalog list price"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="card-foot">
            <a href={provider.pricingSourceUrl} target="_blank" rel="noreferrer">
              Verify pricing at source ↗
            </a>
            <a href={provider.docsUrl} target="_blank" rel="noreferrer">
              Provider documentation ↗
            </a>
          </div>
        </section>

        <section className="card">
          <div className="card-head">
            <div>
              <span className="micro">Availability</span>
              <h2>Measured evidence</h2>
            </div>
            <span className={`status status-${probeTone(provider.probe)}`}>
              <i />
              {probeLabel(provider.probe)}
            </span>
          </div>
          <div className="kv-list">
            <div>
              <span>Probe latency</span>
              <strong>
                {provider.probe.latencyMs === null
                  ? "Not measured"
                  : `${provider.probe.latencyMs} ms`}
              </strong>
            </div>
            <div>
              <span>Last probed</span>
              <strong>{formatRelative(provider.probe.checkedAt ?? probedAt)}</strong>
            </div>
            <div>
              <span>Evidence class</span>
              <strong>
                {provider.probe.measured ? "Measured live" : "Not measured"}
              </strong>
            </div>
            <div>
              <span>Authentication</span>
              <strong>
                {provider.keyless
                  ? "Keyless"
                  : provider.authEnvKey ?? provider.envKey ?? "Server key"}
              </strong>
            </div>
            <div>
              <span>Endpoint</span>
              <strong className="mono break">{provider.inferenceEndpoint}</strong>
            </div>
          </div>
          {provider.probe.error ? (
            <InlineAlert tone="warning" title="Probe result">
              {provider.probe.error}
            </InlineAlert>
          ) : null}
          <div className="probe-chart-wrap">
            <span className="micro">Latency history · measured</span>
            <ProbeChart provider={provider} />
          </div>
        </section>
      </div>

      <div className="detail-grid">
        <section className="card">
          <div className="card-head">
            <div>
              <span className="micro">Service guarantee</span>
              <h2>Policy evaluation</h2>
            </div>
            <span
              className={`tag tag-${
                guarantee.status === "eligible"
                  ? "ok"
                  : guarantee.status === "within-terms"
                    ? "muted"
                    : "warn"
              }`}
            >
              {guarantee.status === "eligible"
                ? "Waiver eligible"
                : guarantee.status === "within-terms"
                  ? "Within terms"
                  : "Collecting evidence"}
            </span>
          </div>
          <p className="card-note">
            Evaluated over {samples.length} of {terms.minSamples} required browser-local
            samples for this provider.
          </p>
          <div className="metric-row">
            <div>
              <span className="micro">Success</span>
              <strong>
                {guarantee.sampleCount === 0
                  ? "—"
                  : `${(guarantee.successRate * 100).toFixed(1)}%`}
              </strong>
            </div>
            <div>
              <span className="micro">p95 latency</span>
              <strong>
                {guarantee.p95LatencyMs === null
                  ? "—"
                  : `${guarantee.p95LatencyMs} ms`}
              </strong>
            </div>
            <div>
              <span className="micro">Sample floor</span>
              <strong>{terms.minSamples}</strong>
            </div>
          </div>
          {guarantee.reasons.length > 0 ? (
            <ul className="reason-list">
              {guarantee.reasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          ) : null}
          <p className="fine-print">
            Off-chain policy. A breach waives the settlement fee; it does not create
            an on-chain claim or move collateral.
          </p>
        </section>

        <section className="card">
          <div className="card-head">
            <div>
              <span className="micro">Provider notes</span>
              <h2>Before you integrate</h2>
            </div>
          </div>
          <ul className="note-list">
            <li>
              {provider.kind === "local"
                ? "This provider runs on the same host as the Pactline server. If Ollama stops, requests return a clear runtime-unreachable error."
                : "Cloud requests leave this machine and are subject to the provider's availability and rate limits."}
            </li>
            <li>
              {provider.keyless
                ? "No server key is required for the default tier. Rate limits may still apply."
                : `Set ${provider.authEnvKey ?? provider.envKey} on the server to enable this provider. The browser never sees the key.`}
            </li>
            <li>
              Inference and settlement are separate. A successful response can be
              inspected before any USDC step.
            </li>
            {provider.notes ? <li>{provider.notes}</li> : null}
          </ul>
          <div className="card-foot">
            <Link
              href={`/app/gateway/playground?provider=${encodeURIComponent(provider.id)}&model=${encodeURIComponent(
                provider.models[0]?.id ?? "",
              )}`}
            >
              Open playground →
            </Link>
            <Link href="/app/settlement">USDC settlement →</Link>
          </div>
        </section>
      </div>
    </div>
  );
}
