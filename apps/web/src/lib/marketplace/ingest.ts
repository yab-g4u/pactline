import { getMeasuredModelStats } from "../mcp/store";
import { getProviderSnapshots } from "../provider-probe";
import { FEATURED_PROVIDER_IDS, getProviderLogo } from "./logos";
import { canonicalizeProvider, deduplicateModels } from "./normalizer";
import { runSearxngDiscovery } from "./searxng";
import { getGatewayCatalogModels } from "./sources/gateway";
import { fetchHuggingFaceCatalog } from "./sources/huggingface";
import { fetchOpenRouterCatalog } from "./sources/openrouter";
import {
  CATALOG_TTL_MS,
  getInFlightRefresh,
  isSchedulerStarted,
  loadMarketplaceStore,
  markSchedulerStarted,
  saveMarketplaceStore,
  setInFlightRefresh,
  type MarketplaceStoreState,
} from "./store";
import type {
  CatalogSourceEngine,
  MarketplaceCatalogSnapshot,
  MarketplaceModelView,
  MarketplaceProviderSummary,
  NormalizedCatalogModel,
  SourceIngestionState,
  TaskCategory,
  VerificationStatus,
} from "./types";

const VERIFICATION_ORDER: Record<VerificationStatus, number> = {
  gateway_verified: 3,
  verified_api: 2,
  discovered_unverified: 1,
};

function sortCatalogModels(models: NormalizedCatalogModel[]): NormalizedCatalogModel[] {
  const featuredRank = new Map<string, number>();
  FEATURED_PROVIDER_IDS.forEach((id, idx) => featuredRank.set(id, idx));

  return [...models].sort((a, b) => {
    if (a.executableInGateway !== b.executableInGateway) {
      return a.executableInGateway ? -1 : 1;
    }
    const vDiff = VERIFICATION_ORDER[b.verificationStatus] - VERIFICATION_ORDER[a.verificationStatus];
    if (vDiff !== 0) return vDiff;

    const aFeatured = featuredRank.get(a.providerId) ?? 999;
    const bFeatured = featuredRank.get(b.providerId) ?? 999;
    if (aFeatured !== bFeatured) return aFeatured - bFeatured;

    const aHasPrice = a.pricing.inputPerMillionUsd !== null ? 0 : 1;
    const bHasPrice = b.pricing.inputPerMillionUsd !== null ? 0 : 1;
    if (aHasPrice !== bHasPrice) return aHasPrice - bHasPrice;

    return a.displayName.localeCompare(b.displayName);
  });
}

