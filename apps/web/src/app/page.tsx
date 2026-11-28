import Link from "next/link";
import { BrandMark } from "@/components/brand-mark";
import { LoginForm } from "@/components/login-form";
import { PROVIDERS, formatPricePerMillion } from "@/lib/catalog";
import { getSession } from "@/lib/auth";
import { truncateMiddle } from "@/lib/format";

const FEATURES = [
  {
    index: "01",
    title: "Discover",
    body: "One marketplace for local runtimes and cloud providers. Search by model, compare catalog pricing, and see configuration state before you commit.",
  },
  {
    index: "02",
    title: "Compare",
    body: "Latency and availability are measured from live probes. Catalog pricing is labeled and linked to the provider's own source. Missing evidence stays missing.",
  },
  {
    index: "03",
    title: "Test",
    body: "Send a real prompt through the playground. Inspect the actual response, token usage, measured latency, and an estimated cost derived from catalog prices.",
  },
  {
    index: "04",
    title: "Manage",
    body: "Track requests, spend, settlements, and service events in one activity record. Filter by provider, outcome, or transaction.",
  },
  {
    index: "05",
    title: "Settle",
    body: "Pay a settlement fee in USDC on Solana devnet. The server verifies the confirmed on-chain balance change before a receipt is shown.",
  },
  {
    index: "06",
    title: "Guarantee",
    body: "A measurable p95 and success-rate policy runs over real gateway samples. When terms are breached, settlement is waived by policy — off-chain.",
  },
] as const;

export const dynamic = "force-dynamic";

const WORKSPACE_LINKS = [
  ["Overview", "/app", "Requests, usage, spend, and live provider status."],
  ["Marketplace", "/app/marketplace", "Search, filter, and compare the full catalog."],
  ["Provider profiles", "/app/marketplace/local", "Models, pricing sources, and measured history."],
  ["Playground", "/app/playground", "Send a real prompt and inspect the response."],
  ["Payments & Guarantees", "/app/payments", "Connect a wallet, settle, and configure policy terms."],
  ["Activity", "/app/activity", "Inspect inference, payment, and service records."],
] as const;

