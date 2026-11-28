import Link from "next/link";
import { PROVIDERS } from "@/lib/catalog";
import { isProviderConfigured } from "@/lib/provider-probe";

export const dynamic = "force-dynamic";

export default function GatewayOverviewPage() {
  return (
    <div>
      <div className="pa-page-head">
        <div>
          <span className="kicker">Platform · Gateway</span>
          <h1>Inference Gateway</h1>
          <p className="pa-page-sub">
            Single normalized HTTP boundary shared by direct API callers, the Playground, the
            visual workflow executor, and external MCP tools.
          </p>
        </div>
        <Link href="/app/gateway/playground" className="pa-btn primary">
          Open Playground →
        </Link>
      </div>

      <div className="pa-subnav">
        <Link href="/app/gateway" className="pa-subnav-link active">
          Overview
        </Link>
        <Link href="/app/gateway/playground" className="pa-subnav-link">
          Playground
        </Link>
        <Link href="/app/gateway/requests" className="pa-subnav-link">
          Requests
        </Link>
      </div>

      <div className="pa-grid-3">
        {PROVIDERS.map((provider) => {
          const configured = isProviderConfigured(provider);
          return (
            <div key={provider.id} className="pa-card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <strong style={{ fontSize: 17 }}>{provider.name}</strong>
                <span className={`tag ${configured ? "ok" : "muted"}`}>
                  {configured ? "Configured" : "Key required"}
                </span>
              </div>
              <p style={{ fontSize: 13, color: "var(--muted)" }}>{provider.description}</p>
              <span className="mono small" style={{ color: "var(--muted)" }}>
                {provider.inferenceEndpoint}
              </span>
            </div>
          );
        })}
      </div>

      <div className="pa-card" style={{ marginTop: 22 }}>
        <span className="micro">Gateway Contract</span>
        <pre className="hero-code">
{`POST /api/inference
{
  "providerId": "pollinations" | "openai" | "groq",
  "modelId": "openai-fast",
  "prompt": "..."
}`}
        </pre>
      </div>
    </div>
  );
}
