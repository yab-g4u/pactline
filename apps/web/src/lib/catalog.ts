export const DEVNET_USDC_MINT = "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU";
export const DEFAULT_RPC_URL = "https://api.devnet.solana.com";
export const DEFAULT_SETTLEMENT_FEE_USDC = 0.05;
export const USDC_DECIMALS = 6;

export type ProviderId = "local" | "llm7" | "pollinations" | "openai" | "groq";

export type EvidenceKind = "measured" | "catalog" | "unconfigured";

export type ProviderKind = "local" | "cloud";

export interface ModelCatalogEntry {
  id: string;
  label: string;
  inputPerMillionUsd: number;
  outputPerMillionUsd: number;
}

export interface ProviderCatalogEntry {
  id: ProviderId;
  name: string;
  description: string;
  inferenceEndpoint: string;
  modelsEndpoint: string;
  envKey: string | null;
  authEnvKey: string | null;
  keyless: boolean;
  kind: ProviderKind;
  models: ModelCatalogEntry[];
  pricingSourceUrl: string;
  docsUrl: string;
  notes: string | null;
}

export interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface ProbePoint {
  checkedAt: string;
  status: ProviderProbe["status"];
  latencyMs: number | null;
}

export interface ProviderProbe {
  providerId: ProviderId;
  configured: boolean;
  measured: boolean;
  status: "ok" | "degraded" | "unconfigured" | "error";
  latencyMs: number | null;
  checkedAt: string | null;
  error: string | null;
  history: ProbePoint[];
}

export interface ProviderSnapshot {
  provider: ProviderCatalogEntry;
  probe: ProviderProbe;
}

export interface ProviderView extends ProviderCatalogEntry {
  probe: ProviderProbe;
}

