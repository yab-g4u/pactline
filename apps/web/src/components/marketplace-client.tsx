"use client";

import Link from "next/link";
import { useState } from "react";
import { RefreshCw } from "lucide-react";
import {
  formatLatency,
  type ProviderSnapshot,
} from "@/lib/catalog";

function statusTone(status: string): string {
  if (status === "ok") return "ok";
  if (status === "degraded") return "warn";
  if (status === "error") return "bad";
  return "muted";
}

function statusLabel(snapshot: ProviderSnapshot): string {
  const { probe } = snapshot;
  if (probe.status === "ok") return "Available";
  if (probe.status === "degraded") return "Degraded";
  if (probe.status === "error") return "Unreachable";
  return probe.configured ? "Checking" : "Key required";
}

export function MarketplaceClient({
  initialSnapshots,
  initialCheckedAt,
}: {
  initialSnapshots: ProviderSnapshot[];
  initialCheckedAt: string;
}) {
  const [snapshots, setSnapshots] = useState<ProviderSnapshot[]>(initialSnapshots);
  const [checkedAt, setCheckedAt] = useState(initialCheckedAt);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/providers?refresh=1");
      const data = (await res.json()) as {
        checkedAt?: string;
        providers?: Array<
          ProviderSnapshot["provider"] & { probe: ProviderSnapshot["probe"] }
        >;
      };
      if (!res.ok || !Array.isArray(data.providers)) {
        throw new Error("Live probe failed");
      }
      setSnapshots(
        data.providers.map((item) => ({
          provider: item,
          probe: item.probe,
        })),
      );
      setCheckedAt(data.checkedAt ?? new Date().toISOString());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="pa-page-head">
        <div>
          <span className="kicker">Platform · Marketplace</span>
          <h1>Providers & Models</h1>
          <p className="pa-page-sub">
            Discover configured inference providers, inspect catalog rates, and probe live
            endpoint availability. Catalog rates and measured probe latencies are strictly
            separated.
          </p>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <Link href="/app/marketplace/compare" className="pa-btn">
            Compare Models
          </Link>
          <button type="button" className="pa-btn primary" onClick={refresh} disabled={busy}>
            <RefreshCw size={13} className={busy ? "pw-spinner" : undefined} />
            {busy ? "Probing…" : "Run Live Probe"}
          </button>
        </div>
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, flexWrap: "wrap", gap: 8 }}>
        <span className="micro">
          Last probed {new Date(checkedAt).toISOString().slice(11, 19)} UTC
        </span>
        {error ? <span className="mono small" style={{ color: "var(--bad)" }}>{error}</span> : null}
      </div>

      <div className="pa-grid-3">
        {snapshots.map(({ provider, probe }) => (
          <article key={provider.id} className="pa-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
              <div>
                <h2 style={{ fontSize: 19, fontWeight: 600 }}>{provider.name}</h2>
                <p style={{ marginTop: 4, fontSize: 13, color: "var(--muted)" }}>
                  {provider.description}
                </p>
              </div>
              <span className={`tag ${statusTone(probe.status)}`}>
                {statusLabel({ provider, probe })}
              </span>
            </div>

            <div className="data-list" style={{ marginTop: 4 }}>
              <div>
                <span>Measured Latency</span>
                <span className="mono small">{formatLatency(probe.latencyMs)}</span>
              </div>
              <div>
                <span>Auth Mode</span>
                <span className="mono small">
                  {provider.keyless ? "Keyless" : provider.envKey ?? "Server key"}
                </span>
              </div>
              <div>
                <span>Models</span>
                <span className="mono small">{provider.models.length}</span>
              </div>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {provider.models.map((m) => (
                <Link
                  key={m.id}
                  href={`/app/marketplace/models/${encodeURIComponent(m.id)}`}
                  className="model-chip"
                >
                  {m.label}
                </Link>
              ))}
            </div>

            {probe.error ? (
              <p className="inline-error" style={{ marginTop: 0 }}>
                {probe.error}
              </p>
            ) : null}

            <div style={{ display: "flex", gap: 8, marginTop: "auto", paddingTop: 4 }}>
              <Link
                href={`/app/marketplace/providers/${encodeURIComponent(provider.id)}`}
                className="pa-btn primary"
                style={{ flex: 1 }}
              >
                Provider Details →
              </Link>
              <Link
                href={`/app/gateway/playground?provider=${encodeURIComponent(provider.id)}&model=${encodeURIComponent(provider.models[0]?.id ?? "")}`}
                className="pa-btn"
              >
                Playground
              </Link>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
