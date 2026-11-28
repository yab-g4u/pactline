import Link from "next/link";
import { notFound } from "next/navigation";
import { PROVIDERS } from "@/lib/catalog";
import { isProviderConfigured } from "@/lib/provider-probe";

export const dynamic = "force-dynamic";

export default async function ModelDetailPage({
  params,
}: {
  params: Promise<{ modelId: string }>;
}) {
  const { modelId } = await params;
  const decoded = decodeURIComponent(modelId);

  const match = PROVIDERS.flatMap((provider) =>
    provider.models.map((model) => ({ provider, model })),
  ).find((entry) => entry.model.id === decoded);

  if (!match) {
    notFound();
  }

  const { provider, model } = match;
  const configured = isProviderConfigured(provider);

  return (
    <div>
      <div className="pa-page-head">
        <div>
          <span className="pa-kicker">Marketplace · Model</span>
          <h1>{model.label}</h1>
          <p className="pa-page-sub">
            Served via {provider.name}. Catalog pricing is listed per 1M tokens.
          </p>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link href="/app/marketplace" className="pa-btn">
            ← Marketplace
          </Link>
          <Link
            href={`/app/playground?provider=${encodeURIComponent(provider.id)}&model=${encodeURIComponent(model.id)}`}
            className="pa-btn"
          >
            Test in Playground →
          </Link>
          <Link
            href={`/app/workspace?provider=${encodeURIComponent(provider.id)}&model=${encodeURIComponent(model.id)}`}
            className="pa-btn primary"
          >
            Use in Visual Workspace →
          </Link>
        </div>
      </div>

      <div className="pa-grid-3">
        <div className="pa-card">
          <span className="micro">Provider</span>
          <div className="pa-stat-value" style={{ fontSize: 22 }}>
            {provider.name}
          </div>
          <Link
            href={`/app/marketplace/providers/${encodeURIComponent(provider.id)}`}
            className="mono small"
            style={{ color: "var(--pa-ac)" }}
          >
            Inspect provider →
          </Link>
        </div>

        <div className="pa-card">
          <span className="micro">Catalog Input / Output (1M)</span>
          <div className="pa-stat-value" style={{ fontSize: 22 }}>
            ${model.inputPerMillionUsd.toFixed(2)} / ${model.outputPerMillionUsd.toFixed(2)}
          </div>
          <span className="mono small" style={{ color: "var(--pa-mute)" }}>
            Source: provider catalog
          </span>
        </div>

        <div className="pa-card">
          <span className="micro">Server Configuration</span>
          <div className="pa-stat-value" style={{ fontSize: 22 }}>
            {configured ? "Ready" : "Key required"}
          </div>
          <span className="mono small" style={{ color: "var(--pa-mute)" }}>
            {provider.keyless ? "Keyless endpoint" : provider.envKey}
          </span>
        </div>
      </div>
    </div>
  );
}
