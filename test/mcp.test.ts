import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createPactlineMcpServer } from "../apps/web/src/lib/mcp/server.js";
import {
  authenticateMcpApiKey,
  createApiKeyForUser,
  getMcpConnectionSummaryForUser,
  listApiKeysForUser,
  listUsageForUser,
  resetMcpStoreForTests,
  revokeApiKeyForUser,
} from "../apps/web/src/lib/mcp/store.js";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "pactline-mcp-test-"));
process.env.PACTLINE_DATA_DIR = tempDir;

test("MCP API keys enforce hashing, user isolation, and revocation", () => {
  resetMcpStoreForTests();

  const alice = createApiKeyForUser("usr_alice", "Alice Inspector");
  const bob = createApiKeyForUser("usr_bob", "Bob Client");

  assert.ok(alice.plaintextKey.startsWith("pk_pact_"));
  assert.notEqual(alice.plaintextKey, bob.plaintextKey);

  // User isolation on listing
  assert.equal(listApiKeysForUser("usr_alice").length, 1);
  assert.equal(listApiKeysForUser("usr_bob").length, 1);
  assert.equal(listApiKeysForUser("usr_alice")[0]?.id, alice.keyRecord.id);

  // Auth succeeds with Bearer token
  const authReq = new Request("https://example.com/api/mcp", {
    headers: { authorization: `Bearer ${alice.plaintextKey}` },
  });
  const verified = authenticateMcpApiKey(authReq);
  assert.equal(verified?.userId, "usr_alice");
  assert.equal(verified?.keyId, alice.keyRecord.id);

  // Bob cannot revoke Alice's key
  const crossRevoke = revokeApiKeyForUser("usr_bob", alice.keyRecord.id);
  assert.equal(crossRevoke, null);

  // Alice can revoke Alice's key, and revoked key no longer authenticates
  const revoked = revokeApiKeyForUser("usr_alice", alice.keyRecord.id);
  assert.ok(revoked?.revokedAt);
  assert.equal(authenticateMcpApiKey(authReq), null);
});

function readToolJson<T>(res: unknown): T {
  const items = (res as { content: Array<{ type: string; text: string }> }).content;
  return JSON.parse(items[0]!.text) as T;
}

test("MCP server exposes four tools, real catalog data, honest metrics, and user-isolated usage", async () => {
  resetMcpStoreForTests();

  const aliceKey = createApiKeyForUser("usr_alice", "Alice MCP");
  const bobKey = createApiKeyForUser("usr_bob", "Bob MCP");

  const aliceServer = createPactlineMcpServer({
    keyId: aliceKey.keyRecord.id,
    userId: "usr_alice",
    name: aliceKey.keyRecord.name,
    keyPrefix: aliceKey.keyRecord.keyPrefix,
  });
  const bobServer = createPactlineMcpServer({
    keyId: bobKey.keyRecord.id,
    userId: "usr_bob",
    name: bobKey.keyRecord.name,
    keyPrefix: bobKey.keyRecord.keyPrefix,
  });

  const [aliceClientTransport, aliceServerTransport] = InMemoryTransport.createLinkedPair();
  const [bobClientTransport, bobServerTransport] = InMemoryTransport.createLinkedPair();

  const aliceClient = new Client({ name: "test-alice", version: "1.0.0" });
  const bobClient = new Client({ name: "test-bob", version: "1.0.0" });

  await Promise.all([
    aliceServer.connect(aliceServerTransport),
    aliceClient.connect(aliceClientTransport),
    bobServer.connect(bobServerTransport),
    bobClient.connect(bobClientTransport),
  ]);

  // 1. Discover all four tools
  const listed = await aliceClient.listTools();
  const names = listed.tools.map((t) => t.name).sort();
  assert.deepEqual(names, [
    "compare_models",
    "get_usage",
    "run_inference",
    "search_providers",
  ]);

  // 2. search_providers returns real Pactline catalog data and respects filters
  const searchRes = await aliceClient.callTool({
    name: "search_providers",
    arguments: { provider: "openai", capability: "coding" },
  });
  assert.equal(searchRes.isError, undefined);
  const searchPayload = readToolJson<{
    count: number;
    models: Array<{
      modelId: string;
      providerId: string;
      pricing: { inputPerMillionUsd: number };
    }>;
  }>(searchRes);
  assert.equal(searchPayload.count, 2);
  assert.ok(searchPayload.models.every((m) => m.providerId === "openai"));
  assert.equal(
    searchPayload.models.find((m) => m.modelId === "gpt-4.1-mini")?.pricing.inputPerMillionUsd,
    0.4,
  );

  // 3. compare_models uses real pricing and honest null latency when unexecuted
  const compareRes = await aliceClient.callTool({
    name: "compare_models",
    arguments: {
      modelIds: ["openai-fast", "gpt-4.1-mini"],
      promptTokens: 1000,
      completionTokens: 500,
    },
  });
  const comparePayload = readToolJson<{
    comparisons: Array<{
      modelId: string;
      pricing: { estimatedSampleCostUsd: number | null };
      measuredExecutions: { sampleCount: number; avgLatencyMs: number | null };
    }>;
  }>(compareRes);
  assert.equal(comparePayload.comparisons.length, 2);
  assert.equal(comparePayload.comparisons[0]?.measuredExecutions.sampleCount, 0);
  assert.equal(comparePayload.comparisons[0]?.measuredExecutions.avgLatencyMs, null);
  assert.ok(
    Math.abs((comparePayload.comparisons[1]?.pricing.estimatedSampleCostUsd ?? 0) - 0.0012) < 1e-9,
  );

  // 4. run_inference reports unconfigured OpenAI key honestly and persists failed usage for Alice only
  const savedOpenAiKey = process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  try {
    const infRes = await aliceClient.callTool({
      name: "run_inference",
      arguments: {
        modelId: "gpt-4.1-mini",
        prompt: "Reply with ok",
      },
    });
    assert.equal(infRes.isError, true);
    const infErr = readToolJson<{ error: string; requestId: string }>(infRes);
    assert.equal(infErr.error, "provider_unconfigured");
    assert.ok(infErr.requestId.startsWith("req_"));
  } finally {
    if (savedOpenAiKey !== undefined) {
      process.env.OPENAI_API_KEY = savedOpenAiKey;
    }
  }

  // 5. get_usage enforces user isolation
  const aliceUsageRes = await aliceClient.callTool({
    name: "get_usage",
    arguments: {},
  });
  const aliceUsage = readToolJson<{
    summary: { totalRequests: number; failedRequests: number };
    records: Array<{ requestId: string }>;
  }>(aliceUsageRes);
  assert.equal(aliceUsage.summary.totalRequests, 1);
  assert.equal(aliceUsage.summary.failedRequests, 1);
  assert.equal(aliceUsage.records.length, 1);

  const bobUsageRes = await bobClient.callTool({
    name: "get_usage",
    arguments: {},
  });
  const bobUsage = readToolJson<{
    summary: { totalRequests: number };
    records: unknown[];
  }>(bobUsageRes);
  assert.equal(bobUsage.summary.totalRequests, 0);
  assert.equal(bobUsage.records.length, 0);
  assert.equal(listUsageForUser("usr_bob").records.length, 0);

  // Real connection status starts empty when no HTTP events recorded
  assert.equal(getMcpConnectionSummaryForUser("usr_alice").connected, false);

  await Promise.all([
    aliceClient.close(),
    bobClient.close(),
    aliceServer.close(),
    bobServer.close(),
  ]);
});