export default async function Home() {
  const session = await getSession();
  const modelCount = PROVIDERS.reduce(
    (total, provider) => total + provider.models.length,
    0,
  );
  const previewProviders = PROVIDERS.slice(0, 4);

  return (
    <div className="landing">
      <header className="site-nav">
        <div className="site-nav-inner">
          <Link className="brand" href="/" aria-label="Pactline home">
            <BrandMark />
            <span>Pactline</span>
          </Link>
          <nav className="site-nav-links" aria-label="Product">
            <a href="#product">Product</a>
            <a href="#providers">Providers</a>
            <a href="#how">How it works</a>
          </nav>
          <div className="site-nav-actions">
            <span className="network-pill">
              <i />
              Devnet
            </span>
            {session ? (
              <Link className="btn btn-primary btn-sm" href="/app">
                Open workspace
              </Link>
            ) : (
              <>
                <Link className="btn btn-ghost btn-sm" href="/login">
                  Sign in
                </Link>
                <Link className="btn btn-primary btn-sm" href="#workspace">
                  Open workspace
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main>
        <section className="hero">
          <div className="hero-copy">
            <span className="eyebrow">
              <i />
              AI inference marketplace
            </span>
            <h1>
              Discover, compare, and manage AI inference.
            </h1>
            <p className="hero-sub">
              Pactline brings providers, models, live measurements, and USDC
              settlement into one workspace. Test a model before you integrate it,
              then track every request and payment in one place.
            </p>
            <div className="hero-actions">
              <Link className="btn btn-primary" href={session ? "/app" : "#workspace"}>
                {session ? "Return to the workspace" : "Open the workspace"}
              </Link>
              <a className="btn btn-ghost" href="#how">
                See how it works
              </a>
            </div>
            <div className="hero-facts">
              <div>
                <strong>{PROVIDERS.length}</strong>
                <span>Providers</span>
              </div>
              <div>
                <strong>{modelCount}</strong>
                <span>Models</span>
              </div>
              <div>
                <strong>Real</strong>
                <span>Inference</span>
              </div>
              <div>
                <strong>USDC</strong>
                <span>Devnet settlement</span>
              </div>
            </div>
          </div>

          <div className="hero-visual">
            <div className="preview-window">
              <div className="preview-head">
                <span className="preview-dots" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
                <span className="preview-title">Marketplace</span>
                <span className="tag tag-muted">Catalog preview</span>
              </div>
              <div className="preview-table">
                <div className="preview-row preview-row-head">
                  <span>Provider</span>
                  <span>Models</span>
                  <span>Input / 1M</span>
                </div>
                {previewProviders.map((provider) => {
                  const input = Math.min(
                    ...provider.models.map((model) => model.inputPerMillionUsd),
                  );
                  return (
                    <div className="preview-row" key={provider.id}>
                      <span className="preview-provider">
                        <b>{provider.name}</b>
                        <em>{provider.kind === "local" ? "Local" : "Cloud"}</em>
                      </span>
                      <span className="mono">{provider.models.length}</span>
                      <span className="mono">{formatPricePerMillion(input)}</span>
                    </div>
                  );
                })}
              </div>
              <div className="preview-foot">
                <span>Live probe status appears inside the workspace.</span>
                <span className="mono">No synthetic metrics</span>
              </div>
            </div>

            <div className="preview-code">
              <div className="preview-code-head">
                <span className="mono">POST /api/inference</span>
                <span className="tag tag-ok">Measured</span>
              </div>
              <pre>{`{
  "providerId": "local",
  "modelId": "llama3.2:latest",
  "prompt": "Explain inference routing."
}`}</pre>
            </div>
          </div>
        </section>

        <section className="workspace-entry" id="workspace">
          <div className="workspace-entry-main">
            <span className="kicker">Main workspace</span>
            <h2>
              {session
                ? "Your workspace is ready."
                : "One sign-in. Every surface connected."}
            </h2>
            <p>
              {session
                ? "Continue from your overview or go straight to the provider, request, payment, or activity record you need."
                : "Sign in with a Solana wallet or continue as a guest. Then move between discovery, real inference, settlement, and activity without starting over."}
            </p>

            <div className="workspace-links">
              {WORKSPACE_LINKS.map(([label, href, description]) => (
                <Link
                  className="workspace-link"
                  key={href}
                  href={session ? href : `/login?next=${encodeURIComponent(href)}`}
                >
                  <strong>{label}</strong>
                  <span>{description}</span>
                  <em aria-hidden="true">↗</em>
                </Link>
              ))}
            </div>
          </div>

          <div className="workspace-entry-access">
            {session ? (
              <div className="workspace-account">
                <span className="micro">Signed in</span>
                <h3>{session.mode === "wallet" ? "Wallet workspace" : "Guest workspace"}</h3>
                <p>
                  {session.mode === "wallet" && session.address
                    ? truncateMiddle(session.address, 6, 6)
                    : "Activity is labeled and stored in this browser."}
                </p>
                <Link className="btn btn-primary btn-block" href="/app">
                  Open main workspace
                </Link>
                <span className="fine-print">
                  Devnet only · measured and browser-local records stay labeled
                </span>
              </div>
            ) : (
              <LoginForm compact nextPath="/app" />
            )}
          </div>
        </section>

        <section className="section" id="product">
          <div className="section-head">
            <div>
              <span className="kicker">The product</span>
              <h2>One workspace, from discovery to settlement.</h2>
            </div>
            <p className="section-lede">
              Six connected surfaces. Each one answers a single question and hands
              you the next action.
            </p>
          </div>
          <div className="feature-grid">
            {FEATURES.map((feature) => (
              <article className="feature" key={feature.index}>
                <span className="feature-index">{feature.index}</span>
                <h3>{feature.title}</h3>
                <p>{feature.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="section section-alt" id="providers">
          <div className="section-head">
            <div>
              <span className="kicker">Provider catalog</span>
              <h2>Start with what is already running.</h2>
            </div>
            <p className="section-lede">
              The default catalog includes a local Ollama runtime and keyless cloud
              fallbacks, plus optional providers when you supply a server-side key.
            </p>
          </div>
          <div className="provider-list">
            {PROVIDERS.map((provider) => (
              <article className="provider-list-row" key={provider.id}>
                <div className="provider-list-id">
                  <strong>{provider.name}</strong>
                  <span className="tag tag-muted">
                    {provider.kind === "local" ? "Local runtime" : "Cloud"}
                  </span>
                  {provider.keyless ? (
                    <span className="tag tag-ok">Keyless</span>
                  ) : (
                    <span className="tag tag-warn">Server key</span>
                  )}
                </div>
                <p>{provider.description}</p>
                <div className="provider-list-models">
                  {provider.models.map((model) => (
                    <span className="model-chip" key={model.id}>
                      {model.id}
                    </span>
                  ))}
                </div>
                <div className="provider-list-price">
                  <span className="micro">Input / output per 1M</span>
                  <strong>
                    {formatPricePerMillion(
                      Math.min(...provider.models.map((model) => model.inputPerMillionUsd)),
                    )}{" "}
                    /{" "}
                    {formatPricePerMillion(
                      Math.max(...provider.models.map((model) => model.outputPerMillionUsd)),
                    )}
                  </strong>
                  <a href={provider.pricingSourceUrl} target="_blank" rel="noreferrer">
                    Catalog source ↗
                  </a>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="section" id="how">
          <div className="section-head">
            <div>
              <span className="kicker">How it works</span>
              <h2>Measure first. Settle second.</h2>
            </div>
            <p className="section-lede">
              Inference and payment are deliberately separate. You can inspect a
              real response before any settlement step.
            </p>
          </div>
          <div className="flow-steps">
            <div>
              <span className="flow-number">01</span>
              <h3>Choose a provider</h3>
              <p>
                Compare models, catalog prices, live availability, and measured
                latency in the marketplace. Open a profile for the full evidence.
              </p>
            </div>
            <div>
              <span className="flow-number">02</span>
              <h3>Run a real request</h3>
              <p>
                The playground calls the provider&apos;s API through one gateway.
                Response text, token usage, and latency come from that call.
              </p>
            </div>
            <div>
              <span className="flow-number">03</span>
              <h3>Review and settle</h3>
              <p>
                Every request is written to activity. Settle the fee in devnet
                USDC, or let a measured guarantee waive it.
              </p>
            </div>
          </div>
        </section>

        <section className="cta-band">
          <div>
            <span className="kicker">Workspace access</span>
            <h2>Sign in with a Solana wallet or start as a guest.</h2>
            <p>
              Wallet sessions use a signed message. Guest sessions are clearly
              labeled and keep activity in this browser only.
            </p>
          </div>
          <div className="cta-actions">
            <Link className="btn btn-primary" href={session ? "/app" : "#workspace"}>
              {session ? "Return to the workspace" : "Open the workspace"}
            </Link>
            <a className="btn btn-ghost" href="#providers">
              Browse providers
            </a>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="footer-brand">
          <BrandMark />
          <span>Pactline</span>
        </div>
        <p>AI inference marketplace · devnet only · not audited</p>
        <div className="footer-links">
          <Link href={session ? "/app" : "/login?next=%2Fapp"}>Workspace</Link>
          <a href="#product">Product</a>
          <a href="#providers">Providers</a>
        </div>
      </footer>
    </div>
  );
}