async function performIngestion(discoveryQuery?: string): Promise<MarketplaceStoreState> {
  const prev = loadMarketplaceStore();
  const nowIso = new Date().toISOString();

  const gatewayModels = getGatewayCatalogModels(nowIso);
  const nextSources: Record<CatalogSourceEngine, SourceIngestionState> = {
    ...prev.sources,
    gateway: {
      engine: "gateway",
      label: "Pactline Gateway",
      enabled: true,
      status: "ok",
      modelCount: gatewayModels.length,
      lastFetchedAt: nowIso,
      lastSuccessAt: nowIso,
      error: null,
      note: `${gatewayModels.length} directly executable models on Pactline Gateway.`,
    },
  };

  const nextModelsBySource: Record<CatalogSourceEngine, NormalizedCatalogModel[]> = {
    ...prev.modelsBySource,
    gateway: gatewayModels,
  };

  const [openrouterResult, hfResult, searxngResult] = await Promise.allSettled([
    fetchOpenRouterCatalog(),
    fetchHuggingFaceCatalog(),
    runSearxngDiscovery(discoveryQuery),
  ]);

  if (openrouterResult.status === "fulfilled") {
    const { models, retrievedAt } = openrouterResult.value;
    nextModelsBySource.openrouter = models;
    nextSources.openrouter = {
      engine: "openrouter",
      label: "OpenRouter Models API",
      enabled: true,
      status: "ok",
      modelCount: models.length,
      lastFetchedAt: nowIso,
      lastSuccessAt: retrievedAt,
      error: null,
      note: `${models.length} structured model records with API-published pricing & context.`,
    };
  } else {
    const errMsg =
      openrouterResult.reason instanceof Error
        ? openrouterResult.reason.message
        : String(openrouterResult.reason);
    const cachedCount = prev.modelsBySource.openrouter.length;
    nextSources.openrouter = {
      ...prev.sources.openrouter,
      engine: "openrouter",
      label: "OpenRouter Models API",
      enabled: true,
      status: cachedCount > 0 ? "degraded" : "error",
      modelCount: cachedCount,
      lastFetchedAt: nowIso,
      error: errMsg,
      note:
        cachedCount > 0
          ? `Upstream refresh failed; retaining ${cachedCount} cached OpenRouter records.`
          : "OpenRouter catalog fetch failed.",
    };
  }

  if (hfResult.status === "fulfilled") {
    const { models, retrievedAt } = hfResult.value;
    nextModelsBySource.huggingface = models;
    nextSources.huggingface = {
      engine: "huggingface",
      label: "Hugging Face Hub",
      enabled: true,
      status: "ok",
      modelCount: models.length,
      lastFetchedAt: nowIso,
      lastSuccessAt: retrievedAt,
      error: null,
      note: `${models.length} models mapped with active inference providers & task pipelines.`,
    };
  } else {
    const errMsg =
      hfResult.reason instanceof Error ? hfResult.reason.message : String(hfResult.reason);
    const cachedCount = prev.modelsBySource.huggingface.length;
    nextSources.huggingface = {
      ...prev.sources.huggingface,
      engine: "huggingface",
      label: "Hugging Face Hub",
      enabled: true,
      status: cachedCount > 0 ? "degraded" : "error",
      modelCount: cachedCount,
      lastFetchedAt: nowIso,
      error: errMsg,
      note:
        cachedCount > 0
          ? `Upstream refresh failed; retaining ${cachedCount} cached Hugging Face records.`
          : "Hugging Face Hub fetch failed.",
    };
  }

  let discoveredPages = prev.discoveredPages;
  if (searxngResult.status === "fulfilled") {
    const res = searxngResult.value;
    if (res.status === "ok") {
      nextModelsBySource.searxng = res.models;
      discoveredPages = res.discoveredPages;
      nextSources.searxng = {
        engine: "searxng",
        label: "SearXNG Discovery",
        enabled: true,
        status: "ok",
        modelCount: res.models.length,
        lastFetchedAt: nowIso,
        lastSuccessAt: nowIso,
        error: null,
        note: res.note,
      };
    } else if (res.status === "unconfigured") {
      nextModelsBySource.searxng = [];
      nextSources.searxng = {
        engine: "searxng",
        label: "SearXNG Discovery",
        enabled: false,
        status: "unconfigured",
        modelCount: 0,
        lastFetchedAt: nowIso,
        lastSuccessAt: prev.sources.searxng.lastSuccessAt,
        error: null,
        note: res.note,
      };
    } else {
      const cachedCount = prev.modelsBySource.searxng.length;
      nextSources.searxng = {
        engine: "searxng",
        label: "SearXNG Discovery",
        enabled: true,
        status: cachedCount > 0 ? "degraded" : "error",
        modelCount: cachedCount,
        lastFetchedAt: nowIso,
        lastSuccessAt: prev.sources.searxng.lastSuccessAt,
        error: res.error,
        note: res.note,
      };
    }
  } else {
    const errMsg =
      searxngResult.reason instanceof Error
        ? searxngResult.reason.message
        : String(searxngResult.reason);
    nextSources.searxng = {
      ...prev.sources.searxng,
      engine: "searxng",
      label: "SearXNG Discovery",
      status: "error",
      lastFetchedAt: nowIso,
      error: errMsg,
      note: "SearXNG discovery encountered an unexpected error.",
    };
  }

  const allRaw = [
    ...nextModelsBySource.gateway,
    ...nextModelsBySource.openrouter,
    ...nextModelsBySource.huggingface,
    ...nextModelsBySource.searxng,
  ];

  const mergedModels = sortCatalogModels(deduplicateModels(allRaw));

  const nextState: MarketplaceStoreState = {
    version: 1,
    lastRefreshedAt: nowIso,
    sources: nextSources,
    modelsBySource: nextModelsBySource,
    mergedModels,
    totalBeforeDedupe: allRaw.length,
    discoveredPages,
  };

  saveMarketplaceStore(nextState);
  return nextState;
}

export async function ingestMarketplaceCatalog(options?: {
  forceRefresh?: boolean;
  discoveryQuery?: string;
}): Promise<MarketplaceStoreState> {
  const current = loadMarketplaceStore();
  const stale =
    !current.lastRefreshedAt ||
    Date.now() - Date.parse(current.lastRefreshedAt) >= CATALOG_TTL_MS;

  if (!options?.forceRefresh && !options?.discoveryQuery && !stale && current.mergedModels.length > 0) {
    return current;
  }

  const inFlight = getInFlightRefresh();
  if (inFlight && !options?.discoveryQuery) {
    return inFlight;
  }

  const promise = performIngestion(options?.discoveryQuery).finally(() => {
    setInFlightRefresh(null);
  });
  if (!options?.discoveryQuery) {
    setInFlightRefresh(promise);
  }
  return promise;
}

