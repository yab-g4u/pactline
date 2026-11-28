import type {
  CatalogSourceEngine,
  NormalizedCatalogModel,
  TaskCategory,
  VerificationStatus,
} from "./types";

const PROVIDER_ALIASES: Record<string, { id: string; name: string }> = {
  openai: { id: "openai", name: "OpenAI" },
  anthropic: { id: "anthropic", name: "Anthropic" },
  google: { id: "google", name: "Google" },
  "google-deepmind": { id: "google", name: "Google" },
  deepseek: { id: "deepseek", name: "DeepSeek" },
  "deepseek-ai": { id: "deepseek", name: "DeepSeek" },
  mistral: { id: "mistral", name: "Mistral AI" },
  mistralai: { id: "mistral", name: "Mistral AI" },
  xai: { id: "xai", name: "xAI" },
  "x-ai": { id: "xai", name: "xAI" },
  groq: { id: "groq", name: "Groq" },
  together: { id: "together", name: "Together AI" },
  togethercomputer: { id: "together", name: "Together AI" },
  "together-ai": { id: "together", name: "Together AI" },
  fireworks: { id: "fireworks", name: "Fireworks AI" },
  "fireworks-ai": { id: "fireworks", name: "Fireworks AI" },
  cerebras: { id: "cerebras", name: "Cerebras" },
  deepinfra: { id: "deepinfra", name: "DeepInfra" },
  replicate: { id: "replicate", name: "Replicate" },
  pollinations: { id: "pollinations", name: "Pollinations" },
  "meta-llama": { id: "meta", name: "Meta" },
  meta: { id: "meta", name: "Meta" },
  qwen: { id: "qwen", name: "Qwen" },
  cohere: { id: "cohere", name: "Cohere" },
  perplexity: { id: "perplexity", name: "Perplexity" },
  nvidia: { id: "nvidia", name: "NVIDIA" },
  microsoft: { id: "microsoft", name: "Microsoft" },
  amazon: { id: "amazon", name: "Amazon" },
  "hf-inference": { id: "huggingface", name: "Hugging Face" },
  huggingface: { id: "huggingface", name: "Hugging Face" },
};

const VERIFICATION_RANK: Record<VerificationStatus, number> = {
  gateway_verified: 3,
  verified_api: 2,
  discovered_unverified: 1,
};

const SOURCE_RANK: Record<CatalogSourceEngine, number> = {
  gateway: 4,
  openrouter: 3,
  huggingface: 2,
  searxng: 1,
};

export function canonicalizeProvider(rawProvider: string): { id: string; name: string } {
  const cleaned = rawProvider.trim().toLowerCase();
  if (!cleaned) {
    return { id: "unknown", name: "Unknown" };
  }
  const known = PROVIDER_ALIASES[cleaned];
  if (known) {
    return known;
  }
  const fallbackName = cleaned
    .split(/[-_]/g)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
  return { id: cleaned, name: fallbackName || cleaned };
}

export function canonicalizeModelId(rawModelId: string): string {
  const trimmed = rawModelId.trim();
  const slashIdx = trimmed.indexOf("/");
  const withoutPrefix = slashIdx >= 0 ? trimmed.slice(slashIdx + 1) : trimmed;
  return withoutPrefix
    .toLowerCase()
    .replace(/:free$/, "")
    .replace(/\s+/g, "-");
}

export function formatServingProviderName(raw: string): string {
  return canonicalizeProvider(raw).name;
}

export function normalizeTasks(rawTasks: string[]): TaskCategory[] {
  const set = new Set<TaskCategory>();
  for (const item of rawTasks) {
    const t = item.toLowerCase().trim();
    if (
      t === "chat" ||
      t === "conversational" ||
      t === "text-generation" ||
      t === "text2text-generation" ||
      t === "question-answering" ||
      t === "summarization"
    ) {
      set.add("chat");
    }
    if (t.includes("reason")) {
      set.add("reasoning");
    }
    if (t.includes("code") || t.includes("coding")) {
      set.add("coding");
    }
    if (
      t.includes("vision") ||
      t === "image-text-to-text" ||
      t === "image-to-text" ||
      t === "visual-question-answering"
    ) {
      set.add("vision");
    }
    if (t === "text-to-image" || t === "image-to-image" || t.includes("image-generation")) {
      set.add("image-generation");
    }
    if (
      t === "feature-extraction" ||
      t === "sentence-similarity" ||
      t === "text-ranking" ||
      t.includes("embed")
    ) {
      set.add("embeddings");
    }
    if (
      t.includes("audio") ||
      t.includes("speech") ||
      t === "automatic-speech-recognition" ||
      t === "text-to-speech"
    ) {
      set.add("audio");
    }
    if (t === "tools" || t === "tool_choice" || t === "tool-use" || t === "function-calling") {
      set.add("tool-use");
    }
    if (t === "low-latency" || t === "fast") {
      set.add("low-latency");
    }
  }
  return Array.from(set);
}

