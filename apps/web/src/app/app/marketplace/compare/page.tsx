import Link from "next/link";
import { ExternalLink, Play, Workflow } from "lucide-react";
import { ProviderLogoMark } from "@/components/provider-logo-mark";
import { getMarketplaceSnapshot } from "@/lib/marketplace/ingest";

export const dynamic = "force-dynamic";

function formatContext(tokens: number | null): string {
  if (tokens === null || tokens <= 0) return "Unavailable";
  if (tokens >= 1_000_000) {
    const m = tokens / 1_000_000;
    return `${Number.isInteger(m) ? m : m.toFixed(1)}M`;
  }
  return `${Math.round(tokens / 1_024)}K`;
}

function formatPrice(usd: number | null): string {
  if (usd === null) return "Unavailable";
  if (usd === 0) return "$0.00";
  if (usd < 0.01) return `$${usd.toFixed(4)}`;
  return `$${usd.toFixed(2)}`;
}

export default async function ModelComparePage({
  searchParams,
}: {
  searchParams: Promise<{ models?: string }>;
}) {
  const { models: modelsQuery } = await searchParams;
  const snapshot = await getMarketplaceSnapshot();
  const providerLookup = new Map(snapshot.providers.map((p) => [p.providerId, p]));

  const requestedUids = (modelsQuery ?? "")
    .split(",")
    .map((s) => decodeURIComponent(s.trim()))
    .filter(Boolean);

  const selectedModels =
    requestedUids.length > 0
      ? snapshot.models.filter(
          (m) =>
            requestedUids.includes(m.uid) ||
            requestedUids.includes(m.modelId) ||
            requestedUids.includes(m.canonicalModelId),
        )
      : snapshot.models.slice(0, 18);

  const rows = selectedModels.length > 0 ? selectedModels : snapshot.models.slice(0, 18);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div className="pa-page-head" style={{ marginBottom: 0 }}>
        <div>
          <span className="pa-kicker">Marketplace · Comparison Matrix</span>
          <h1>Model Matrix</h1>
          <p className="pa-page-sub">
            Side-by-side matrix separating provider-published context windows and per-token pricing
            from Pactline-measured gateway latency. Unknown upstream fields remain marked{" "}
            <span className="mono">Unavailable</span>.
          </p>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link href="/app/workspace/smart-inference-route" className="pa-btn accent">
            Run Live Parallel Compare →
          </Link>
          <Link href="/app/marketplace" className="pa-btn">
            Back to Marketplace
          </Link>
        </div>
      </div>

      <div className="pa-table-wrap">
        <table className="pa-table">
          <thead>
            <tr>
              <th>Model</th>
              <th>Provider</th>
              <th>Context</th>
              <th>Published In / Out (1M)</th>
              <th>Pactline Measured</th>
              <th>Verification</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((model) => {
              const pInfo = providerLookup.get(model.providerId);
              return (
                <tr key={model.uid}>
                  <td>
                    <Link
                      href={`/app/marketplace/models/${encodeURIComponent(model.uid)}`}
                      className="mono"
                      style={{ fontWeight: 600, color: "var(--pa-fg)" }}
                    >
                      {model.displayName}
                    </Link>
                    <div className="mono small" style={{ color: "var(--pa-mute)" }}>
                      {model.canonicalModelId}
                    </div>
                  </td>
                  <td>
                    <Link
                      href={`/app/marketplace/providers/${encodeURIComponent(model.providerId)}`}
                      style={{ display: "inline-flex", alignItems: "center", gap: 8 }}
                    >
                      <ProviderLogoMark
                        providerId={model.providerId}
                        providerName={model.providerName}
                        logoSrc={pInfo?.logoSrc}
                        frameTone={pInfo?.frameTone}
                        size="sm"
                      />
                      <span>{model.providerName}</span>
                    </Link>
                  </td>
                  <td className="pa-num">{formatContext(model.contextWindow)}</td>
                  <td className="pa-num">
                    {model.pricing.inputPerMillionUsd === null &&
                    model.pricing.outputPerMillionUsd === null
                      ? "Unavailable"
                      : `${formatPrice(model.pricing.inputPerMillionUsd)} / ${formatPrice(model.pricing.outputPerMillionUsd)}`}
                  </td>
                  <td className="pa-num">
                    {model.executableInGateway
                      ? model.pactlineMeasured.probeLatencyMs !== null
                        ? `Probe ${model.pactlineMeasured.probeLatencyMs} ms`
                        : model.pactlineMeasured.gatewayConfigured
                          ? "Ready"
                          : "Key required"
                      : "Not measured on Pactline"}
                  </td>
                  <td>
                    <span
                      className={`pa-badge ${
                        model.verificationStatus === "gateway_verified"
                          ? "ok"
                          : model.verificationStatus === "verified_api"
                            ? "accent"
                            : "warn"
                      }`}
                    >
                      {model.verificationStatus}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: "flex", gap: 6 }}>
                      {model.executableInGateway && model.gatewayProviderId ? (
                        <>
                          <Link
                            href={`/app/playground?provider=${encodeURIComponent(model.gatewayProviderId)}&model=${encodeURIComponent(model.gatewayModelId ?? model.modelId)}`}
                            className="pa-btn small primary"
                          >
                            <Play size={11} />
                            Test
                          </Link>
                          <Link
                            href={`/app/workspace?provider=${encodeURIComponent(model.gatewayProviderId)}&model=${encodeURIComponent(model.gatewayModelId ?? model.modelId)}`}
                            className="pa-btn small"
                          >
                            <Workflow size={11} />
                          </Link>
                        </>
                      ) : (
                        <a
                          href={model.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="pa-btn small"
                        >
                          Source <ExternalLink size={11} />
                        </a>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
