import Link from "next/link";
import { GatewayPlaygroundClient } from "@/components/gateway-playground-client";
import { PROVIDERS } from "@/lib/catalog";

export const dynamic = "force-dynamic";

export default async function PlaygroundPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const requestedProvider =
    typeof params.provider === "string" ? params.provider : null;
  const requestedModel = typeof params.model === "string" ? params.model : null;

  const provider =
    PROVIDERS.find((item) => item.id === requestedProvider) ??
    PROVIDERS.find((item) => item.keyless) ??
    PROVIDERS[0];

  const model =
    provider?.models.find((item) => item.id === requestedModel) ?? provider?.models[0];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div className="pa-page-head" style={{ marginBottom: 0 }}>
        <div>
          <span className="pa-kicker">Gateway · Prompt Testing Workbench</span>
          <h1>Inference Playground</h1>
          <p className="pa-page-sub">
            Test prompts directly against configured inference providers via{" "}
            <code>POST /api/inference</code> with real latency, token usage, and catalog cost
            inspection.
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Link href="/app/marketplace" className="pa-btn">
            Browse Models
          </Link>
          <Link href="/app/workspace" className="pa-btn">
            Open in Visual Workflow →
          </Link>
        </div>
      </div>

      <GatewayPlaygroundClient
        initialProviderId={provider?.id ?? "pollinations"}
        initialModelId={model?.id ?? "openai-fast"}
      />
    </div>
  );
}