export const PROVIDERS: readonly ProviderCatalogEntry[] = [
  {
    id: "local",
    name: "Local runtime",
    description:
      "Ollama running on this machine. No API key, no external calls, real inference.",
    inferenceEndpoint: "http://127.0.0.1:11434/v1/chat/completions",
    modelsEndpoint: "http://127.0.0.1:11434/api/tags",
    envKey: null,
    authEnvKey: null,
    keyless: true,
    kind: "local",
    models: [
      {
        id: "llama3.2:latest",
        label: "llama3.2",
        inputPerMillionUsd: 0,
        outputPerMillionUsd: 0,
      },
    ],
    pricingSourceUrl: "https://ollama.com",
    docsUrl: "https://github.com/ollama/ollama/blob/main/docs/openai.md",
    notes: "Requires Ollama on the same host as the Pactline server.",
  },
  {
    id: "llm7",
    name: "LLM7",
    description: "Keyless cloud inference with an OpenAI-compatible endpoint.",
    inferenceEndpoint: "https://api.llm7.io/v1/chat/completions",
    modelsEndpoint: "https://api.llm7.io/v1/models",
    envKey: null,
    authEnvKey: "LLM7_API_KEY",
    keyless: true,
    kind: "cloud",
    models: [
      {
        id: "gpt-oss:20b",
        label: "gpt-oss 20B",
        inputPerMillionUsd: 0.03,
        outputPerMillionUsd: 0.05,
      },
      {
        id: "mistral-Nemo-Instruct-2407",
        label: "Mistral Nemo",
        inputPerMillionUsd: 0.03,
        outputPerMillionUsd: 0.03,
      },
    ],
    pricingSourceUrl: "https://llm7.io",
    docsUrl: "https://api.llm7.io/v1/models",
    notes: "Keyless turbo tier. Rate limits may apply.",
  },
  {
    id: "pollinations",
    name: "Pollinations",
    description: "Community text gateway with a free tier and optional API key.",
    inferenceEndpoint: "https://text.pollinations.ai/openai",
    modelsEndpoint: "https://text.pollinations.ai/models",
    envKey: null,
    authEnvKey: "POLLINATIONS_API_KEY",
    keyless: true,
    kind: "cloud",
    models: [
      {
        id: "openai-fast",
        label: "openai-fast",
        inputPerMillionUsd: 0,
        outputPerMillionUsd: 0,
      },
    ],
    pricingSourceUrl: "https://pollinations.ai",
    docsUrl: "https://github.com/pollinations/pollinations",
    notes:
      "The free tier is rate-limited to roughly one request per 45 seconds per IP. Add POLLINATIONS_API_KEY for sustained use.",
  },
  {
    id: "openai",
    name: "OpenAI",
    description: "Direct Chat Completions API. Requires a server-side key.",
    inferenceEndpoint: "https://api.openai.com/v1/chat/completions",
    modelsEndpoint: "https://api.openai.com/v1/models",
    envKey: "OPENAI_API_KEY",
    authEnvKey: "OPENAI_API_KEY",
    keyless: false,
    kind: "cloud",
    models: [
      {
        id: "gpt-4.1-mini",
        label: "gpt-4.1-mini",
        inputPerMillionUsd: 0.4,
        outputPerMillionUsd: 1.6,
      },
      {
        id: "gpt-4.1",
        label: "gpt-4.1",
        inputPerMillionUsd: 2,
        outputPerMillionUsd: 8,
      },
    ],
    pricingSourceUrl: "https://openai.com/api/pricing/",
    docsUrl: "https://platform.openai.com/docs/api-reference/chat",
    notes: null,
  },
  {
    id: "groq",
    name: "Groq",
    description: "Low-latency OpenAI-compatible inference. Requires a server-side key.",
    inferenceEndpoint: "https://api.groq.com/openai/v1/chat/completions",
    modelsEndpoint: "https://api.groq.com/openai/v1/models",
    envKey: "GROQ_API_KEY",
    authEnvKey: "GROQ_API_KEY",
    keyless: false,
    kind: "cloud",
    models: [
      {
        id: "llama-3.3-70b-versatile",
        label: "llama-3.3-70b-versatile",
        inputPerMillionUsd: 0.59,
        outputPerMillionUsd: 0.79,
      },
      {
        id: "llama-3.1-8b-instant",
        label: "llama-3.1-8b-instant",
        inputPerMillionUsd: 0.05,
        outputPerMillionUsd: 0.08,
      },
    ],
    pricingSourceUrl: "https://groq.com/pricing/",
    docsUrl: "https://console.groq.com/docs/openai",
    notes: null,
  },
] as const;

export function getProvider(providerId: string): ProviderCatalogEntry | undefined {
  return PROVIDERS.find((provider) => provider.id === providerId);
}

export function getModel(
  provider: ProviderCatalogEntry,
  modelId: string,
): ModelCatalogEntry | undefined {
  return provider.models.find((model) => model.id === modelId);
}

export function estimateCostUsd(
  provider: ProviderCatalogEntry,
  modelId: string,
  usage: TokenUsage,
): { inputUsd: number; outputUsd: number; totalUsd: number } {
  const model = getModel(provider, modelId);
  if (!model) {
    return { inputUsd: 0, outputUsd: 0, totalUsd: 0 };
  }
  const inputUsd = (usage.promptTokens / 1_000_000) * model.inputPerMillionUsd;
  const outputUsd = (usage.completionTokens / 1_000_000) * model.outputPerMillionUsd;
  return { inputUsd, outputUsd, totalUsd: inputUsd + outputUsd };
}

export function usdcToBaseUnits(amount: number): bigint {
  if (!Number.isFinite(amount) || amount < 0) {
    throw new Error("USDC amount must be a non-negative finite number");
  }
  return BigInt(Math.round(amount * 10 ** USDC_DECIMALS));
}

export function formatUsd(amount: number): string {
  if (amount === 0) {
    return "$0.00";
  }
  if (amount < 0.01) {
    return `$${amount.toFixed(6)}`;
  }
  return `$${amount.toFixed(2)}`;
}

export function formatLatency(latencyMs: number | null): string {
  return latencyMs === null ? "—" : `${latencyMs} ms`;
}

export function formatPricePerMillion(value: number): string {
  return value === 0 ? "Free" : `$${value.toFixed(2)}`;
}
