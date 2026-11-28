import Link from "next/link";
import { ProviderLogoMark } from "@/components/provider-logo-mark";
import { PublicShell } from "@/components/public-shell";
import { formatLatency, formatUsd } from "@/lib/catalog";
import { getMarketplaceSnapshot } from "@/lib/marketplace/ingest";
import { FEATURED_PROVIDER_IDS } from "@/lib/marketplace/logos";
import { getProviderSnapshots } from "@/lib/provider-probe";

export const dynamic = "force-dynamic";

function probeLabel(status: string, configured: boolean): { text: string; tone: string } {
  if (status === "ok") return { text: "Available", tone: "ok" };
  if (status === "degraded") return { text: "Degraded", tone: "warn" };
  if (status === "error") return { text: "Unreachable", tone: "bad" };
  return { text: configured ? "Checking" : "Key required", tone: "muted" };
}

export default async function PublicMarketplacePage() {
  const [{ checkedAt, snapshots }, catalog] = await Promise.all([
    getProviderSnapshots(false),
    getMarketplaceSnapshot(),
  ]);

  const featured = FEATURED_PROVIDER_IDS.map((id) =>
    catalog.providers.find((p) => p.providerId === id),
  ).filter((p): p is NonNullable<typeof p> => Boolean(p));

  return (
    <PublicShell>
      <div className="subpage-wrap">
        <div className="subpage-hero">
          <span className="kicker">Multi-Provider AI Model Marketplace</span>
          <h1>Discover AI models across {catalog.providers.length} providers with honest attribution.</h1>
          <p>
            Pactline aggregates structured model catalogs from OpenRouter, Hugging Face Inference
            Providers, and Pactline Gateway, separating provider-published rates from live
            measured latency.
          </p>
          <div className="hero-actions">
            <Link className="button primary" href="/app/marketplace" prefetch={false}>
              Open App Marketplace →
            </Link>
            <Link className="button ghost" href="/app/marketplace/compare" prefetch={false}>
              Compare Models ({catalog.totalAfterDedupe})
            </Link>
            <Link className="button ghost" href="/app/gateway/playground" prefetch={false}>
              Inference Playground
            </Link>
          </div>
        </div>

        {/* Indexed Providers Showcase with Official Logos */}
        <div style={{ marginBottom: 32 }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 10,
              marginBottom: 14,
            }}
          >
            <span className="micro">
              {catalog.totalAfterDedupe} Deduplicated Models · {catalog.providers.length} Indexed Providers
            </span>
            <span className="mono small" style={{ color: "var(--muted)" }}>
              Sources: {catalog.sources.filter((s) => s.status === "ok").map((s) => s.label).join(" · ")}
            </span>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(195px, 1fr))",
              gap: 12,
            }}
          >
            {featured.map((prov) => (
              <Link
                key={prov.providerId}
                href={`/app/marketplace/providers/${encodeURIComponent(prov.providerId)}`}
                prefetch={false}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                  padding: "11px 12px",
                  border: "1px solid var(--line-strong)",
                  background: "var(--paper-2)",
                }}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 9, minWidth: 0 }}>
                  <ProviderLogoMark
                    providerId={prov.providerId}
                    providerName={prov.providerName}
                    logoSrc={prov.logoSrc}
                    frameTone={prov.frameTone}
                    size="sm"
                  />
                  <span style={{ fontWeight: 500, fontSize: 13 }}>{prov.providerName}</span>
                </span>
                <span className="mono small" style={{ color: "var(--muted)" }}>
                  {prov.modelCount}
                </span>
              </Link>
            ))}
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
            Pactline Gateway Live Probes · Last checked{" "}
            {new Date(checkedAt).toISOString().slice(11, 19)} UTC
          </span>
          <Link className="micro" href="/docs/marketplace/provider-discovery" style={{ color: "var(--accent)" }}>
            How probes &amp; ingestion work →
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
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <ProviderLogoMark
                      providerId={provider.id}
                      providerName={provider.name}
                      size="md"
                    />
                    <div>
                      <span className="micro">{provider.keyless ? "Keyless" : provider.envKey ?? "Server key"}</span>
                      <h2 style={{ marginTop: 4 }}>{provider.name}</h2>
                    </div>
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
                    <span>Gateway Models</span>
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
