import type { WorkflowDefinition, WorkflowNodeConfig, WorkflowNodeType } from "./types";

export const SMART_INFERENCE_ROUTE_ID = "smart-inference-route";

export function createSmartInferenceRoutePreset(): WorkflowDefinition {
  const now = new Date().toISOString();
  return {
    id: SMART_INFERENCE_ROUTE_ID,
    name: "Smart Inference Route",
    description:
      "Dispatches the same prompt to two inference providers in parallel, compares measured latency, token usage and catalog cost, then routes the optimal response.",
    isPreset: true,
    createdAt: now,
    updatedAt: now,
    nodes: [
      {
        id: "node-input",
        type: "input",
        position: { x: 40, y: 205 },
        data: {
          label: "Prompt Input",
          config: {
            prompt:
              "Explain in two concise sentences why an AI inference gateway needs verifiable latency and cost telemetry for {{audience}}.",
            variables: [{ key: "audience", value: "infrastructure engineers" }],
          },
        },
      },
      {
        id: "node-model-a",
        type: "model",
        position: { x: 350, y: 75 },
        data: {
          label: "Pollinations Gateway",
          config: {
            providerId: "pollinations",
            modelId: "openai-fast",
            systemPrompt:
              "You are responding through Pactline's inference gateway. Be concise and technically precise.",
            temperature: 0.4,
            maxTokens: 256,
          },
        },
      },
      {
        id: "node-model-b",
        type: "model",
        position: { x: 350, y: 335 },
        data: {
          label: "Groq Inference",
          config: {
            providerId: "groq",
            modelId: "llama-3.3-70b-versatile",
            systemPrompt:
              "You are responding through Pactline's inference gateway. Be concise and technically precise.",
            temperature: 0.4,
            maxTokens: 256,
          },
        },
      },
      {
        id: "node-compare",
        type: "compare",
        position: { x: 690, y: 205 },
        data: {
          label: "Parallel Compare",
          config: {
            requireAllSuccess: false,
          },
        },
      },
      {
        id: "node-router",
        type: "router",
        position: { x: 990, y: 205 },
        data: {
          label: "Policy Router",
          config: {
            policy: "lowest_latency",
            manualNodeId: "node-model-a",
            fallbackOnPartialFailure: true,
          },
        },
      },
      {
        id: "node-output",
        type: "output",
        position: { x: 1290, y: 205 },
        data: {
          label: "Routed Output",
          config: {
            format: "text",
            includeTrace: true,
          },
        },
      },
    ],
    edges: [
      { id: "edge-input-model-a", source: "node-input", target: "node-model-a" },
      { id: "edge-input-model-b", source: "node-input", target: "node-model-b" },
      { id: "edge-model-a-compare", source: "node-model-a", target: "node-compare" },
      { id: "edge-model-b-compare", source: "node-model-b", target: "node-compare" },
      { id: "edge-compare-router", source: "node-compare", target: "node-router" },
      { id: "edge-router-output", source: "node-router", target: "node-output" },
    ],
  };
}

export function createDefaultNodeConfig(type: WorkflowNodeType): WorkflowNodeConfig {
  switch (type) {
    case "input":
      return {
        prompt: "Summarize the trade-offs between latency and cost in multi-provider AI routing.",
        variables: [],
      };
    case "model":
      return {
        providerId: "pollinations",
        modelId: "openai-fast",
        systemPrompt:
          "You are responding through Pactline's inference gateway. Be direct and concise.",
        temperature: 0.6,
        maxTokens: 512,
      };
    case "compare":
      return {
        requireAllSuccess: false,
      };
    case "router":
      return {
        policy: "lowest_latency",
        manualNodeId: "",
        fallbackOnPartialFailure: true,
      };
    case "mcp_tool":
      return {
        serverName: "pactline-mcp",
        toolName: "record_inference_evidence",
        argumentsJson: JSON.stringify({ includeTokenMetrics: true }, null, 2),
      };
    case "output":
      return {
        format: "text",
        includeTrace: true,
      };
  }
}

export function defaultNodeLabel(type: WorkflowNodeType): string {
  switch (type) {
    case "input":
      return "Prompt Input";
    case "model":
      return "Model Inference";
    case "compare":
      return "Parallel Compare";
    case "router":
      return "Policy Router";
    case "mcp_tool":
      return "MCP Tool";
    case "output":
      return "Final Output";
  }
}
