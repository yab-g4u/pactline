export const DEVNET_USDC_MINT = "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU";
export const DEFAULT_RPC_URL = "https://api.devnet.solana.com";
export const DEFAULT_SETTLEMENT_FEE_USDC = 0.05;
export const USDC_DECIMALS = 6;

export type ProviderId = "pollinations" | "openai" | "groq";

export type EvidenceKind = "measured" | "catalog" | "unconfigured";

export interface ModelCatalogEntry {
  id: string;
  label: string;
  inputPerMillionUsd: number;
  outputPerMillionUsd: number;
  capabilities: readonly string[];
}

export interface ProviderCatalogEntry {
  id: ProviderId;
  name: string;
  description: string;
  inferenceEndpoint: string;
  modelsEndpoint: string;
  envKey: string | null;
  keyless: boolean;
  models: ModelCatalogEntry[];
  pricingSourceUrl: string;
  docsUrl: string;
}

export interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface ProviderProbeHistoryPoint {
  checkedAt: string;
  latencyMs: number | null;
  status: "ok" | "degraded" | "unconfigured" | "error";
}

export interface ProviderProbe {
  providerId: ProviderId;
  configured: boolean;
  measured: boolean;
  status: "ok" | "degraded" | "unconfigured" | "error";
  latencyMs: number | null;
  checkedAt: string | null;
  error: string | null;
  history?: ProviderProbeHistoryPoint[];
}

export interface ProviderSnapshot {
  provider: ProviderCatalogEntry;
  probe: ProviderProbe;
}

export interface ProviderView extends ProviderCatalogEntry {
  kind?: "local" | "cloud";
  authEnvKey?: string | null;
  notes?: string | null;
  probe: ProviderProbe & {
    history: ProviderProbeHistoryPoint[];
  };
}

export const PROVIDERS: readonly ProviderCatalogEntry[] = [
  {
    id: "pollinations",
    name: "Pollinations",
    description: "Keyless community gateway for live demo inference.",
    inferenceEndpoint: "https://text.pollinations.ai/openai",
    modelsEndpoint: "https://text.pollinations.ai/models",
    envKey: null,
    keyless: true,
    models: [
      {
        id: "openai-fast",
        label: "openai-fast",
        inputPerMillionUsd: 0,
        outputPerMillionUsd: 0,
        capabilities: ["chat", "fast", "keyless", "free-tier"],
      },
    ],
    pricingSourceUrl: "https://pollinations.ai",
    docsUrl: "https://github.com/pollinations/pollinations",
  },
  {
    id: "openai",
    name: "OpenAI",
    description: "Direct Chat Completions API. Requires a server-side key.",
    inferenceEndpoint: "https://api.openai.com/v1/chat/completions",
    modelsEndpoint: "https://api.openai.com/v1/models",
    envKey: "OPENAI_API_KEY",
    keyless: false,
    models: [
      {
        id: "gpt-4.1-mini",
        label: "gpt-4.1-mini",
        inputPerMillionUsd: 0.4,
        outputPerMillionUsd: 1.6,
        capabilities: ["chat", "coding", "structured-text", "cost-efficient"],
      },
      {
        id: "gpt-4.1",
        label: "gpt-4.1",
        inputPerMillionUsd: 2,
        outputPerMillionUsd: 8,
        capabilities: ["chat", "coding", "reasoning", "structured-text"],
      },
    ],
    pricingSourceUrl: "https://openai.com/api/pricing/",
    docsUrl: "https://platform.openai.com/docs/api-reference/chat",
  },
  {
    id: "groq",
    name: "Groq",
    description: "Low-latency OpenAI-compatible inference. Requires a server-side key.",
    inferenceEndpoint: "https://api.groq.com/openai/v1/chat/completions",
    modelsEndpoint: "https://api.groq.com/openai/v1/models",
    envKey: "GROQ_API_KEY",
    keyless: false,
    models: [
      {
        id: "llama-3.3-70b-versatile",
        label: "llama-3.3-70b-versatile",
        inputPerMillionUsd: 0.59,
        outputPerMillionUsd: 0.79,
        capabilities: ["chat", "coding", "reasoning", "low-latency"],
      },
      {
        id: "llama-3.1-8b-instant",
        label: "llama-3.1-8b-instant",
        inputPerMillionUsd: 0.05,
        outputPerMillionUsd: 0.08,
        capabilities: ["chat", "low-latency", "cost-efficient"],
      },
    ],
    pricingSourceUrl: "https://groq.com/pricing/",
    docsUrl: "https://console.groq.com/docs/openai",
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

export function findCatalogModel(
  modelIdOrPrefixed: string,
  preferredProviderId?: string,
): { provider: ProviderCatalogEntry; model: ModelCatalogEntry } | null {
  const trimmed = modelIdOrPrefixed.trim();
  if (!trimmed) return null;

  let providerHint = preferredProviderId?.trim().toLowerCase();
  let targetModelId = trimmed;
  if (trimmed.includes("/") && !providerHint) {
    const slashIdx = trimmed.indexOf("/");
    const prefix = trimmed.slice(0, slashIdx).toLowerCase();
    if (getProvider(prefix)) {
      providerHint = prefix;
      targetModelId = trimmed.slice(slashIdx + 1);
    }
  }

  if (providerHint) {
    const provider = getProvider(providerHint);
    if (!provider) return null;
    const model = getModel(provider, targetModelId);
    return model ? { provider, model } : null;
  }

  for (const provider of PROVIDERS) {
    const model = getModel(provider, targetModelId);
    if (model) {
      return { provider, model };
    }
  }
  return null;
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

export function formatPricePerMillion(usd: number): string {
  if (usd === 0) {
    return "Free tier";
  }
  return `$${usd.toFixed(2)}`;
}

export function formatLatency(latencyMs: number | null): string {
  return latencyMs === null ? "—" : `${latencyMs} ms`;
}
