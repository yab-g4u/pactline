import Link from "next/link";
import { PactlineConsole } from "@/components/pactline-console";
import { PublicShell } from "@/components/public-shell";

const HERO_FACTS = [
  ["Providers", "3"],
  ["Models", "5"],
  ["Inference", "Real"],
  ["Settlement", "USDC"],
] as const;

export default function Home() {
  return (
    <PublicShell>
      <section className="hero">
        <div className="hero-copy">
          <span className="eyebrow">
            <i />
            Trust and settlement for AI inference
          </span>
          <h1>
            The trust and settlement layer
            <span> for the AI economy.</span>
          </h1>
          <p className="hero-sub">
            Discover AI providers, orchestrate parallel inference routes in the
            visual workspace, inspect measured evidence, and settle in USDC on
            Solana. Catalog data and live measurements are always labeled separately.
          </p>
          <div className="hero-actions">
            <Link className="button primary" href="/app/workspace/smart-inference-route" prefetch={false}>
              Open Visual Workspace →
            </Link>
            <Link className="button ghost" href="/how-it-works">
              How it works
            </Link>
          </div>
          <div className="hero-facts">
            {HERO_FACTS.map(([label, value]) => (
              <div key={label}>
                <strong>{value}</strong>
                <span>{label}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="hero-panel">
          <div className="hero-panel-head">
            <span className="micro">Gateway contract</span>
            <span className="tag devnet">Solana devnet</span>
          </div>
          <pre className="hero-code">
{`POST /api/inference
{
  "providerId": "pollinations",
  "modelId": "openai-fast",
  "prompt": "…"
}`}
          </pre>
          <div className="hero-panel-rows">
            <div>
              <span>Inference</span>
              <strong>Off-chain, provider API</strong>
            </div>
            <div>
              <span>Evidence</span>
              <strong>Measured in this session</strong>
            </div>
            <div>
              <span>Settlement</span>
              <strong>USDC transfer, verified</strong>
            </div>
          </div>
          <p className="hero-panel-note">
            No fabricated responses. No synthetic metrics. No placeholder
            transactions.
          </p>
        </div>
      </section>

      <PactlineConsole />
    </PublicShell>
  );
}
