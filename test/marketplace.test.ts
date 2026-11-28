import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { filterMarketplaceModels } from "../apps/web/src/lib/marketplace/ingest.js";
import { FEATURED_PROVIDER_IDS, getProviderLogo } from "../apps/web/src/lib/marketplace/logos.js";
import {
  canonicalizeModelId,
  canonicalizeProvider,
  deduplicateModels,
} from "../apps/web/src/lib/marketplace/normalizer.js";
import {
  runSearxngDiscovery,
  validateDiscoveryPageUrl,
} from "../apps/web/src/lib/marketplace/searxng.js";
import { getGatewayCatalogModels } from "../apps/web/src/lib/marketplace/sources/gateway.js";
import type {
  MarketplaceModelView,
  NormalizedCatalogModel,
} from "../apps/web/src/lib/marketplace/types.js";

test("all 12 featured providers map to existing static PNG logos", () => {
  assert.equal(FEATURED_PROVIDER_IDS.length, 12);
  for (const providerId of FEATURED_PROVIDER_IDS) {
    const logo = getProviderLogo(providerId);
    assert.ok(logo, `Missing logo spec for ${providerId}`);
    const publicFile = path.join(process.cwd(), "apps/web/public", logo.src);
    assert.ok(fs.existsSync(publicFile), `Missing asset file: ${publicFile}`);
  }
});

test("canonicalizer normalizes provider aliases and model IDs", () => {
  assert.deepEqual(canonicalizeProvider("x-ai"), { id: "xai", name: "xAI" });
  assert.deepEqual(canonicalizeProvider("mistralai"), { id: "mistral", name: "Mistral AI" });
  assert.deepEqual(canonicalizeProvider("together-ai"), { id: "together", name: "Together AI" });
  assert.equal(canonicalizeModelId("openai/gpt-4.1-mini:free"), "gpt-4.1-mini");
  assert.equal(canonicalizeModelId("deepseek-ai/DeepSeek-R1"), "deepseek-r1");
});

test("deduplicateModels merges sources without fabricating missing pricing", () => {
  const gatewayModels = getGatewayCatalogModels("2026-01-01T00:00:00.000Z");
  const openrouterGpt41Mini: NormalizedCatalogModel = {
    uid: "openai::gpt-4.1-mini",
    providerId: "openai",
    providerName: "OpenAI",
    canonicalModelId: "gpt-4.1-mini",
    modelId: "openai/gpt-4.1-mini",
    displayName: "OpenAI: GPT-4.1 Mini",
    aliases: ["openai/gpt-4.1-mini"],
    description: "Fast balanced coding and chat model.",
    tasks: ["chat", "coding", "tool-use"],
    modalities: { input: ["text", "image"], output: ["text"] },
    contextWindow: 1_047_576,
    maxOutputTokens: 32_768,
    pricing: {
      inputPerMillionUsd: 0.4,
      outputPerMillionUsd: 1.6,
      pricingSourceUrl: "https://openrouter.ai/models/openai/gpt-4.1-mini",
    },
    inferenceProviders: ["OpenRouter"],
    executableInGateway: false,
    gatewayProviderId: null,
    gatewayModelId: null,
    verificationStatus: "verified_api",
    primarySource: "openrouter",
    sourceUrl: "https://openrouter.ai/models/openai/gpt-4.1-mini",
    sources: [
      {
        engine: "openrouter",
        url: "https://openrouter.ai/models/openai/gpt-4.1-mini",
        retrievedAt: "2026-01-02T00:00:00.000Z",
        verificationStatus: "verified_api",
      },
    ],
    retrievedAt: "2026-01-02T00:00:00.000Z",
    lastUpdatedAt: "2026-01-02T00:00:00.000Z",
  };

  const hfUnknownPriceModel: NormalizedCatalogModel = {
    uid: "deepseek::deepseek-r1",
    providerId: "deepseek",
    providerName: "DeepSeek",
    canonicalModelId: "deepseek-r1",
    modelId: "deepseek-ai/DeepSeek-R1",
    displayName: "DeepSeek-R1",
    aliases: [],
    description: "Reasoning model served on Together AI and Fireworks AI.",
    tasks: ["chat", "reasoning"],
    modalities: { input: ["text"], output: ["text"] },
    contextWindow: null,
    maxOutputTokens: null,
    pricing: {
      inputPerMillionUsd: null,
      outputPerMillionUsd: null,
      pricingSourceUrl: null,
    },
    inferenceProviders: ["Together AI", "Fireworks AI"],
    executableInGateway: false,
    gatewayProviderId: null,
    gatewayModelId: null,
    verificationStatus: "verified_api",
    primarySource: "huggingface",
    sourceUrl: "https://huggingface.co/deepseek-ai/DeepSeek-R1",
    sources: [
      {
        engine: "huggingface",
        url: "https://huggingface.co/deepseek-ai/DeepSeek-R1",
        retrievedAt: "2026-01-02T00:00:00.000Z",
        verificationStatus: "verified_api",
      },
    ],
    retrievedAt: "2026-01-02T00:00:00.000Z",
    lastUpdatedAt: "2026-01-02T00:00:00.000Z",
  };

  const merged = deduplicateModels([
    ...gatewayModels,
    openrouterGpt41Mini,
    hfUnknownPriceModel,
  ]);

  const gpt41Mini = merged.find((m) => m.uid === "openai::gpt-4.1-mini");
  assert.ok(gpt41Mini);
  assert.equal(gpt41Mini.executableInGateway, true);
  assert.equal(gpt41Mini.verificationStatus, "gateway_verified");
  assert.equal(gpt41Mini.sources.length, 2);
  assert.ok(gpt41Mini.tasks.includes("tool-use"));
  assert.equal(gpt41Mini.maxOutputTokens, 32_768);

  const deepseekR1 = merged.find((m) => m.uid === "deepseek::deepseek-r1");
  assert.ok(deepseekR1);
  assert.equal(deepseekR1.pricing.inputPerMillionUsd, null);
  assert.equal(deepseekR1.pricing.outputPerMillionUsd, null);
  assert.equal(deepseekR1.contextWindow, null);
});

