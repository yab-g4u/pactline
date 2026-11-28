import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { ProviderId } from "../catalog";
import { listExecutions } from "../workflow/store";

export interface ApiKeyStoredRecord {
  id: string;
  userId: string;
  name: string;
  keyPrefix: string;
  keyHash: string;
  createdAt: string;
  revokedAt: string | null;
  lastUsedAt: string | null;
  lastToolName: string | null;
}

export interface ApiKeyPublicRecord {
  id: string;
  userId: string;
  name: string;
  keyPrefix: string;
  createdAt: string;
  revokedAt: string | null;
  lastUsedAt: string | null;
  lastToolName: string | null;
}

export interface AuthenticatedApiKey {
  keyId: string;
  userId: string;
  name: string;
  keyPrefix: string;
}

export interface UsageRecord {
  requestId: string;
  userId: string;
  apiKeyId: string | null;
  source: "mcp" | "gateway";
  providerId: ProviderId;
  providerName: string;
  modelId: string;
  upstreamModel: string | null;
  status: "completed" | "failed";
  error: string | null;
  latencyMs: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  costUsd: number;
  createdAt: string;
}

export interface McpCallEvent {
  id: string;
  userId: string;
  apiKeyId: string;
  apiKeyPrefix: string;
  method: string;
  toolName: string | null;
  status: "ok" | "error";
  error: string | null;
  latencyMs: number;
  requestId: string | null;
  timestamp: string;
}

export interface McpConnectionSummary {
  connected: boolean;
  totalCalls: number;
  lastConnectedAt: string | null;
  lastCallAt: string | null;
  lastToolName: string | null;
  lastStatus: "ok" | "error" | null;
  recentEvents: McpCallEvent[];
}

const MAX_USAGE_RECORDS = 500;
const MAX_MCP_EVENTS = 200;

interface McpStoreState {
  loaded: boolean;
  apiKeys: ApiKeyStoredRecord[];
  usageRecords: UsageRecord[];
  mcpEvents: McpCallEvent[];
}

const globalForMcpStore = globalThis as typeof globalThis & {
  __pactlineMcpStore?: McpStoreState;
};

function resolveDataDir(): string {
  return process.env.PACTLINE_DATA_DIR?.trim() || path.join(os.tmpdir(), "pactline-workspace-data");
}

function apiKeysPath(): string {
  return path.join(resolveDataDir(), "mcp-api-keys.json");
}

function usageRecordsPath(): string {
  return path.join(resolveDataDir(), "mcp-usage-records.json");
}

function mcpEventsPath(): string {
  return path.join(resolveDataDir(), "mcp-events.json");
}

function getState(): McpStoreState {
  if (!globalForMcpStore.__pactlineMcpStore) {
    globalForMcpStore.__pactlineMcpStore = {
      loaded: false,
      apiKeys: [],
      usageRecords: [],
      mcpEvents: [],
    };
  }
  const store = globalForMcpStore.__pactlineMcpStore;
  if (!store.loaded) {
    store.loaded = true;
    try {
      if (fs.existsSync(apiKeysPath())) {
        const parsed = JSON.parse(fs.readFileSync(apiKeysPath(), "utf8"));
        if (Array.isArray(parsed)) {
          store.apiKeys = parsed;
        }
      }
    } catch {
      store.apiKeys = [];
    }
    try {
      if (fs.existsSync(usageRecordsPath())) {
        const parsed = JSON.parse(fs.readFileSync(usageRecordsPath(), "utf8"));
        if (Array.isArray(parsed)) {
          store.usageRecords = parsed.slice(0, MAX_USAGE_RECORDS);
        }
      }
    } catch {
      store.usageRecords = [];
    }
    try {
      if (fs.existsSync(mcpEventsPath())) {
        const parsed = JSON.parse(fs.readFileSync(mcpEventsPath(), "utf8"));
        if (Array.isArray(parsed)) {
          store.mcpEvents = parsed.slice(0, MAX_MCP_EVENTS);
        }
      }
    } catch {
      store.mcpEvents = [];
    }
  }
  return store;
}

function writeJsonSafe(filePath: string, data: unknown): void {
  try {
    fs.mkdirSync(resolveDataDir(), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), {
      encoding: "utf8",
      mode: 0o600,
    });
  } catch {
    // Non-fatal in read-only runtimes; in-memory state remains active.
  }
}

function hashApiKey(rawKey: string): string {
  return crypto.createHash("sha256").update(rawKey, "utf8").digest("hex");
}

function toPublicKey(record: ApiKeyStoredRecord): ApiKeyPublicRecord {
  return {
    id: record.id,
    userId: record.userId,
    name: record.name,
    keyPrefix: record.keyPrefix,
    createdAt: record.createdAt,
    revokedAt: record.revokedAt,
    lastUsedAt: record.lastUsedAt,
    lastToolName: record.lastToolName,
  };
}

