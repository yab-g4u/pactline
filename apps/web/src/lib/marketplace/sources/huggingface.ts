import {
  canonicalizeModelId,
  canonicalizeProvider,
  formatServingProviderName,
  normalizeTasks,
} from "../normalizer";
import type { NormalizedCatalogModel } from "../types";

const HF_QUERIES = [
  "https://huggingface.co/api/models?inference_provider=all&sort=downloads&direction=-1&limit=45&expand[]=inferenceProviderMapping&expand[]=pipeline_tag&expand[]=tags",
  "https://huggingface.co/api/models?inference_provider=together,groq,fireworks-ai,cerebras,deepinfra,replicate&sort=downloads&direction=-1&limit=45&expand[]=inferenceProviderMapping&expand[]=pipeline_tag&expand[]=tags",
];

interface HfProviderMappingItem {
  provider?: string;
  status?: string;
  task?: string;
}

interface HfModelRaw {
  id?: string;
  pipeline_tag?: string | null;
  tags?: unknown;
  lastModified?: string;
  inferenceProviderMapping?: HfProviderMappingItem[];
}

function inferModalitiesFromPipeline(
  pipelineTag: string | null | undefined,
): { input: string[]; output: string[] } {
  switch (pipelineTag) {
    case "text-generation":
    case "text2text-generation":
    case "conversational":
    case "question-answering":
    case "summarization":
      return { input: ["text"], output: ["text"] };
    case "image-text-to-text":
    case "visual-question-answering":
      return { input: ["text", "image"], output: ["text"] };
    case "image-to-text":
      return { input: ["image"], output: ["text"] };
    case "text-to-image":
      return { input: ["text"], output: ["image"] };
    case "image-to-image":
      return { input: ["image"], output: ["image"] };
    case "automatic-speech-recognition":
      return { input: ["audio"], output: ["text"] };
    case "text-to-speech":
      return { input: ["text"], output: ["audio"] };
    case "feature-extraction":
    case "sentence-similarity":
    case "text-ranking":
      return { input: ["text"], output: ["embedding"] };
    default:
      return { input: [], output: [] };
  }
}

export async function fetchHuggingFaceCatalog(
  timeoutMs = 10_000,
): Promise<{ models: NormalizedCatalogModel[]; retrievedAt: string }> {
  const retrievedAt = new Date().toISOString();
  const responses = await Promise.all(
    HF_QUERIES.map((url) =>
      fetch(url, {
        method: "GET",
        headers: {
          accept: "application/json",
          "user-agent": "Pactline-Catalog/1.0 (+https://pactline.local)",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(timeoutMs),
      }),
    ),
  );

  const byId = new Map<string, HfModelRaw>();
  for (const res of responses) {
    if (!res.ok) {
      throw new Error(`Hugging Face API returned HTTP ${res.status}`);
    }
    const items = (await res.json()) as unknown;
    if (!Array.isArray(items)) continue;
    for (const item of items as HfModelRaw[]) {
      if (item && typeof item.id === "string" && !byId.has(item.id)) {
        byId.set(item.id, item);
      }
    }
  }

  const models: NormalizedCatalogModel[] = [];

  for (const item of byId.values()) {
    if (!item.id) continue;
    const slashIdx = item.id.indexOf("/");
    const rawAuthor = slashIdx > 0 ? item.id.slice(0, slashIdx) : "huggingface";
    const { id: providerId, name: providerName } = canonicalizeProvider(rawAuthor);
    const canonicalModelId = canonicalizeModelId(item.id);
    const uid = `${providerId}::${canonicalModelId}`;

    const liveProviders = Array.isArray(item.inferenceProviderMapping)
      ? item.inferenceProviderMapping
          .filter((p) => typeof p.provider === "string" && p.status !== "error")
          .map((p) => formatServingProviderName(p.provider!))
      : [];

    const inferenceProviders = Array.from(
      new Set(liveProviders.length > 0 ? liveProviders : ["Hugging Face"]),
    );

    const mappingTasks = Array.isArray(item.inferenceProviderMapping)
      ? item.inferenceProviderMapping
          .map((p) => p.task)
          .filter((t): t is string => typeof t === "string")
      : [];
    const tagList = Array.isArray(item.tags)
      ? item.tags.filter((t): t is string => typeof t === "string")
      : [];

    const rawTaskHints = [
      ...(item.pipeline_tag ? [item.pipeline_tag] : []),
      ...mappingTasks,
      ...(tagList.some((t) => t === "code" || t.includes("coding")) ? ["coding"] : []),
    ];

    const tasks = normalizeTasks(rawTaskHints);
    const modalities = inferModalitiesFromPipeline(item.pipeline_tag);
    const sourceUrl = `https://huggingface.co/${item.id}`;
    const lastUpdatedAt =
      typeof item.lastModified === "string" && !Number.isNaN(Date.parse(item.lastModified))
        ? new Date(item.lastModified).toISOString()
        : retrievedAt;

    models.push({
      uid,
      providerId,
      providerName,
      canonicalModelId,
      modelId: item.id,
      displayName: slashIdx > 0 ? item.id.slice(slashIdx + 1) : item.id,
      aliases: [],
      description: item.pipeline_tag
        ? `Hugging Face ${item.pipeline_tag} model served via ${inferenceProviders.join(", ")}.`
        : null,
      tasks,
      modalities,
      // HF listing API does not expose context window or token pricing; keep null (unavailable).
      contextWindow: null,
      maxOutputTokens: null,
      pricing: {
        inputPerMillionUsd: null,
        outputPerMillionUsd: null,
        pricingSourceUrl: null,
      },
      inferenceProviders,
      executableInGateway: false,
      gatewayProviderId: null,
      gatewayModelId: null,
      verificationStatus: "verified_api",
      primarySource: "huggingface",
      sourceUrl,
      sources: [
        {
          engine: "huggingface",
          url: sourceUrl,
          retrievedAt,
          verificationStatus: "verified_api",
          title: item.id,
        },
      ],
      retrievedAt,
      lastUpdatedAt,
    });
  }

  return { models, retrievedAt };
}
