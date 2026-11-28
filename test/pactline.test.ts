import assert from "node:assert/strict";
import test from "node:test";
import {
  PROVIDERS,
  estimateCostUsd,
  getProvider,
  usdcToBaseUnits,
} from "../apps/web/src/lib/catalog.js";
import {
  DEFAULT_GUARANTEE,
  evaluateGuarantee,
  percentile,
  type GatewaySample,
} from "../apps/web/src/lib/guarantees.js";

function sample(latencyMs: number, ok = true): GatewaySample {
  return { latencyMs, ok, at: new Date().toISOString() };
}

test("catalog exposes three providers and five models", () => {
  assert.equal(PROVIDERS.length, 3);
  assert.equal(PROVIDERS.reduce((total, provider) => total + provider.models.length, 0), 5);
  assert.equal(getProvider("pollinations")?.keyless, true);
  assert.equal(getProvider("openai")?.envKey, "OPENAI_API_KEY");
});

test("cost estimation uses catalog token prices", () => {
  const provider = getProvider("openai");
  assert.ok(provider);
  const cost = estimateCostUsd(provider, "gpt-4.1-mini", {
    promptTokens: 1_000,
    completionTokens: 500,
    totalTokens: 1_500,
  });
  assert.ok(Math.abs(cost.inputUsd - 0.0004) < 1e-12);
  assert.ok(Math.abs(cost.outputUsd - 0.0008) < 1e-12);
  assert.ok(Math.abs(cost.totalUsd - 0.0012) < 1e-12);
});

test("USDC conversion keeps six decimals", () => {
  assert.equal(usdcToBaseUnits(0.05), 50_000n);
  assert.equal(usdcToBaseUnits(1), 1_000_000n);
  assert.throws(() => usdcToBaseUnits(-1), /non-negative/);
});

test("percentiles are computed from sorted measured samples", () => {
  assert.equal(percentile([], 0.95), null);
  assert.equal(percentile([500, 100, 300, 200, 400], 0.95), 500);
  assert.throws(() => percentile([1], 0), /fraction/);
});

test("guarantee needs the minimum sample count before it decides", () => {
  const evaluation = evaluateGuarantee([sample(100), sample(120), sample(140), sample(160)]);
  assert.equal(evaluation.status, "insufficient-evidence");
  assert.equal(evaluation.sampleCount, 4);
});

test("guarantee stays within terms for fast, successful samples", () => {
  const evaluation = evaluateGuarantee([
    sample(100),
    sample(110),
    sample(120),
    sample(130),
    sample(140),
  ]);
  assert.equal(evaluation.status, "within-terms");
  assert.equal(evaluation.p95LatencyMs, 140);
  assert.equal(evaluation.successRate, 1);
});

test("guarantee becomes eligible when p95 latency breaches the limit", () => {
  const evaluation = evaluateGuarantee([
    sample(100),
    sample(110),
    sample(120),
    sample(130),
    sample(5_000),
  ]);
  assert.equal(evaluation.status, "eligible");
  assert.equal(evaluation.p95LatencyMs, 5_000);
  assert.ok(evaluation.reasons.some((reason) => reason.includes("p95 latency")));
  assert.equal(evaluation.compensationUsdc, DEFAULT_GUARANTEE.compensationUsdc);
});

test("guarantee becomes eligible when success rate breaches the floor", () => {
  const evaluation = evaluateGuarantee([
    sample(100),
    sample(110),
    sample(120),
    sample(130),
    sample(500, false),
  ]);
  assert.equal(evaluation.status, "eligible");
  assert.ok(evaluation.reasons.some((reason) => reason.includes("success rate")));
});