test("SearXNG discovery URL validator blocks private IPs, HTTP, and unallowlisted domains", () => {
  assert.equal(validateDiscoveryPageUrl("http://openai.com/api/pricing/"), null);
  assert.equal(validateDiscoveryPageUrl("https://127.0.0.1/models"), null);
  assert.equal(validateDiscoveryPageUrl("https://169.254.169.254/latest/meta-data"), null);
  assert.equal(validateDiscoveryPageUrl("https://random-blog.example.com/models"), null);

  const okDoc = validateDiscoveryPageUrl("https://docs.mistral.ai/getting-started/models/");
  assert.ok(okDoc);
  assert.equal(okDoc.providerId, "mistral");
});

test("SearXNG discovery reports unconfigured honestly when SEARXNG_URL is absent", async () => {
  const prev = process.env.SEARXNG_URL;
  delete process.env.SEARXNG_URL;
  try {
    const res = await runSearxngDiscovery();
    assert.equal(res.status, "unconfigured");
    assert.equal(res.models.length, 0);
  } finally {
    if (prev !== undefined) {
      process.env.SEARXNG_URL = prev;
    }
  }
});

test("filterMarketplaceModels filters by serving provider, task, context, and executable flag", () => {
  const baseMeasured = {
    gatewayConfigured: false,
    probeStatus: "external" as const,
    probeLatencyMs: null,
    probeCheckedAt: null,
    probeError: null,
    sampleCount: 0,
    avgLatencyMs: null,
    minLatencyMs: null,
    maxLatencyMs: null,
    avgTokensPerRun: null,
  };

  const models: MarketplaceModelView[] = [
    {
      ...getGatewayCatalogModels()[1]!,
      pactlineMeasured: { ...baseMeasured, gatewayConfigured: true, probeStatus: "ok", probeLatencyMs: 95 },
    },
    {
      uid: "meta::llama-3.3-70b-instruct",
      providerId: "meta",
      providerName: "Meta",
      canonicalModelId: "llama-3.3-70b-instruct",
      modelId: "meta-llama/Llama-3.3-70B-Instruct",
      displayName: "Llama 3.3 70B Instruct",
      aliases: [],
      description: "Served on Cerebras and DeepInfra",
      tasks: ["chat", "coding"],
      modalities: { input: ["text"], output: ["text"] },
      contextWindow: 131_072,
      maxOutputTokens: null,
      pricing: { inputPerMillionUsd: null, outputPerMillionUsd: null, pricingSourceUrl: null },
      inferenceProviders: ["Cerebras", "DeepInfra"],
      executableInGateway: false,
      gatewayProviderId: null,
      gatewayModelId: null,
      verificationStatus: "verified_api",
      primarySource: "huggingface",
      sourceUrl: "https://huggingface.co/meta-llama/Llama-3.3-70B-Instruct",
      sources: [
        {
          engine: "huggingface",
          url: "https://huggingface.co/meta-llama/Llama-3.3-70B-Instruct",
          retrievedAt: "2026-01-01T00:00:00.000Z",
          verificationStatus: "verified_api",
        },
      ],
      retrievedAt: "2026-01-01T00:00:00.000Z",
      lastUpdatedAt: "2026-01-01T00:00:00.000Z",
      pactlineMeasured: baseMeasured,
    },
  ];

  assert.equal(filterMarketplaceModels(models, { provider: "cerebras" }).length, 1);
  assert.equal(filterMarketplaceModels(models, { executableOnly: true }).length, 1);
  assert.equal(filterMarketplaceModels(models, { pricing: "verified" }).length, 1);
  assert.equal(filterMarketplaceModels(models, { task: "coding", minContext: 128_000 }).length, 2);
});
