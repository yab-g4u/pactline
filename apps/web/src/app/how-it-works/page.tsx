import Link from "next/link";
import { PublicShell } from "@/components/public-shell";

export default function HowItWorksPage() {
  return (
    <PublicShell>
      <div className="subpage-wrap">
        <div className="subpage-hero">
          <span className="kicker">Architecture & Boundaries</span>
          <h1>Visual inference control, kept honest from prompt to settlement.</h1>
          <p>
            Pactline separates catalog metadata, live gateway execution, performance evidence, and
            Solana USDC settlement into distinct verifiable stages.
          </p>
          <div className="hero-actions">
            <Link className="button primary" href="/app" prefetch={false}>
              Launch App →
            </Link>
            <Link className="button ghost" href="/app/workspace/smart-inference-route" prefetch={false}>
              Open Smart Inference Route
            </Link>
            <Link className="button ghost" href="/docs/visual-workflows/workflow-overview">
              Read workflow docs
            </Link>
          </div>
        </div>

        <div className="editorial-grid">
          <article className="editorial-card">
            <span className="flow-index">01 / ORCHESTRATE</span>
            <h2>Design routes visually</h2>
            <p>
              Compose Input, Model, Compare, Router, MCP Tool, and Output nodes on a DAG canvas.
              Topological validation prevents cycles and checks edge compatibility before execution.
            </p>
          </article>

          <article className="editorial-card">
            <span className="flow-index">02 / MEASURE</span>
            <h2>Parallel provider execution</h2>
            <p>
              Fan out identical prompts across configured providers concurrently. Every branch
              records real upstream latency, token counts, and catalog-estimated cost without
              synthetic smoothing.
            </p>
          </article>

          <article className="editorial-card">
            <span className="flow-index">03 / ROUTE & SETTLE</span>
            <h2>Policy routing and USDC verification</h2>
            <p>
              Select winners by lowest latency, lowest cost, highest throughput, or manual
              pinning. Settle fees in Solana devnet USDC with server-side balance delta verification.
            </p>
          </article>
        </div>

        <div className="editorial-grid-2" style={{ marginTop: 28 }}>
          <div className="editorial-card">
            <span className="micro">Honest Failure Semantics</span>
            <h3>Missing keys are never disguised</h3>
            <p>
              If a provider branch requires a server API key that is unset, Pactline returns HTTP
              503 for that branch and marks it failed while letting healthy parallel branches
              complete when fallback routing is enabled.
            </p>
          </div>
          <div className="editorial-card">
            <span className="micro">External MCP Surface</span>
            <h3>MCP is an integration boundary</h3>
            <p>
              External agents and IDEs can inspect, validate, and execute saved workflows via the
              same shared orchestration engine without duplicating gateway or billing logic.
            </p>
          </div>
        </div>
      </div>
    </PublicShell>
  );
}
