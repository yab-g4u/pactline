export interface DocArticle {
  slug: string;
  title: string;
  kicker: string;
  summary: string;
  sections: Array<{
    heading: string;
    body: string;
    code?: string;
    bullets?: string[];
  }>;
}

export const DOC_ARTICLES: DocArticle[] = [
  {
    slug: "quickstart",
    title: "Quickstart",
    kicker: "Getting Started",
    summary:
      "Run the Smart Inference Route workflow in the visual workspace, inspect measured branch latency, and verify responses without fake telemetry.",
    sections: [
      {
        heading: "1. Enter the Visual Workspace",
        body: "Sign in or launch the Demo Workspace to open /app/workspace/smart-inference-route. The preset graph connects Prompt Input to Pollinations (openai-fast) and Groq (llama-3.3-70b-versatile), aggregates into Parallel Compare, selects a winner in Policy Router, and formats the Final Output.",
      },
      {
        heading: "2. Run with configured providers",
        body: "Pollinations requires no server API key and responds live over HTTPS. Providers whose environment key (OPENAI_API_KEY, GROQ_API_KEY) is unset return an explicit HTTP 503 failure rather than fabricated text.",
        bullets: [
          "Click Test Run in the top workspace toolbar to stream SSE node statuses.",
          "Inspect the Comparison tab in the bottom console for per-branch latency, tokens, and cost.",
          "Configure router policies (lowest_latency, lowest_cost, highest_tokens_per_sec, manual) in the right inspector.",
        ],
      },
    ],
  },
  {
    slug: "workflows",
    title: "Workflow Graph & Nodes",
    kicker: "Visual Orchestration",
    summary:
      "Understand node types, edge compatibility rules, DAG validation, and concurrent wave execution.",
    sections: [
      {
        heading: "Supported Node Types",
        body: "Every workflow is persisted as structured graph JSON with stable node and edge IDs.",
        bullets: [
          "Input: Holds the prompt template and {{variable}} substitutions.",
          "Model: Targets a catalog provider and model with system prompt, temperature, and max tokens.",
          "Compare: Collects parallel upstream model results and computes aggregate success/failure counts.",
          "Router: Chooses the winning branch based on measured telemetry or manual override.",
          "MCP Tool: Declares an external MCP server and tool contract prepared for agent integration.",
          "Output: Formats the routed response as plain text, markdown, or JSON with execution trace.",
        ],
      },
      {
        heading: "Concurrent Execution Engine",
        body: "The validator uses Kahn's topological algorithm to group nodes into dependency waves. Nodes in the same wave execute in parallel via Promise.allSettled.",
      },
    ],
  },
  {
    slug: "gateway",
    title: "Inference Gateway API",
    kicker: "HTTP Contract",
    summary:
      "Call Pactline's shared inference service directly or stream workflow runs via Server-Sent Events.",
    sections: [
      {
        heading: "Direct Inference Endpoint",
        body: "Send a single prompt to any supported provider through POST /api/inference.",
        code: `POST /api/inference
{
  "providerId": "pollinations",
  "modelId": "openai-fast",
  "prompt": "Explain verifiable AI routing."
}`,
      },
      {
        heading: "Workflow Execution Endpoint",
        body: "Trigger a saved workflow or inline graph definition with streaming telemetry.",
        code: `POST /api/workflows/execute
{
  "workflowId": "smart-inference-route",
  "stream": true
}`,
      },
    ],
  },
  {
    slug: "settlement",
    title: "Solana USDC Settlement",
    kicker: "Financials",
    summary:
      "How Pactline verifies devnet USDC transfers and evaluates session-measured service guarantees.",
    sections: [
      {
        heading: "Two-step Verification",
        body: "Inference stays off-chain for speed. Settlement happens separately: the connected Solana wallet signs an SPL USDC transfer on devnet, and POST /api/payments/verify inspects the confirmed transaction's pre/post token balances before issuing a receipt.",
      },
      {
        heading: "Configuration Variables",
        body: "Set PACTLINE_TREASURY, PACTLINE_USDC_MINT, PACTLINE_RPC_URL, and PACTLINE_SETTLEMENT_FEE_USDC in your server environment.",
      },
    ],
  },
  {
    slug: "mcp",
    title: "MCP External Interface",
    kicker: "Developer Integration",
    summary:
      "Pactline exposes workflow listing, validation, execution, and run inspection through a unified MCP tool layer.",
    sections: [
      {
        heading: "Shared Backend Architecture",
        body: "MCP tools live in apps/web/src/lib/mcp/workflow-tools.ts and invoke the exact same store, validator, and DAG executor as the visual workspace.",
        bullets: [
          "pactline_list_workflows — enumerate saved graphs",
          "pactline_validate_workflow — return topological waves and compatibility checks",
          "pactline_run_workflow — execute real provider calls and persist telemetry",
          "pactline_get_execution — fetch stored run records by executionId",
        ],
      },
    ],
  },
];

export function findDocArticle(slug: string | undefined): DocArticle {
  if (!slug) {
    return DOC_ARTICLES[0]!;
  }
  return DOC_ARTICLES.find((doc) => doc.slug === slug) ?? DOC_ARTICLES[0]!;
}
