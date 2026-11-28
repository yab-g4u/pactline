import Link from "next/link";
import { notFound } from "next/navigation";
import { formatLatency, getProvider } from "@/lib/catalog";
import { getProviderSnapshots } from "@/lib/provider-probe";

export const dynamic = "force-dynamic";

export default async function ProviderDetailPage({
  params,
}: {
  params: Promise<{ providerId: string }>;
}) {
  const { providerId } = await params;
  const provider = getProvider(decodeURIComponent(providerId));
  if (!provider) {
    notFound();
  }

  const { snapshots } = await getProviderSnapshots(false);
  const snapshot = snapshots.find((s) => s.provider.id === provider.id);

  return (
    <div>
      <div className="pa-page-head">
        <div>
          <span className="pa-kicker">Marketplace · Provider</span>
          <h1>{provider.name}</h1>
          <p className="pa-page-sub">{provider.description}</p>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link href="/app/marketplace" className="pa-btn">
            ← Marketplace
          </Link>
          <Link href={`/app/playground?provider=${encodeURIComponent(provider.id)}`} className="pa-btn primary">
            Test in Playground →
          </Link>
        </div>
      </div>

      <div className="pa-grid-2">
        <div className="pa-card">
          <span className="micro">Endpoint &amp; Probe Telemetry</span>
          <div className="data-list" style={{ marginTop: 4 }}>
            <div>
              <span>Inference URL</span>
              <span className="mono small">{provider.inferenceEndpoint}</span>
            </div>
            <div>
              <span>Models URL</span>
              <span className="mono small">{provider.modelsEndpoint}</span>
            </div>
            <div>
              <span>Configuration</span>
              <span className="mono small">
                {snapshot?.probe.configured ? "Configured" : `${provider.envKey} missing`}
              </span>
            </div>
            <div>
              <span>Measured Latency</span>
              <span className="pa-num small">
                {formatLatency(snapshot?.probe.latencyMs ?? null)}
              </span>
            </div>
          </div>
          {snapshot?.probe.error ? (
            <div className="inline-error">{snapshot.probe.error}</div>
          ) : null}
        </div>

        <div className="pa-card">
          <span className="micro">Catalog Models ({provider.models.length})</span>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {provider.models.map((model) => (
              <Link
                key={model.id}
                href={`/app/marketplace/models/${encodeURIComponent(model.id)}`}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "10px 12px",
                  borderRadius: 5,
                  border: "1px solid var(--pa-line)",
                  background: "var(--pa-surface-2)",
                }}
              >
                <span className="mono" style={{ fontWeight: 500, color: "var(--pa-fg)" }}>
                  {model.label}
                </span>
                <span className="pa-num small" style={{ color: "var(--pa-t2)" }}>
                  ${model.inputPerMillionUsd.toFixed(2)} / ${model.outputPerMillionUsd.toFixed(2)} per 1M →
                </span>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
