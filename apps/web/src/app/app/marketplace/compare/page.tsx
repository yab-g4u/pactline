import Link from "next/link";
import { PROVIDERS } from "@/lib/catalog";
import { isProviderConfigured } from "@/lib/provider-probe";

export const dynamic = "force-dynamic";

export default function ModelComparePage() {
  const rows = PROVIDERS.flatMap((provider) =>
    provider.models.map((model) => ({
      provider,
      model,
      configured: isProviderConfigured(provider),
    })),
  );

  return (
    <div>
      <div className="pa-page-head">
        <div>
          <span className="kicker">Marketplace · Comparison</span>
          <h1>Model Matrix</h1>
          <p className="pa-page-sub">
            Compare catalog rates and server configuration across every registered model. To
            benchmark live latency and output quality side-by-side, run Smart Inference Route in
            the workspace.
          </p>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link href="/app/workspace/smart-inference-route" className="pa-btn accent">
            Run Live Parallel Compare →
          </Link>
          <Link href="/app/marketplace" className="pa-btn">
            Back to Providers
          </Link>
        </div>
      </div>

      <div className="table-wrap" style={{ marginTop: 0 }}>
        <table className="market-table">
          <thead>
            <tr>
              <th>Model</th>
              <th>Provider</th>
              <th>Input / 1M (Catalog)</th>
              <th>Output / 1M (Catalog)</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ provider, model, configured }) => (
              <tr key={`${provider.id}-${model.id}`} style={{ cursor: "default" }}>
                <td className="mono" style={{ fontWeight: 500 }}>
                  <Link href={`/app/marketplace/models/${encodeURIComponent(model.id)}`}>
                    {model.label}
                  </Link>
                </td>
                <td>
                  <Link href={`/app/marketplace/providers/${encodeURIComponent(provider.id)}`}>
                    {provider.name}
                  </Link>
                </td>
                <td className="mono">
                  {model.inputPerMillionUsd === 0
                    ? "Free tier"
                    : `$${model.inputPerMillionUsd.toFixed(2)}`}
                </td>
                <td className="mono">
                  {model.outputPerMillionUsd === 0
                    ? "Free tier"
                    : `$${model.outputPerMillionUsd.toFixed(2)}`}
                </td>
                <td>
                  <span className={`tag ${configured ? "ok" : "muted"}`}>
                    {configured ? "Configured" : "Key required"}
                  </span>
                </td>
                <td>
                  <Link
                    href={`/app/gateway/playground?provider=${encodeURIComponent(provider.id)}&model=${encodeURIComponent(model.id)}`}
                    className="mono small"
                    style={{ color: "var(--accent)" }}
                  >
                    Test →
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
