export interface RemoteMcpToolDoc {
  name: "search_providers" | "compare_models" | "run_inference" | "get_usage";
  summary: string;
  parameters: string;
}

export const PACTLINE_REMOTE_MCP_TOOLS: readonly RemoteMcpToolDoc[] = [
  {
    name: "search_providers",
    summary:
      "Discover actual Pactline providers and models filtered by capability, provider ID, max token pricing, and live availability.",
    parameters:
      "capability?, provider?, maxInputPerMillionUsd?, maxOutputPerMillionUsd?, onlyAvailable?, refreshProbes?",
  },
  {
    name: "compare_models",
    summary:
      "Compare selected models using real catalog token pricing, live probe availability, and measured historical execution latencies (never fabricated).",
    parameters: "modelIds (string[]), promptTokens?, completionTokens?, refreshProbes?",
  },
  {
    name: "run_inference",
    summary:
      "Execute real inference through Pactline's gateway and persist the execution and calculated usage record under your authenticated developer account.",
    parameters: "modelId, prompt, providerId?, systemPrompt?, temperature?, maxTokens?",
  },
  {
    name: "get_usage",
    summary:
      "Retrieve the authenticated developer's persisted usage ledger (request ID, model, provider, timestamp, tokens, cost, and execution status).",
    parameters: "limit?, modelId?, providerId?, status?",
  },
] as const;