export function startCatalogScheduler(): void {
  if (process.env.NODE_ENV === "test" || isSchedulerStarted()) {
    return;
  }
  markSchedulerStarted();
  const timer = setInterval(() => {
    void ingestMarketplaceCatalog({ forceRefresh: true }).catch(() => {
      // Background refresh failure is recorded in source ingestion state.
    });
  }, CATALOG_TTL_MS);
  if (typeof timer.unref === "function") {
    timer.unref();
  }
}

export function modelMatchesProvider(
  model: Pick<NormalizedCatalogModel, "providerId" | "inferenceProviders">,
  targetProviderId: string,
): boolean {
  const needle = targetProviderId.toLowerCase();
  if (model.providerId.toLowerCase() === needle) {
    return true;
  }
  return model.inferenceProviders.some((sp) => {
    const cleaned = sp.replace(/\s*\(Pactline Gateway\)$/i, "").trim();
    return canonicalizeProvider(cleaned).id === needle;
  });
}

function buildProviderSummaries(
  models: MarketplaceModelView[],
): MarketplaceProviderSummary[] {
  const providerMap = new Map<
    string,
    {
      providerId: string;
      providerName: string;
      modelUids: Set<string>;
      execUids: Set<string>;
    }
  >();

  const ensureEntry = (id: string, name: string) => {
    let entry = providerMap.get(id);
    if (!entry) {
      entry = {
        providerId: id,
        providerName: name,
        modelUids: new Set(),
        execUids: new Set(),
      };
      providerMap.set(id, entry);
    }
    return entry;
  };

  for (const featuredId of FEATURED_PROVIDER_IDS) {
    const logo = getProviderLogo(featuredId);
    if (logo) {
      ensureEntry(logo.providerId, logo.displayName);
    }
  }

  for (const m of models) {
    const authorEntry = ensureEntry(m.providerId, m.providerName);
    authorEntry.modelUids.add(m.uid);
    if (m.executableInGateway) {
      authorEntry.execUids.add(m.uid);
    }

    for (const sp of m.inferenceProviders) {
      const cleaned = sp.replace(/\s*\(Pactline Gateway\)$/i, "").trim();
      const canonical = canonicalizeProvider(cleaned);
      if (canonical.id !== "unknown" && canonical.id !== "openrouter") {
        const spEntry = ensureEntry(canonical.id, canonical.name);
        spEntry.modelUids.add(m.uid);
        if (m.executableInGateway && m.gatewayProviderId === canonical.id) {
          spEntry.execUids.add(m.uid);
        }
      }
    }
  }

  const featuredOrder = new Map<string, number>();
  FEATURED_PROVIDER_IDS.forEach((id, idx) => featuredOrder.set(id, idx));

  return Array.from(providerMap.values())
    .sort((a, b) => {
      const aFeat = featuredOrder.get(a.providerId) ?? 999;
      const bFeat = featuredOrder.get(b.providerId) ?? 999;
      if (aFeat !== bFeat) return aFeat - bFeat;
      return b.modelUids.size - a.modelUids.size || a.providerName.localeCompare(b.providerName);
    })
    .map((entry) => {
      const logo = getProviderLogo(entry.providerId);
      return {
        providerId: entry.providerId,
        providerName: logo?.displayName ?? entry.providerName,
        modelCount: entry.modelUids.size,
        executableCount: entry.execUids.size,
        logoSrc: logo?.src ?? null,
        frameTone: logo?.frameTone ?? null,
      };
    });
}

