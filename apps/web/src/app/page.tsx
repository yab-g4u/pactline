import { BrandMark } from "@/components/brand-mark";
import { PactlineConsole } from "@/components/pactline-console";

const HERO_FACTS = [
  ["Providers", "3"],
  ["Models", "5"],
  ["Inference", "Real"],
  ["Settlement", "USDC"],
] as const;

export default function Home() {
  return (
    <>
      <div className="announcement">
        <span>Devnet demo</span>
        <span>Real inference · measured evidence · USDC settlement</span>
        <a href="#playground">Open console →</a>
      </div>

      <header className="site-header">
        <div className="header-inner">
          <a className="brand" href="#" aria-label="Pactline home">
            <BrandMark />
            <span>Pactline</span>
          </a>
          <nav aria-label="Main navigation">
            <a href="#marketplace">Marketplace</a>
            <a href="#playground">Playground</a>
            <a href="#how">How it works</a>
          </nav>
          <div className="header-actions">
            <span className="network-pill">
              <i />
              Devnet
            </span>
            <a className="button small" href="#playground">
              Open console
            </a>
          </div>
        </div>
      </header>

      <main>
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
              Discover AI providers, inspect measured evidence, send real prompts
              through one gateway, and settle in USDC on Solana. Catalog data and live
              measurements are always labeled separately.
            </p>
            <div className="hero-actions">
              <a className="button primary" href="#marketplace">
                Explore providers →
              </a>
              <a className="button ghost" href="#playground">
                Run an inference request
              </a>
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
      </main>

      <footer className="site-footer">
        <div>
          <BrandMark />
          <span>Pactline</span>
        </div>
        <p>
          AI inference marketplace · evidence first · devnet only
        </p>
        <div className="footer-links">
          <a href="#marketplace">Marketplace</a>
          <a href="#playground">Playground</a>
          <a href="#how">How it works</a>
        </div>
      </footer>
    </>
  );
}
