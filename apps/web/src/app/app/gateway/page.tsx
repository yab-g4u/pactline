import Link from "next/link";
import { PROVIDERS } from "@/lib/catalog";
import { isProviderConfigured } from "@/lib/provider-probe";

export const dynamic = "force-dynamic";

export default function GatewayOverviewPage() {
  return (
    <div>
      <div className="pa-page-head">
        <div>
          <span className="pa-kicker">Platform · Gateway</span>
          <h1>Inference Gateway</h1>
          <p className="pa-page-sub">
            Single normalized HTTP boundary shared by direct API callers, the Playground, the
            visual workflow executor, and external MCP tools.
          </p>
        </div>
        <Link href="/app/playground" className="pa-btn primary">
          Open Playground →
        </Link>
      </div>

      <div className="pa-subnav">
        <Link href="/app/gateway" className="pa-subnav-link active">
          Overview
        </Link>
        <Link href="/app/playground" className="pa-subnav-link">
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
                <strong style={{ fontSize: 16, color: "var(--pa-fg)" }}>{provider.name}</strong>
                <span className={`pa-badge ${configured ? "ok" : ""}`}>
                  {configured ? "Configured" : "Key required"}
                </span>
              </div>
              <p style={{ fontSize: 13, color: "var(--pa-t2)" }}>{provider.description}</p>
              <span className="mono small" style={{ color: "var(--pa-mute)", wordBreak: "break-all" }}>
                {provider.inferenceEndpoint}
              </span>
            </div>
          );
        })}
      </div>

      <div className="pa-card" style={{ marginTop: 22 }}>
        <span className="micro">Gateway Contract</span>
        <pre
          className="mono small"
          style={{
            background: "var(--pa-bg)",
            color: "var(--pa-t1)",
            border: "1px solid var(--pa-line)",
            borderRadius: 5,
            padding: 16,
            overflowX: "auto",
            lineHeight: 1.65,
          }}
        >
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
