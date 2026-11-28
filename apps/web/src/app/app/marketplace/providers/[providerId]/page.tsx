import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, Play } from "lucide-react";
import { ProviderLogoMark } from "@/components/provider-logo-mark";
import { formatLatency, getProvider } from "@/lib/catalog";
import { getMarketplaceSnapshot, modelMatchesProvider } from "@/lib/marketplace/ingest";
import { getProviderSnapshots } from "@/lib/provider-probe";

export const dynamic = "force-dynamic";

function formatPrice(usd: number | null): string {
  if (usd === null) return "Unavailable";
  if (usd === 0) return "$0.00";
  if (usd < 0.01) return `$${usd.toFixed(4)}`;
  return `$${usd.toFixed(2)}`;
}

export default async function ProviderDetailPage({
  params,
}: {
  params: Promise<{ providerId: string }>;
}) {
  const { providerId } = await params;
  const decodedId = decodeURIComponent(providerId).toLowerCase();

  const snapshot = await getMarketplaceSnapshot();
  const providerSummary = snapshot.providers.find(
    (p) => p.providerId.toLowerCase() === decodedId,
  );
  const gatewayProvider = getProvider(decodedId);

  if (!providerSummary && !gatewayProvider) {
    notFound();
  }

  const providerModels = snapshot.models.filter((m) =>
    modelMatchesProvider(m, decodedId),
  );

  const { snapshots } = await getProviderSnapshots(false);
  const gatewaySnapshot = snapshots.find((s) => s.provider.id === decodedId);

  const displayName =
    providerSummary?.providerName ?? gatewayProvider?.name ?? decodedId;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div className="pa-page-head" style={{ marginBottom: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <ProviderLogoMark
            providerId={decodedId}
            providerName={displayName}
            logoSrc={providerSummary?.logoSrc}
            frameTone={providerSummary?.frameTone}
            size="lg"
          />
          <div>
            <span className="pa-kicker">Marketplace · Provider</span>
            <h1>{displayName}</h1>
            <p className="pa-page-sub">
              {gatewayProvider?.description ??
                `Multi-source catalog entries authored or served by ${displayName}.`}
            </p>
          </div>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link href="/app/marketplace" className="pa-btn">
            ← Marketplace
          </Link>
          {gatewayProvider ? (
            <Link
              href={`/app/playground?provider=${encodeURIComponent(gatewayProvider.id)}`}
              className="pa-btn primary"
            >
              <Play size={13} />
              Test in Playground
            </Link>
          ) : null}
        </div>
      </div>

      <div className="pa-grid-2">
        <div className="pa-card">
          <span className="micro">Gateway Status &amp; Discovery Scope</span>
          <div className="data-list" style={{ marginTop: 4 }}>
            <div>
              <span>Cataloged Models</span>
              <span className="pa-num small">{providerModels.length}</span>
            </div>
            <div>
              <span>Gateway Executable</span>
              <span className="pa-num small">
                {providerModels.filter((m) => m.executableInGateway).length}
              </span>
            </div>
            {gatewayProvider ? (
              <>
                <div>
                  <span>Inference Endpoint</span>
                  <span className="mono small">{gatewayProvider.inferenceEndpoint}</span>
                </div>
                <div>
                  <span>Configuration</span>
                  <span className="mono small">
                    {gatewaySnapshot?.probe.configured
                      ? "Configured"
                      : `${gatewayProvider.envKey} missing`}
                  </span>
                </div>
                <div>
                  <span>Measured Probe Latency</span>
                  <span className="pa-num small">
                    {formatLatency(gatewaySnapshot?.probe.latencyMs ?? null)}
                  </span>
                </div>
              </>
            ) : (
              <div>
                <span>Discovery Mode</span>
                <span className="mono small">
                  External API &amp; provider mapping (OpenRouter / Hugging Face)
                </span>
              </div>
            )}
          </div>
          {gatewaySnapshot?.probe.error ? (
            <div className="inline-error">{gatewaySnapshot.probe.error}</div>
          ) : null}
        </div>

        <div className="pa-card">
          <span className="micro">
            Models Authored or Served ({providerModels.length})
          </span>
          <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 420, overflowY: "auto" }}>
            {providerModels.slice(0, 30).map((model) => (
              <Link
                key={model.uid}
                href={`/app/marketplace/models/${encodeURIComponent(model.uid)}`}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 10,
                  padding: "9px 11px",
                  borderRadius: 5,
                  border: "1px solid var(--pa-line)",
                  background: "var(--pa-surface-2)",
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div className="mono" style={{ fontWeight: 500, color: "var(--pa-fg)", fontSize: 12.5 }}>
                    {model.displayName}
                  </div>
                  <div className="mono small" style={{ color: "var(--pa-mute)" }}>
                    {model.verificationStatus} · {model.sources.map((s) => s.engine).join("+")}
                  </div>
                </div>
                <span className="pa-num small" style={{ color: "var(--pa-t2)", whiteSpace: "nowrap" }}>
                  {model.pricing.inputPerMillionUsd === null &&
                  model.pricing.outputPerMillionUsd === null
                    ? "Price unavailable →"
                    : `${formatPrice(model.pricing.inputPerMillionUsd)} / ${formatPrice(model.pricing.outputPerMillionUsd)} →`}
                </span>
              </Link>
            ))}
            {providerModels.length === 0 ? (
              <p style={{ fontSize: 13, color: "var(--pa-mute)" }}>
                No models currently indexed for this provider.
              </p>
            ) : null}
            {providerModels.length > 30 ? (
              <Link
                href="/app/marketplace"
                className="mono small"
                style={{ color: "var(--pa-ac)", paddingTop: 4 }}
              >
                View all {providerModels.length} models in Marketplace →
              </Link>
            ) : null}
          </div>
          {gatewayProvider?.docsUrl ? (
            <a
              href={gatewayProvider.docsUrl}
              target="_blank"
              rel="noreferrer"
              className="mono small"
              style={{ color: "var(--pa-ac)", display: "inline-flex", alignItems: "center", gap: 4, marginTop: 4 }}
            >
              Official Docs <ExternalLink size={11} />
            </a>
          ) : null}
        </div>
      </div>
    </div>
  );
}
