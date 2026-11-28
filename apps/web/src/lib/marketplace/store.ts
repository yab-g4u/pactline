import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type {
  CatalogSourceEngine,
  NormalizedCatalogModel,
  SourceIngestionState,
} from "./types";

export const CATALOG_TTL_MS = 15 * 60 * 1000;

export interface DiscoveredPageRecord {
  url: string;
  title: string | null;
  providerId: string;
}

export interface MarketplaceStoreState {
  version: 1;
  lastRefreshedAt: string | null;
  sources: Record<CatalogSourceEngine, SourceIngestionState>;
  modelsBySource: Record<CatalogSourceEngine, NormalizedCatalogModel[]>;
  mergedModels: NormalizedCatalogModel[];
  totalBeforeDedupe: number;
  discoveredPages: DiscoveredPageRecord[];
}

function defaultSources(): Record<CatalogSourceEngine, SourceIngestionState> {
  return {
    gateway: {
      engine: "gateway",
      label: "Pactline Gateway",
      enabled: true,
      status: "ok",
      modelCount: 0,
      lastFetchedAt: null,
      lastSuccessAt: null,
      error: null,
      note: "Executable models configured on Pactline Gateway.",
    },
    openrouter: {
      engine: "openrouter",
      label: "OpenRouter Models API",
      enabled: true,
      status: "unconfigured",
      modelCount: 0,
      lastFetchedAt: null,
      lastSuccessAt: null,
      error: null,
      note: "Structured catalog & per-token pricing feed.",
    },
    huggingface: {
      engine: "huggingface",
      label: "Hugging Face Hub",
      enabled: true,
      status: "unconfigured",
      modelCount: 0,
      lastFetchedAt: null,
      lastSuccessAt: null,
      error: null,
      note: "Inference provider mappings & task classifications.",
    },
    searxng: {
      engine: "searxng",
      label: "SearXNG Discovery",
      enabled: Boolean(process.env.SEARXNG_URL?.trim()),
      status: "unconfigured",
      modelCount: 0,
      lastFetchedAt: null,
      lastSuccessAt: null,
      error: null,
      note: "Secondary discovery engine for official provider documentation.",
    },
  };
}

function createEmptyState(): MarketplaceStoreState {
  return {
    version: 1,
    lastRefreshedAt: null,
    sources: defaultSources(),
    modelsBySource: {
      gateway: [],
      openrouter: [],
      huggingface: [],
      searxng: [],
    },
    mergedModels: [],
    totalBeforeDedupe: 0,
    discoveredPages: [],
  };
}

function resolveDataDir(): string {
  return (
    process.env.PACTLINE_DATA_DIR?.trim() ||
    path.join(os.tmpdir(), "pactline-workspace-data")
  );
}

function catalogFilePath(): string {
  return path.join(resolveDataDir(), "marketplace-catalog.json");
}

const globalForMarketplace = globalThis as typeof globalThis & {
  __pactlineMarketplaceState?: MarketplaceStoreState;
  __pactlineMarketplaceLoaded?: boolean;
  __pactlineMarketplaceRefreshPromise?: Promise<MarketplaceStoreState> | null;
  __pactlineMarketplaceSchedulerStarted?: boolean;
};

export function loadMarketplaceStore(): MarketplaceStoreState {
  if (globalForMarketplace.__pactlineMarketplaceLoaded && globalForMarketplace.__pactlineMarketplaceState) {
    return globalForMarketplace.__pactlineMarketplaceState;
  }

  let state = createEmptyState();
  try {
    const file = catalogFilePath();
    if (fs.existsSync(file)) {
      const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as Partial<MarketplaceStoreState>;
      if (parsed && parsed.version === 1 && Array.isArray(parsed.mergedModels)) {
        state = {
          version: 1,
          lastRefreshedAt: typeof parsed.lastRefreshedAt === "string" ? parsed.lastRefreshedAt : null,
          sources: {
            ...defaultSources(),
            ...(parsed.sources ?? {}),
          },
          modelsBySource: {
            gateway: parsed.modelsBySource?.gateway ?? [],
            openrouter: parsed.modelsBySource?.openrouter ?? [],
            huggingface: parsed.modelsBySource?.huggingface ?? [],
            searxng: parsed.modelsBySource?.searxng ?? [],
          },
          mergedModels: parsed.mergedModels,
          totalBeforeDedupe:
            typeof parsed.totalBeforeDedupe === "number"
              ? parsed.totalBeforeDedupe
              : parsed.mergedModels.length,
          discoveredPages: Array.isArray(parsed.discoveredPages) ? parsed.discoveredPages : [],
        };
      }
    }
  } catch {
    state = createEmptyState();
  }

  globalForMarketplace.__pactlineMarketplaceState = state;
  globalForMarketplace.__pactlineMarketplaceLoaded = true;
  return state;
}

export function saveMarketplaceStore(state: MarketplaceStoreState): void {
  globalForMarketplace.__pactlineMarketplaceState = state;
  globalForMarketplace.__pactlineMarketplaceLoaded = true;
  try {
    const dir = resolveDataDir();
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(catalogFilePath(), JSON.stringify(state, null, 2), "utf8");
  } catch {
    // Non-fatal if container filesystem is read-only; memory state remains current.
  }
}

export function getInFlightRefresh(): Promise<MarketplaceStoreState> | null {
  return globalForMarketplace.__pactlineMarketplaceRefreshPromise ?? null;
}

export function setInFlightRefresh(
  promise: Promise<MarketplaceStoreState> | null,
): void {
  globalForMarketplace.__pactlineMarketplaceRefreshPromise = promise;
}

export function isSchedulerStarted(): boolean {
  return Boolean(globalForMarketplace.__pactlineMarketplaceSchedulerStarted);
}

export function markSchedulerStarted(): void {
  globalForMarketplace.__pactlineMarketplaceSchedulerStarted = true;
}

export function resetMarketplaceStoreForTests(): void {
  globalForMarketplace.__pactlineMarketplaceState = createEmptyState();
  globalForMarketplace.__pactlineMarketplaceLoaded = false;
  globalForMarketplace.__pactlineMarketplaceRefreshPromise = null;
}
