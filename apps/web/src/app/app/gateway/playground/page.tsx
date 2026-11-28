import Link from "next/link";
import { GatewayPlaygroundClient } from "@/components/gateway-playground-client";

export default function GatewayPlaygroundPage() {
  return (
    <div>
      <div className="pa-page-head">
        <div>
          <span className="kicker">Platform · Gateway</span>
          <h1>Direct Inference Playground</h1>
          <p className="pa-page-sub">
            Send a single prompt through <code>POST /api/inference</code> and inspect real
            latency, tokens, and catalog cost.
          </p>
        </div>
        <Link href="/app/workspace/smart-inference-route" className="pa-btn">
          Multi-model Workflow →
        </Link>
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

      <GatewayPlaygroundClient />
    </div>
  );
}
