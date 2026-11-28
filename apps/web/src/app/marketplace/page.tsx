import Link from "next/link";
import { PublicShell } from "@/components/public-shell";
import { formatLatency, formatUsd } from "@/lib/catalog";
import { getProviderSnapshots } from "@/lib/provider-probe";

export const dynamic = "force-dynamic";

function probeLabel(status: string, configured: boolean): { text: string; tone: string } {
  if (status === "ok") return { text: "Available", tone: "ok" };
  if (status === "degraded") return { text: "Degraded", tone: "warn" };
  if (status === "error") return { text: "Unreachable", tone: "bad" };
  return { text: configured ? "Checking" : "Key required", tone: "muted" };
}

export default async function PublicMarketplacePage() {
  const { checkedAt, snapshots } = await getProviderSnapshots(false);

  return (
    <PublicShell>
      <div className="subpage-wrap">
        <div className="subpage-hero">
          <span className="kicker">Provider Marketplace</span>
          <h1>Compare inference providers by measured speed and catalog price.</h1>
          <p>
            Every provider card separates catalog token rates from live probe availability. Launch
            the authenticated workspace to compare models side by side, run direct inference, or
            settle fees in Solana devnet USDC.
          </p>
          <div className="hero-actions">
            <Link className="button primary" href="/app/marketplace" prefetch={false}>
              Open App Marketplace →
            </Link>
            <Link className="button ghost" href="/app/marketplace/compare" prefetch={false}>
              Compare Models
            </Link>
            <Link className="button ghost" href="/app/gateway/playground" prefetch={false}>
              Inference Playground
            </Link>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 12,
            marginBottom: 20,
          }}
        >
          <span className="micro">
            Last probed {new Date(checkedAt).toISOString().slice(11, 19)} UTC · {snapshots.length}{" "}
            providers indexed
          </span>
          <Link className="micro" href="/docs/marketplace/provider-discovery" style={{ color: "var(--accent)" }}>
            How probes work →
          </Link>
        </div>

        <div className="editorial-grid">
          {snapshots.map(({ provider, probe }) => {
            const badge = probeLabel(probe.status, probe.configured);
            return (
              <article key={provider.id} className="editorial-card">
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    gap: 10,
                  }}
                >
                  <div>
                    <span className="micro">{provider.keyless ? "Keyless" : provider.envKey ?? "Server key"}</span>
                    <h2 style={{ marginTop: 4 }}>{provider.name}</h2>
                  </div>
                  <span className={`tag ${badge.tone}`}>{badge.text}</span>
                </div>

                <p>{provider.description}</p>

                <div className="data-list">
                  <div>
                    <span>Measured Latency</span>
                    <span className="mono small">{formatLatency(probe.latencyMs)}</span>
                  </div>
                  <div>
                    <span>Models</span>
                    <span className="mono small">{provider.models.length}</span>
                  </div>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 4 }}>
                  {provider.models.map((model) => (
                    <div
                      key={model.id}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 8,
                        padding: "6px 8px",
                        border: "1px solid var(--line)",
                        background: "var(--paper)",
                      }}
                    >
                      <span className="mono small">{model.label}</span>
                      <span className="mono small" style={{ color: "var(--muted)" }}>
                        {formatUsd(model.inputPerMillionUsd)} in · {formatUsd(model.outputPerMillionUsd)} out
                      </span>
                    </div>
                  ))}
                </div>

                <div style={{ display: "flex", gap: 8, marginTop: "auto", paddingTop: 6 }}>
                  <Link
                    href={`/app/marketplace/providers/${encodeURIComponent(provider.id)}`}
                    prefetch={false}
                    className="button primary"
                    style={{ flex: 1, height: 34 }}
                  >
                    Inspect Provider →
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </PublicShell>
  );
}