export function mergeCatalogModels(
  existing: NormalizedCatalogModel,
  incoming: NormalizedCatalogModel,
): NormalizedCatalogModel {
  const existingRank = VERIFICATION_RANK[existing.verificationStatus];
  const incomingRank = VERIFICATION_RANK[incoming.verificationStatus];
  const incomingPreferred =
    incomingRank > existingRank ||
    (incomingRank === existingRank &&
      SOURCE_RANK[incoming.primarySource] > SOURCE_RANK[existing.primarySource]);

  const primary = incomingPreferred ? incoming : existing;
  const secondary = incomingPreferred ? existing : incoming;

  const aliases = Array.from(
    new Set([existing.modelId, incoming.modelId, ...existing.aliases, ...incoming.aliases]),
  );
  const tasks = Array.from(new Set([...existing.tasks, ...incoming.tasks]));
  const inputModalities = Array.from(
    new Set([...existing.modalities.input, ...incoming.modalities.input]),
  );
  const outputModalities = Array.from(
    new Set([...existing.modalities.output, ...incoming.modalities.output]),
  );
  const inferenceProviders = Array.from(
    new Set([...existing.inferenceProviders, ...incoming.inferenceProviders]),
  );

  const sourceMap = new Map<string, NormalizedCatalogModel["sources"][number]>();
  for (const s of [...primary.sources, ...secondary.sources]) {
    const key = `${s.engine}::${s.url}`;
    if (!sourceMap.has(key)) {
      sourceMap.set(key, s);
    }
  }

  const pickNumber = (a: number | null, b: number | null): number | null =>
    a !== null ? a : b;

  const inputPrice =
    primary.pricing.inputPerMillionUsd !== null
      ? primary.pricing.inputPerMillionUsd
      : secondary.pricing.inputPerMillionUsd;
  const outputPrice =
    primary.pricing.outputPerMillionUsd !== null
      ? primary.pricing.outputPerMillionUsd
      : secondary.pricing.outputPerMillionUsd;
  const pricingSourceUrl =
    primary.pricing.inputPerMillionUsd !== null || primary.pricing.outputPerMillionUsd !== null
      ? primary.pricing.pricingSourceUrl
      : secondary.pricing.pricingSourceUrl;

  const newestUpdated =
    existing.lastUpdatedAt > incoming.lastUpdatedAt
      ? existing.lastUpdatedAt
      : incoming.lastUpdatedAt;

  return {
    uid: primary.uid,
    providerId: primary.providerId,
    providerName: primary.providerName,
    canonicalModelId: primary.canonicalModelId,
    modelId: primary.modelId,
    displayName: primary.displayName || secondary.displayName,
    aliases,
    description: primary.description ?? secondary.description,
    tasks,
    modalities: {
      input: inputModalities,
      output: outputModalities,
    },
    contextWindow: pickNumber(primary.contextWindow, secondary.contextWindow),
    maxOutputTokens: pickNumber(primary.maxOutputTokens, secondary.maxOutputTokens),
    pricing: {
      inputPerMillionUsd: inputPrice,
      outputPerMillionUsd: outputPrice,
      pricingSourceUrl,
    },
    inferenceProviders,
    executableInGateway: existing.executableInGateway || incoming.executableInGateway,
    gatewayProviderId: existing.gatewayProviderId ?? incoming.gatewayProviderId,
    gatewayModelId: existing.gatewayModelId ?? incoming.gatewayModelId,
    verificationStatus: primary.verificationStatus,
    primarySource: primary.primarySource,
    sourceUrl: primary.sourceUrl,
    sources: Array.from(sourceMap.values()),
    retrievedAt:
      existing.retrievedAt > incoming.retrievedAt ? existing.retrievedAt : incoming.retrievedAt,
    lastUpdatedAt: newestUpdated,
  };
}

export function deduplicateModels(
  records: NormalizedCatalogModel[],
): NormalizedCatalogModel[] {
  const byUid = new Map<string, NormalizedCatalogModel>();
  for (const record of records) {
    const existing = byUid.get(record.uid);
    if (!existing) {
      byUid.set(record.uid, record);
    } else {
      byUid.set(record.uid, mergeCatalogModels(existing, record));
    }
  }
  return Array.from(byUid.values());
}
