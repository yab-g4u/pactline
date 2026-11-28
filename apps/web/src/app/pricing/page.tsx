import Link from "next/link";
import { PublicShell } from "@/components/public-shell";
import { DEFAULT_SETTLEMENT_FEE_USDC, PROVIDERS } from "@/lib/catalog";
import { DEFAULT_GUARANTEE } from "@/lib/guarantees";

export default function PricingPage() {
  const configuredFee = Number(
    process.env.PACTLINE_SETTLEMENT_FEE_USDC ?? DEFAULT_SETTLEMENT_FEE_USDC,
  );
  const feeUsdc = Number.isFinite(configuredFee) ? configuredFee : DEFAULT_SETTLEMENT_FEE_USDC;

  return (
    <PublicShell>
      <div className="subpage-wrap">
        <div className="subpage-hero">
          <span className="kicker">Transparent Economics</span>
          <h1>Catalog provider rates plus explicit USDC settlement.</h1>
          <p>
            Provider token rates are sourced directly from each provider&apos;s published catalog.
            Pactline settlement fees are fixed on Solana devnet and waived when measured SLA
            evidence triggers guarantee compensation.
          </p>
          <div className="hero-actions">
            <Link className="button primary" href="/app/settlement">
              Open Settlement Console →
            </Link>
            <Link className="button ghost" href="/app/marketplace/compare">
              Compare models
            </Link>
          </div>
        </div>

        <div className="editorial-grid-2" style={{ marginBottom: 32 }}>
          <div className="editorial-card">
            <span className="micro">Devnet Settlement Fee</span>
            <div className="settlement-amount">
              <strong>{feeUsdc.toFixed(2)}</strong>
              <span>USDC / settled request</span>
            </div>
            <p>
              Verified on Solana devnet via confirmed SPL token balance changes to the configured
              treasury address.
            </p>
          </div>

          <div className="editorial-card">
            <span className="micro">Service Guarantee Waiver</span>
            <div className="settlement-amount">
              <strong>{DEFAULT_GUARANTEE.maxP95LatencyMs} ms</strong>
              <span>p95 limit · {(DEFAULT_GUARANTEE.minSuccessRate * 100).toFixed(0)}% floor</span>
            </div>
            <p>
              Requires at least {DEFAULT_GUARANTEE.minSamples} measured samples in session. If p95
              latency or success rate breaches policy, settlement fees are waived.
            </p>
          </div>
        </div>

        <span className="kicker">Provider Catalog Rates (USD per 1M tokens)</span>
        <div className="table-wrap" style={{ marginTop: 14 }}>
          <table className="market-table">
            <thead>
              <tr>
                <th>Provider</th>
                <th>Model</th>
                <th>Input / 1M</th>
                <th>Output / 1M</th>
                <th>Auth Requirement</th>
                <th>Source</th>
              </tr>
            </thead>
            <tbody>
              {PROVIDERS.flatMap((provider) =>
                provider.models.map((model) => (
                  <tr key={`${provider.id}-${model.id}`} style={{ cursor: "default" }}>
                    <td style={{ fontWeight: 500 }}>{provider.name}</td>
                    <td className="mono">{model.label}</td>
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
                      <span className={`tag ${provider.keyless ? "ok" : "muted"}`}>
                        {provider.keyless ? "Keyless" : provider.envKey ?? "Server key"}
                      </span>
                    </td>
                    <td>
                      <a
                        href={provider.pricingSourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="mono small"
                        style={{ color: "var(--accent)", textDecoration: "underline" }}
                      >
                        Catalog ↗
                      </a>
                    </td>
                  </tr>
                )),
              )}
            </tbody>
          </table>
        </div>
      </div>
    </PublicShell>
  );
}