export function createApiKeyForUser(
  userId: string,
  nameInput: string,
): { keyRecord: ApiKeyPublicRecord; plaintextKey: string } {
  const cleanUserId = userId.trim();
  if (!cleanUserId) {
    throw new Error("Authenticated user ID is required to create an API key.");
  }
  const cleanName = nameInput.trim().slice(0, 64) || "MCP Client Key";
  const secretToken = crypto.randomBytes(24).toString("base64url");
  const plaintextKey = `pk_pact_${secretToken}`;
  const keyPrefix = plaintextKey.slice(0, 14);
  const now = new Date().toISOString();

  const record: ApiKeyStoredRecord = {
    id: `key_${crypto.randomUUID().slice(0, 10)}`,
    userId: cleanUserId,
    name: cleanName,
    keyPrefix,
    keyHash: hashApiKey(plaintextKey),
    createdAt: now,
    revokedAt: null,
    lastUsedAt: null,
    lastToolName: null,
  };

  const store = getState();
  store.apiKeys.unshift(record);
  writeJsonSafe(apiKeysPath(), store.apiKeys);

  return {
    keyRecord: toPublicKey(record),
    plaintextKey,
  };
}

export function listApiKeysForUser(userId: string): ApiKeyPublicRecord[] {
  const store = getState();
  return store.apiKeys
    .filter((item) => item.userId === userId)
    .map(toPublicKey);
}

export function revokeApiKeyForUser(
  userId: string,
  keyId: string,
): ApiKeyPublicRecord | null {
  const store = getState();
  const target = store.apiKeys.find(
    (item) => item.id === keyId && item.userId === userId,
  );
  if (!target) {
    return null;
  }
  if (!target.revokedAt) {
    target.revokedAt = new Date().toISOString();
    writeJsonSafe(apiKeysPath(), store.apiKeys);
  }
  return toPublicKey(target);
}

export function extractApiKeyFromRequest(request: Request): string | null {
  const authHeader = request.headers.get("authorization");
  if (authHeader) {
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (match?.[1]) {
      return match[1].trim();
    }
  }
  const apiKeyHeader = request.headers.get("x-api-key");
  if (apiKeyHeader?.trim()) {
    return apiKeyHeader.trim();
  }
  return null;
}

export function authenticateMcpApiKey(request: Request): AuthenticatedApiKey | null {
  const rawKey = extractApiKeyFromRequest(request);
  if (!rawKey || !rawKey.startsWith("pk_pact_")) {
    return null;
  }
  const candidateHash = hashApiKey(rawKey);
  const candidateBuf = Buffer.from(candidateHash, "hex");
  const store = getState();

  for (const record of store.apiKeys) {
    if (record.revokedAt !== null) {
      continue;
    }
    const storedBuf = Buffer.from(record.keyHash, "hex");
    if (
      candidateBuf.length === storedBuf.length &&
      crypto.timingSafeEqual(candidateBuf, storedBuf)
    ) {
      return {
        keyId: record.id,
        userId: record.userId,
        name: record.name,
        keyPrefix: record.keyPrefix,
      };
    }
  }
  return null;
}

export function touchApiKeyUsage(
  keyId: string,
  toolName: string | null,
): void {
  const store = getState();
  const target = store.apiKeys.find((item) => item.id === keyId);
  if (!target) return;
  target.lastUsedAt = new Date().toISOString();
  if (toolName) {
    target.lastToolName = toolName;
  }
  writeJsonSafe(apiKeysPath(), store.apiKeys);
}

export function recordUsageEntry(entry: UsageRecord): UsageRecord {
  const store = getState();
  store.usageRecords.unshift(entry);
  if (store.usageRecords.length > MAX_USAGE_RECORDS) {
    store.usageRecords.length = MAX_USAGE_RECORDS;
  }
  writeJsonSafe(usageRecordsPath(), store.usageRecords);
  return entry;
}

