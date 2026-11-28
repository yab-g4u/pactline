import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, Play, Workflow } from "lucide-react";
import { ProviderLogoMark } from "@/components/provider-logo-mark";
import { getMarketplaceSnapshot } from "@/lib/marketplace/ingest";

export const dynamic = "force-dynamic";

function formatContext(tokens: number | null): string {
  if (tokens === null || tokens <= 0) return "Unavailable";
  return `${tokens.toLocaleString("en-US")} tokens`;
}

function formatPrice(usd: number | null): string {
  if (usd === null) return "Unavailable";
  if (usd === 0) return "$0.00 / 1M";
  if (usd < 0.01) return `$${usd.toFixed(4)} / 1M`;
  return `$${usd.toFixed(2)} / 1M`;
}

export default async function ModelDetailPage({
  params,
}: {
  params: Promise<{ modelId: string }>;
}) {
  const { modelId } = await params;
  const decoded = decodeURIComponent(modelId).toLowerCase();

  const snapshot = await getMarketplaceSnapshot();
  const model = snapshot.models.find(
    (entry) =>
      entry.uid.toLowerCase() === decoded ||
      entry.modelId.toLowerCase() === decoded ||
      entry.canonicalModelId.toLowerCase() === decoded,
  );

  if (!model) {
    notFound();
  }

  const pInfo = snapshot.providers.find((p) => p.providerId === model.providerId);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div className="pa-page-head" style={{ marginBottom: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <ProviderLogoMark
            providerId={model.providerId}
            providerName={model.providerName}
            logoSrc={pInfo?.logoSrc}
            frameTone={pInfo?.frameTone}
            size="lg"
          />
          <div>
            <span className="pa-kicker">
              Marketplace · {model.providerName} · {model.verificationStatus}
            </span>
            <h1>{model.displayName}</h1>
            <p className="pa-page-sub">
              {model.description ||
                `Canonical model ID ${model.uid}. Served via ${model.inferenceProviders.join(", ")}.`}
            </p>
          </div>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link href="/app/marketplace" className="pa-btn">
            ← Marketplace
          </Link>
          {model.executableInGateway && model.gatewayProviderId ? (
            <>
              <Link
                href={`/app/playground?provider=${encodeURIComponent(model.gatewayProviderId)}&model=${encodeURIComponent(model.gatewayModelId ?? model.modelId)}`}
                className="pa-btn"
              >
                <Play size={13} />
                Test in Playground
              </Link>
              <Link
                href={`/app/workspace?provider=${encodeURIComponent(model.gatewayProviderId)}&model=${encodeURIComponent(model.gatewayModelId ?? model.modelId)}`}
                className="pa-btn primary"
              >
                <Workflow size={13} />
                Use in Visual Workspace
              </Link>
            </>
          ) : (
            <a
              href={model.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="pa-btn primary"
            >
              View Upstream Model <ExternalLink size={13} />
            </a>
          )}
        </div>
      </div>

      <div className="pa-grid-2">
        <section className="pa-card">
          <span className="pa-kicker">Provider-Published Specifications</span>
          <div className="data-list" style={{ marginTop: 4 }}>
            <div>
              <span>Canonical Model ID</span>
              <span className="mono small">{model.uid}</span>
            </div>
            <div>
              <span>Provider</span>
              <Link
                href={`/app/marketplace/providers/${encodeURIComponent(model.providerId)}`}
                className="mono small"
                style={{ color: "var(--pa-ac)" }}
              >
                {model.providerName} →
              </Link>
            </div>
            <div>
              <span>Serving Infrastructure</span>
              <span className="mono small">{model.inferenceProviders.join(", ")}</span>
            </div>
            <div>
              <span>Tasks</span>
              <span className="mono small">
                {model.tasks.length > 0 ? model.tasks.join(" · ") : "Unavailable"}
              </span>
            </div>
            <div>
              <span>Modalities</span>
              <span className="mono small">
                {model.modalities.input.length > 0
                  ? `${model.modalities.input.join("+")} → ${model.modalities.output.join("+") || "text"}`
                  : "Unavailable"}
              </span>
            </div>
            <div>
              <span>Context Window</span>
              <span className="pa-num small">{formatContext(model.contextWindow)}</span>
            </div>
            <div>
              <span>Max Output Tokens</span>
              <span className="pa-num small">{formatContext(model.maxOutputTokens)}</span>
            </div>
            <div>
              <span>Published Input Rate</span>
              <span className="pa-num small">{formatPrice(model.pricing.inputPerMillionUsd)}</span>
            </div>
            <div>
              <span>Published Output Rate</span>
              <span className="pa-num small">{formatPrice(model.pricing.outputPerMillionUsd)}</span>
            </div>
          </div>
        </section>

        <section className="pa-card">
          <span className="pa-kicker" style={{ color: "var(--pa-ok)" }}>
            Pactline-Measured Performance
          </span>
          <div className="data-list" style={{ marginTop: 4 }}>
            <div>
              <span>Gateway Execution</span>
              <span className="mono small">
                {model.executableInGateway
                  ? model.pactlineMeasured.gatewayConfigured
                    ? "Executable & Configured"
                    : "Supported (Server key required)"
                  : "External catalog model (not routed through Pactline Gateway)"}
              </span>
            </div>
            <div>
              <span>Probe Status</span>
              <span className="mono small">{model.pactlineMeasured.probeStatus}</span>
            </div>
            <div>
              <span>Probe Latency</span>
              <span className="pa-num small">
                {model.pactlineMeasured.probeLatencyMs !== null
                  ? `${model.pactlineMeasured.probeLatencyMs} ms`
                  : "Not measured"}
              </span>
            </div>
            <div>
              <span>Measured Runs</span>
              <span className="pa-num small">{model.pactlineMeasured.sampleCount}</span>
            </div>
            <div>
              <span>Average Run Latency</span>
              <span className="pa-num small">
                {model.pactlineMeasured.avgLatencyMs !== null
                  ? `${model.pactlineMeasured.avgLatencyMs} ms`
                  : "Unavailable"}
              </span>
            </div>
            <div>
              <span>Avg Tokens / Run</span>
              <span className="pa-num small">
                {model.pactlineMeasured.avgTokensPerRun !== null
                  ? model.pactlineMeasured.avgTokensPerRun
                  : "Unavailable"}
              </span>
            </div>
          </div>
          {model.pactlineMeasured.probeError ? (
            <div className="inline-error">{model.pactlineMeasured.probeError}</div>
          ) : null}
        </section>
      </div>

      <section className="pa-card">
        <span className="micro">Source Attribution &amp; Retrieval Audit ({model.sources.length})</span>
        <div className="pa-table-wrap">
          <table className="pa-table">
            <thead>
              <tr>
                <th>Engine</th>
                <th>Verification</th>
                <th>Retrieved At</th>
                <th>Source URL</th>
              </tr>
            </thead>
            <tbody>
              {model.sources.map((src) => (
                <tr key={`${src.engine}-${src.url}`}>
                  <td className="mono">{src.engine}</td>
                  <td>
                    <span className="pa-badge">{src.verificationStatus}</span>
                  </td>
                  <td className="pa-num small">{src.retrievedAt}</td>
                  <td>
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noreferrer"
                      className="mono small"
                      style={{ color: "var(--pa-ac)", display: "inline-flex", alignItems: "center", gap: 4 }}
                    >
                      {src.url} <ExternalLink size={11} />
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
