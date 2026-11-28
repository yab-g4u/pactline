import type { ProviderId, ProviderProbe } from "../catalog";

export type CatalogSourceEngine = "gateway" | "openrouter" | "huggingface" | "searxng";

export type VerificationStatus =
  | "gateway_verified"
  | "verified_api"
  | "discovered_unverified";

export type TaskCategory =
  | "chat"
  | "reasoning"
  | "coding"
  | "vision"
  | "image-generation"
  | "embeddings"
  | "audio"
  | "tool-use"
  | "low-latency";

export interface SourceAttribution {
  engine: CatalogSourceEngine;
  url: string;
  retrievedAt: string;
  verificationStatus: VerificationStatus;
  title?: string;
}

export interface NormalizedCatalogModel {
  uid: string;
  providerId: string;
  providerName: string;
  canonicalModelId: string;
  modelId: string;
  displayName: string;
  aliases: string[];
  description: string | null;
  tasks: TaskCategory[];
  modalities: {
    input: string[];
    output: string[];
  };
  contextWindow: number | null;
  maxOutputTokens: number | null;
  pricing: {
    inputPerMillionUsd: number | null;
    outputPerMillionUsd: number | null;
    pricingSourceUrl: string | null;
  };
  inferenceProviders: string[];
  executableInGateway: boolean;
  gatewayProviderId: ProviderId | null;
  gatewayModelId: string | null;
  verificationStatus: VerificationStatus;
  primarySource: CatalogSourceEngine;
  sourceUrl: string;
  sources: SourceAttribution[];
  retrievedAt: string;
  lastUpdatedAt: string;
}

export interface PactlineMeasuredEvidence {
  gatewayConfigured: boolean;
  probeStatus: ProviderProbe["status"] | "external";
  probeLatencyMs: number | null;
  probeCheckedAt: string | null;
  probeError: string | null;
  sampleCount: number;
  avgLatencyMs: number | null;
  minLatencyMs: number | null;
  maxLatencyMs: number | null;
  avgTokensPerRun: number | null;
}

export interface MarketplaceModelView extends NormalizedCatalogModel {
  pactlineMeasured: PactlineMeasuredEvidence;
}

export interface SourceIngestionState {
  engine: CatalogSourceEngine;
  label: string;
  enabled: boolean;
  status: "ok" | "degraded" | "error" | "unconfigured";
  modelCount: number;
  lastFetchedAt: string | null;
  lastSuccessAt: string | null;
  error: string | null;
  note: string;
}

export interface MarketplaceProviderSummary {
  providerId: string;
  providerName: string;
  modelCount: number;
  executableCount: number;
  logoSrc: string | null;
  frameTone: "light" | "warm" | "dark" | "blue" | "navy" | "crimson" | null;
}

export interface MarketplaceCatalogSnapshot {
  models: MarketplaceModelView[];
  providers: MarketplaceProviderSummary[];
  sources: SourceIngestionState[];
  lastRefreshedAt: string | null;
  nextRefreshAt: string | null;
  cacheHit: boolean;
  totalBeforeDedupe: number;
  totalAfterDedupe: number;
}