export function listUsageForUser(
  userId: string,
  filters?: {
    limit?: number;
    modelId?: string;
    providerId?: string;
    status?: "completed" | "failed";
  },
): {
  records: UsageRecord[];
  summary: {
    totalRequests: number;
    completedRequests: number;
    failedRequests: number;
    totalTokens: number;
    totalCostUsd: number;
  };
} {
  const store = getState();
  const userRecords = store.usageRecords.filter((rec) => {
    if (rec.userId !== userId) return false;
    if (filters?.modelId && rec.modelId !== filters.modelId) return false;
    if (filters?.providerId && rec.providerId !== filters.providerId) return false;
    if (filters?.status && rec.status !== filters.status) return false;
    return true;
  });

  const limit = Math.min(100, Math.max(1, filters?.limit ?? 25));
  const sliced = userRecords.slice(0, limit);

  const summary = userRecords.reduce(
    (acc, rec) => {
      acc.totalRequests += 1;
      if (rec.status === "completed") acc.completedRequests += 1;
      else acc.failedRequests += 1;
      acc.totalTokens += rec.totalTokens;
      acc.totalCostUsd += rec.costUsd;
      return acc;
    },
    {
      totalRequests: 0,
      completedRequests: 0,
      failedRequests: 0,
      totalTokens: 0,
      totalCostUsd: 0,
    },
  );

  return {
    records: sliced,
    summary: {
      ...summary,
      totalCostUsd: Number(summary.totalCostUsd.toFixed(8)),
    },
  };
}

export function getMeasuredModelStats(
  modelId: string,
  providerId?: ProviderId,
): {
  sampleCount: number;
  avgLatencyMs: number | null;
  minLatencyMs: number | null;
  maxLatencyMs: number | null;
  avgTokensPerRun: number | null;
} {
  const store = getState();
  const latencies: number[] = [];
  const tokens: number[] = [];

  for (const rec of store.usageRecords) {
    if (
      rec.status === "completed" &&
      rec.modelId === modelId &&
      (!providerId || rec.providerId === providerId)
    ) {
      latencies.push(rec.latencyMs);
      tokens.push(rec.totalTokens);
    }
  }

  for (const wfRun of listExecutions()) {
    for (const nodeResult of Object.values(wfRun.nodeResults)) {
      if (
        nodeResult.nodeType === "model" &&
        nodeResult.status === "completed" &&
        nodeResult.metrics?.modelId === modelId &&
        (!providerId || nodeResult.metrics.providerId === providerId) &&
        typeof nodeResult.metrics.latencyMs === "number"
      ) {
        latencies.push(nodeResult.metrics.latencyMs);
        if (typeof nodeResult.metrics.totalTokens === "number") {
          tokens.push(nodeResult.metrics.totalTokens);
        }
      }
    }
  }

  if (latencies.length === 0) {
    return {
      sampleCount: 0,
      avgLatencyMs: null,
      minLatencyMs: null,
      maxLatencyMs: null,
      avgTokensPerRun: null,
    };
  }

  const avgLatencyMs = Math.round(
    latencies.reduce((sum, val) => sum + val, 0) / latencies.length,
  );
  const avgTokensPerRun =
    tokens.length > 0
      ? Math.round(tokens.reduce((sum, val) => sum + val, 0) / tokens.length)
      : null;

  return {
    sampleCount: latencies.length,
    avgLatencyMs,
    minLatencyMs: Math.min(...latencies),
    maxLatencyMs: Math.max(...latencies),
    avgTokensPerRun,
  };
}

export function recordMcpCallEvent(event: Omit<McpCallEvent, "id">): McpCallEvent {
  const store = getState();
  const full: McpCallEvent = {
    id: `mcp_evt_${crypto.randomUUID().slice(0, 10)}`,
    ...event,
  };
  store.mcpEvents.unshift(full);
  if (store.mcpEvents.length > MAX_MCP_EVENTS) {
    store.mcpEvents.length = MAX_MCP_EVENTS;
  }
  writeJsonSafe(mcpEventsPath(), store.mcpEvents);
  return full;
}

export function getMcpConnectionSummaryForUser(userId: string): McpConnectionSummary {
  const store = getState();
  const events = store.mcpEvents.filter((evt) => evt.userId === userId);
  if (events.length === 0) {
    return {
      connected: false,
      totalCalls: 0,
      lastConnectedAt: null,
      lastCallAt: null,
      lastToolName: null,
      lastStatus: null,
      recentEvents: [],
    };
  }

  const latest = events[0]!;
  const latestToolCall = events.find((evt) => evt.toolName !== null) ?? latest;
  const latestInitOrSuccess = events.find((evt) => evt.status === "ok") ?? latest;

  return {
    connected: true,
    totalCalls: events.length,
    lastConnectedAt: latestInitOrSuccess.timestamp,
    lastCallAt: latest.timestamp,
    lastToolName: latestToolCall.toolName ?? latest.method,
    lastStatus: latest.status,
    recentEvents: events.slice(0, 10),
  };
}

export function resetMcpStoreForTests(): void {
  if (globalForMcpStore.__pactlineMcpStore) {
    globalForMcpStore.__pactlineMcpStore = {
      loaded: true,
      apiKeys: [],
      usageRecords: [],
      mcpEvents: [],
    };
  }
}
