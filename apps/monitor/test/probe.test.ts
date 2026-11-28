import assert from "node:assert/strict";
import { createServer } from "node:http";
import test from "node:test";
import {
  classifyResponse,
  createIncident,
  probeProvider,
  type ProbeResult,
} from "../src/index.js";

test("classifies HTTP responses and transport failures", () => {
  assert.equal(classifyResponse(204, null), "healthy");
  assert.equal(classifyResponse(503, null), "degraded");
  assert.equal(classifyResponse(null, "timeout"), "unavailable");
});

test("probes a provider and records a real incident", async (context) => {
  const server = createServer((_request, response) => {
    response.writeHead(503, { "content-type": "application/json" });
    response.end(JSON.stringify({ status: "unavailable" }));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  context.after(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  });

  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const result = await probeProvider(
    { id: "test-provider", url: `http://127.0.0.1:${address.port}/health` },
    1_000,
  );

  assert.equal(result.statusCode, 503);
  assert.equal(result.outcome, "degraded");
  assert.equal(result.source, "live");
  assert.deepEqual(createIncident(result), {
    provider: "test-provider",
    state: "open",
    startedAt: result.observedAt,
    failedSamples: 1,
  });
});

test("healthy probes do not create incidents", () => {
  const result: ProbeResult = {
    provider: "test-provider",
    endpoint: "https://example.com",
    statusCode: 200,
    latencyMs: 10,
    outcome: "healthy",
    observedAt: "2026-01-01T00:00:00.000Z",
    error: null,
    source: "live",
  };
  assert.equal(createIncident(result), null);
});
