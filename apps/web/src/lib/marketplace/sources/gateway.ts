import { PROVIDERS } from "../../catalog";
import { canonicalizeModelId, normalizeTasks } from "../normalizer";
import type { NormalizedCatalogModel } from "../types";

const KNOWN_GATEWAY_CONTEXT_WINDOWS: Record<string, number> = {
  "openai::gpt-4.1": 1_047_576,
  "openai::gpt-4.1-mini": 1_047_576,
  "groq::llama-3.3-70b-versatile": 131_072,
  "groq::llama-3.1-8b-instant": 131_072,
};

export function getGatewayCatalogModels(retrievedAt = new Date().toISOString()): NormalizedCatalogModel[] {
  const models: NormalizedCatalogModel[] = [];

  for (const provider of PROVIDERS) {
    for (const model of provider.models) {
      const canonicalModelId = canonicalizeModelId(model.id);
      const uid = `${provider.id}::${canonicalModelId}`;
      const contextWindow = KNOWN_GATEWAY_CONTEXT_WINDOWS[uid] ?? null;

      models.push({
        uid,
        providerId: provider.id,
        providerName: provider.name,
        canonicalModelId,
        modelId: model.id,
        displayName: model.label,
        aliases: [],
        description: provider.description,
        tasks: normalizeTasks([...model.capabilities]),
        modalities: {
          input: ["text"],
          output: ["text"],
        },
        contextWindow,
        maxOutputTokens: null,
        pricing: {
          inputPerMillionUsd: model.inputPerMillionUsd,
          outputPerMillionUsd: model.outputPerMillionUsd,
          pricingSourceUrl: provider.pricingSourceUrl,
        },
        inferenceProviders: [`${provider.name} (Pactline Gateway)`],
        executableInGateway: true,
        gatewayProviderId: provider.id,
        gatewayModelId: model.id,
        verificationStatus: "gateway_verified",
        primarySource: "gateway",
        sourceUrl: provider.pricingSourceUrl,
        sources: [
          {
            engine: "gateway",
            url: provider.pricingSourceUrl,
            retrievedAt,
            verificationStatus: "gateway_verified",
            title: `${provider.name} Official Pricing`,
          },
        ],
        retrievedAt,
        lastUpdatedAt: retrievedAt,
      });
    }
  }

  return models;
}
