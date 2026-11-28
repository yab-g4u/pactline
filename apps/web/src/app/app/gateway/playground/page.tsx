import Link from "next/link";
import { GatewayPlaygroundClient } from "@/components/gateway-playground-client";
import { PROVIDERS } from "@/lib/catalog";

export const dynamic = "force-dynamic";

export default async function GatewayPlaygroundPage({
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
    <div>
      <div className="pa-page-head">
        <div>
          <span className="kicker">Build · Inference Playground</span>
          <h1>Direct Inference Playground</h1>
          <p className="pa-page-sub">
            Send a single prompt through <code>POST /api/inference</code> and inspect real
            latency, tokens, and catalog cost.
          </p>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link href="/app/workspace/smart-inference-route" className="pa-btn">
            Multi-model Workflow →
          </Link>
          <Link href="/app/settlement" className="pa-btn primary">
            USDC Settlement →
          </Link>
        </div>
      </div>

      <div className="pa-subnav">
        <Link href="/app/gateway" className="pa-subnav-link">
          Overview
        </Link>
        <Link href="/app/gateway/playground" className="pa-subnav-link active">
          Playground
        </Link>
        <Link href="/app/gateway/requests" className="pa-subnav-link">
          Requests
        </Link>
      </div>

      <GatewayPlaygroundClient
        initialProviderId={provider?.id ?? "pollinations"}
        initialModelId={model?.id ?? "openai-fast"}
      />
    </div>
  );
}
