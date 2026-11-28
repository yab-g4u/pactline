import {
  canonicalizeModelId,
  canonicalizeProvider,
  normalizeTasks,
} from "../normalizer";
import type { NormalizedCatalogModel, TaskCategory } from "../types";

const OPENROUTER_MODELS_URL = "https://openrouter.ai/api/v1/models";

interface OpenRouterModelRaw {
  id?: string;
  canonical_slug?: string;
  name?: string;
  created?: number;
  description?: string;
  context_length?: number | null;
  architecture?: {
    input_modalities?: unknown;
    output_modalities?: unknown;
  };
  pricing?: {
    prompt?: unknown;
    completion?: unknown;
  };
  top_provider?: {
    context_length?: number | null;
    max_completion_tokens?: number | null;
  };
  supported_parameters?: unknown;
}

function parsePerMillionPrice(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === "") {
    return null;
  }
  const perToken = typeof raw === "number" ? raw : Number(String(raw).trim());
  if (!Number.isFinite(perToken) || perToken < 0) {
    return null;
  }
  const perMillion = perToken * 1_000_000;
  return Number(perMillion.toFixed(6));
}

function stringList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((v): v is string => typeof v === "string" && v.trim().length > 0);
}

export async function fetchOpenRouterCatalog(
  timeoutMs = 10_000,
): Promise<{ models: NormalizedCatalogModel[]; retrievedAt: string }> {
  const retrievedAt = new Date().toISOString();
  const response = await fetch(OPENROUTER_MODELS_URL, {
    method: "GET",
    headers: {
      accept: "application/json",
      "user-agent": "Pactline-Catalog/1.0 (+https://pactline.local)",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    throw new Error(`OpenRouter API returned HTTP ${response.status}`);
  }

  const payload = (await response.json()) as { data?: unknown };
  if (!Array.isArray(payload.data)) {
    throw new Error("OpenRouter API payload missing data array");
  }

  const models: NormalizedCatalogModel[] = [];

  for (const item of payload.data as OpenRouterModelRaw[]) {
    if (!item || typeof item.id !== "string" || !item.id.includes("/")) {
      continue;
    }

    const slashIdx = item.id.indexOf("/");
    const rawProvider = item.id.slice(0, slashIdx);
    const { id: providerId, name: providerName } = canonicalizeProvider(rawProvider);
    const canonicalModelId = canonicalizeModelId(item.id);
    const uid = `${providerId}::${canonicalModelId}`;

    const inputModalities = stringList(item.architecture?.input_modalities);
    const outputModalities = stringList(item.architecture?.output_modalities);
    const supportedParams = stringList(item.supported_parameters);

    const rawTaskHints: string[] = [];
    if (inputModalities.includes("text") && outputModalities.includes("text")) {
      rawTaskHints.push("chat");
    }
    if (inputModalities.includes("image") || inputModalities.includes("video")) {
      rawTaskHints.push("vision");
    }
    if (outputModalities.includes("image")) {
      rawTaskHints.push("image-generation");
    }
    if (inputModalities.includes("audio") || outputModalities.includes("audio")) {
      rawTaskHints.push("audio");
    }
    if (supportedParams.includes("reasoning") || supportedParams.includes("include_reasoning")) {
      rawTaskHints.push("reasoning");
    }
    if (supportedParams.includes("tools") || supportedParams.includes("tool_choice")) {
      rawTaskHints.push("tool-use");
    }

    const lowerDesc = `${item.name ?? ""} ${item.description ?? ""}`.toLowerCase();
    if (/\bcod(e|ing)\b|\bprogram(ming)?\b/.test(lowerDesc) || canonicalModelId.includes("coder")) {
      rawTaskHints.push("coding");
    }

    const tasks: TaskCategory[] = normalizeTasks(rawTaskHints);
    const contextWindow =
      typeof item.context_length === "number" && Number.isFinite(item.context_length) && item.context_length > 0
        ? item.context_length
        : typeof item.top_provider?.context_length === "number" && item.top_provider.context_length > 0
          ? item.top_provider.context_length
          : null;

    const maxOutputTokens =
      typeof item.top_provider?.max_completion_tokens === "number" &&
      Number.isFinite(item.top_provider.max_completion_tokens) &&
      item.top_provider.max_completion_tokens > 0
        ? item.top_provider.max_completion_tokens
        : null;

    const inputPerMillionUsd = parsePerMillionPrice(item.pricing?.prompt);
    const outputPerMillionUsd = parsePerMillionPrice(item.pricing?.completion);
    const sourceUrl = `https://openrouter.ai/models/${encodeURIComponent(item.id).replace(/%2F/g, "/")}`;

    const lastUpdatedAt =
      typeof item.created === "number" && Number.isFinite(item.created) && item.created > 1_600_000_000
        ? new Date(item.created * 1000).toISOString()
        : retrievedAt;

    models.push({
      uid,
      providerId,
      providerName,
      canonicalModelId,
      modelId: item.id,
      displayName: item.name?.trim() || item.id,
      aliases: item.canonical_slug ? [item.canonical_slug] : [],
      description: item.description?.trim() || null,
      tasks,
      modalities: {
        input: inputModalities,
        output: outputModalities,
      },
      contextWindow,
      maxOutputTokens,
      pricing: {
        inputPerMillionUsd,
        outputPerMillionUsd,
        pricingSourceUrl:
          inputPerMillionUsd !== null || outputPerMillionUsd !== null ? sourceUrl : null,
      },
      inferenceProviders: ["OpenRouter"],
      executableInGateway: false,
      gatewayProviderId: null,
      gatewayModelId: null,
      verificationStatus: "verified_api",
      primarySource: "openrouter",
      sourceUrl,
      sources: [
        {
          engine: "openrouter",
          url: sourceUrl,
          retrievedAt,
          verificationStatus: "verified_api",
          title: item.name?.trim() || item.id,
        },
      ],
      retrievedAt,
      lastUpdatedAt,
    });
  }

  return { models, retrievedAt };
}