export async function getMarketplaceSnapshot(options?: {
  refresh?: boolean;
  discoveryQuery?: string;
}): Promise<MarketplaceCatalogSnapshot> {
  startCatalogScheduler();

  let state = loadMarketplaceStore();
  const isEmpty = state.mergedModels.length === 0 || !state.lastRefreshedAt;
  const isStale =
    !state.lastRefreshedAt ||
    Date.now() - Date.parse(state.lastRefreshedAt) >= CATALOG_TTL_MS;

  let cacheHit = true;

  if (options?.refresh || options?.discoveryQuery || isEmpty) {
    state = await ingestMarketplaceCatalog({
      forceRefresh: true,
      discoveryQuery: options?.discoveryQuery,
    });
    cacheHit = false;
  } else if (isStale) {
    // Serve stale snapshot immediately and trigger background refresh.
    void ingestMarketplaceCatalog({ forceRefresh: true }).catch(() => {});
  }

  const { snapshots } = await getProviderSnapshots(Boolean(options?.refresh));
  const snapshotByProviderId = new Map(snapshots.map((s) => [s.provider.id, s]));

  const models: MarketplaceModelView[] = state.mergedModels.map((model) => {
    if (model.executableInGateway && model.gatewayProviderId) {
      const snap = snapshotByProviderId.get(model.gatewayProviderId);
      const stats = getMeasuredModelStats(
        model.gatewayModelId ?? model.modelId,
        model.gatewayProviderId,
      );
      return {
        ...model,
        pactlineMeasured: {
          gatewayConfigured: snap?.probe.configured ?? false,
          probeStatus: snap?.probe.status ?? "unconfigured",
          probeLatencyMs: snap?.probe.latencyMs ?? null,
          probeCheckedAt: snap?.probe.checkedAt ?? null,
          probeError: snap?.probe.error ?? null,
          sampleCount: stats.sampleCount,
          avgLatencyMs: stats.avgLatencyMs,
          minLatencyMs: stats.minLatencyMs,
          maxLatencyMs: stats.maxLatencyMs,
          avgTokensPerRun: stats.avgTokensPerRun,
        },
      };
    }

    return {
      ...model,
      pactlineMeasured: {
        gatewayConfigured: false,
        probeStatus: "external",
        probeLatencyMs: null,
        probeCheckedAt: null,
        probeError: null,
        sampleCount: 0,
        avgLatencyMs: null,
        minLatencyMs: null,
        maxLatencyMs: null,
        avgTokensPerRun: null,
      },
    };
  });

  const nextRefreshAt = state.lastRefreshedAt
    ? new Date(Date.parse(state.lastRefreshedAt) + CATALOG_TTL_MS).toISOString()
    : null;

  return {
    models,
    providers: buildProviderSummaries(models),
    sources: [
      state.sources.gateway,
      state.sources.openrouter,
      state.sources.huggingface,
      state.sources.searxng,
    ],
    lastRefreshedAt: state.lastRefreshedAt,
    nextRefreshAt,
    cacheHit,
    totalBeforeDedupe: state.totalBeforeDedupe,
    totalAfterDedupe: models.length,
  };
}

export interface MarketplaceFilterParams {
  q?: string;
  provider?: string;
  task?: TaskCategory | "all";
  modality?: string;
  source?: CatalogSourceEngine | "all";
  verification?: VerificationStatus | "all";
  pricing?: "all" | "free" | "budget" | "verified";
  minContext?: number;
  executableOnly?: boolean;
}

export function filterMarketplaceModels(
  models: MarketplaceModelView[],
  filters: MarketplaceFilterParams,
): MarketplaceModelView[] {
  const q = filters.q?.trim().toLowerCase() ?? "";
  const provider = filters.provider?.trim().toLowerCase() ?? "all";
  const task = filters.task ?? "all";
  const modality = filters.modality?.trim().toLowerCase() ?? "all";
  const source = filters.source ?? "all";
  const verification = filters.verification ?? "all";
  const pricing = filters.pricing ?? "all";
  const minContext = filters.minContext ?? 0;

  return models.filter((m) => {
    if (provider !== "all" && !modelMatchesProvider(m, provider)) {
      return false;
    }
    if (task !== "all" && !m.tasks.includes(task)) {
      return false;
    }
    if (
      modality !== "all" &&
      !m.modalities.input.includes(modality) &&
      !m.modalities.output.includes(modality)
    ) {
      return false;
    }
    if (source !== "all" && !m.sources.some((s) => s.engine === source)) {
      return false;
    }
    if (verification !== "all" && m.verificationStatus !== verification) {
      return false;
    }
    if (filters.executableOnly && !m.executableInGateway) {
      return false;
    }
    if (minContext > 0 && (m.contextWindow === null || m.contextWindow < minContext)) {
      return false;
    }

    const inPrice = m.pricing.inputPerMillionUsd;
    const outPrice = m.pricing.outputPerMillionUsd;
    if (pricing === "free") {
      if (inPrice !== 0 || (outPrice !== null && outPrice !== 0)) {
        return false;
      }
    } else if (pricing === "budget") {
      if (inPrice === null || outPrice === null) return false;
      const blended = (inPrice + outPrice) / 2;
      if (blended <= 0 || blended > 1) return false;
    } else if (pricing === "verified") {
      if (inPrice === null && outPrice === null) return false;
    }

    if (!q) return true;
    return (
      m.displayName.toLowerCase().includes(q) ||
      m.modelId.toLowerCase().includes(q) ||
      m.canonicalModelId.toLowerCase().includes(q) ||
      m.providerName.toLowerCase().includes(q) ||
      m.tasks.some((t) => t.toLowerCase().includes(q)) ||
      m.inferenceProviders.some((sp) => sp.toLowerCase().includes(q)) ||
      (m.description?.toLowerCase().includes(q) ?? false)
    );
  });
}
