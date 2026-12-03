export interface RateLimitConfig {
  bucket: string;
  limit: number;
  windowMs: number;
}

export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAtMs: number;
  retryAfterSeconds: number;
}

interface BucketWindow {
  timestamps: number[];
  lastSeen: number;
}

const globalForRateLimit = globalThis as typeof globalThis & {
  __bidboxRateLimitStore?: Map<string, BucketWindow>;
};

function getStore(): Map<string, BucketWindow> {
  if (!globalForRateLimit.__bidboxRateLimitStore) {
    globalForRateLimit.__bidboxRateLimitStore = new Map();
  }
  return globalForRateLimit.__bidboxRateLimitStore;
}

export function extractClientKey(request: Request): string {
  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) {
    const first = fwd.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 64);
  const host = request.headers.get("host")?.trim();
  return host ? `host:${host.slice(0, 64)}` : "local";
}

export function checkRateLimit(
  clientKey: string,
  config: RateLimitConfig,
  nowMs = Date.now(),
): RateLimitDecision {
  const store = getStore();
  const key = `${config.bucket}:${clientKey}`;
  const cutoff = nowMs - config.windowMs;

  let entry = store.get(key);
  if (!entry) {
    entry = { timestamps: [], lastSeen: nowMs };
  }

  entry.timestamps = entry.timestamps.filter((ts) => ts > cutoff);
  entry.lastSeen = nowMs;

  if (entry.timestamps.length >= config.limit) {
    const oldest = entry.timestamps[0] ?? nowMs;
    const resetAtMs = oldest + config.windowMs;
    const retryAfterSeconds = Math.max(1, Math.ceil((resetAtMs - nowMs) / 1000));
    store.set(key, entry);
    return {
      allowed: false,
      limit: config.limit,
      remaining: 0,
      resetAtMs,
      retryAfterSeconds,
    };
  }

  entry.timestamps.push(nowMs);
  store.set(key, entry);

  // Evict stale entries if store grows large
  if (store.size > 2000) {
    for (const [k, v] of store.entries()) {
      if (nowMs - v.lastSeen > config.windowMs * 4) {
        store.delete(k);
      }
      if (store.size <= 1500) break;
    }
  }

  const oldest = entry.timestamps[0] ?? nowMs;
  const resetAtMs = oldest + config.windowMs;
  return {
    allowed: true,
    limit: config.limit,
    remaining: Math.max(0, config.limit - entry.timestamps.length),
    resetAtMs,
    retryAfterSeconds: 0,
  };
}

export function buildRateLimitHeaders(decision: RateLimitDecision): Record<string, string> {
  const headers: Record<string, string> = {
    "X-RateLimit-Limit": String(decision.limit),
    "X-RateLimit-Remaining": String(decision.remaining),
    "X-RateLimit-Reset": String(Math.ceil(decision.resetAtMs / 1000)),
  };
  if (!decision.allowed) {
    headers["Retry-After"] = String(decision.retryAfterSeconds);
  }
  return headers;
}

export function createRateLimitedResponse(decision: RateLimitDecision): Response {
  return Response.json(
    {
      error: `Rate limit reached (${decision.limit} requests allowed per window). Please wait ${decision.retryAfterSeconds}s and retry.`,
      code: "RATE_LIMIT_EXCEEDED",
      limit: decision.limit,
      remaining: 0,
      retryAfterSeconds: decision.retryAfterSeconds,
    },
    {
      status: 429,
      headers: buildRateLimitHeaders(decision),
    },
  );
}

export function resetRateLimitStoreForTests(): void {
  getStore().clear();
}
