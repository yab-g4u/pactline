import {
  PROVIDERS,
  type ProbePoint,
  type ProviderCatalogEntry,
  type ProviderId,
  type ProviderProbe,
  type ProviderSnapshot,
} from "./catalog";

const PROBE_TIMEOUT_MS = 5_000;
const CACHE_TTL_MS = 20_000;
const HISTORY_LIMIT = 20;

interface ProbeCache {
  checkedAt: number;
  snapshots: ProviderSnapshot[];
}

let cache: ProbeCache | null = null;
const historyByProvider = new Map<ProviderId, ProbePoint[]>();

export function providerKey(provider: ProviderCatalogEntry): string | null {
  const keyName = provider.authEnvKey ?? provider.envKey;
  return keyName ? process.env[keyName]?.trim() || null : null;
}

export function isProviderConfigured(provider: ProviderCatalogEntry): boolean {
  return provider.keyless || providerKey(provider) !== null;
}

function withHistory(probe: ProviderProbe): ProviderProbe {
  if (!probe.measured || !probe.checkedAt) {
    return { ...probe, history: [] };
  }
  const point: ProbePoint = {
    checkedAt: probe.checkedAt,
    status: probe.status,
    latencyMs: probe.latencyMs,
  };
  const next = [...(historyByProvider.get(probe.providerId) ?? []), point].slice(-HISTORY_LIMIT);
  historyByProvider.set(probe.providerId, next);
  return { ...probe, history: next };
}

async function probeProvider(provider: ProviderCatalogEntry): Promise<ProviderSnapshot> {
  if (!isProviderConfigured(provider)) {
    return {
      provider,
      probe: {
        providerId: provider.id,
        configured: false,
        measured: false,
        status: "unconfigured",
        latencyMs: null,
        checkedAt: null,
        error: provider.envKey ? `${provider.envKey} is not set` : "Provider is not configured",
        history: [],
      },
    };
  }

  const startedAt = performance.now();
  const checkedAt = new Date().toISOString();
  const headers: Record<string, string> = { accept: "application/json" };
  const key = providerKey(provider);
  if (key) {
    headers.authorization = `Bearer ${key}`;
  }

  try {
    const response = await fetch(provider.modelsEndpoint, {
      method: "GET",
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
    });
    const latencyMs = Math.round(performance.now() - startedAt);
    if (!response.ok) {
      const body = (await response.text()).slice(0, 240);
      return {
        provider,
        probe: withHistory({
          providerId: provider.id,
          configured: true,
          measured: true,
          status: "degraded",
          latencyMs,
          checkedAt,
          error: `HTTP ${response.status}${body ? `: ${body}` : ""}`,
          history: [],
        }),
      };
    }
    await response.body?.cancel();
    return {
      provider,
      probe: withHistory({
        providerId: provider.id,
        configured: true,
        measured: true,
        status: "ok",
        latencyMs,
        checkedAt,
        error: null,
        history: [],
      }),
    };
  } catch (cause) {
    return {
      provider,
      probe: withHistory({
        providerId: provider.id,
        configured: true,
        measured: true,
        status: "error",
        latencyMs: Math.round(performance.now() - startedAt),
        checkedAt,
        error: cause instanceof Error ? cause.message : String(cause),
        history: [],
      }),
    };
  }
}

export async function getProviderSnapshots(refresh = false): Promise<{
  checkedAt: string;
  snapshots: ProviderSnapshot[];
}> {
  const now = Date.now();
  if (!refresh && cache && now - cache.checkedAt < CACHE_TTL_MS) {
    return {
      checkedAt: new Date(cache.checkedAt).toISOString(),
      snapshots: cache.snapshots,
    };
  }

  const snapshots = await Promise.all(PROVIDERS.map((provider) => probeProvider(provider)));
  cache = { checkedAt: now, snapshots };
  return { checkedAt: new Date(now).toISOString(), snapshots };
}

export function resetProbeCache(): void {
  cache = null;
}

export function resetProbeHistory(): void {
  historyByProvider.clear();
}
