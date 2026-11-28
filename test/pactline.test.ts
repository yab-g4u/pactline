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
import {
  verifySettlementBalances,
  type TokenBalance,
} from "../apps/web/src/lib/settlement.js";

function sample(latencyMs: number, ok = true): GatewaySample {
  return { latencyMs, ok, at: new Date().toISOString() };
}

test("catalog exposes five providers and eight models", () => {
  assert.equal(PROVIDERS.length, 5);
  assert.equal(PROVIDERS.reduce((total, provider) => total + provider.models.length, 0), 8);
  assert.equal(getProvider("local")?.keyless, true);
  assert.equal(getProvider("local")?.kind, "local");
  assert.equal(getProvider("llm7")?.keyless, true);
  assert.equal(getProvider("pollinations")?.keyless, true);
  assert.equal(getProvider("openai")?.envKey, "OPENAI_API_KEY");
  assert.equal(getProvider("groq")?.envKey, "GROQ_API_KEY");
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

test("local inference has no provider charge", () => {
  const provider = getProvider("local");
  assert.ok(provider);
  const cost = estimateCostUsd(provider, "llama3.2:latest", {
    promptTokens: 100,
    completionTokens: 50,
    totalTokens: 150,
  });
  assert.equal(cost.totalUsd, 0);
});

test("USDC conversion keeps six decimals", () => {
  assert.equal(usdcToBaseUnits(0.05), 50_000n);
  assert.equal(usdcToBaseUnits(1), 1_000_000n);
  assert.throws(() => usdcToBaseUnits(-1), /non-negative/);
});

test("settlement verification requires the payer to fund the treasury", () => {
  const mint = "devnet-usdc";
  const balance = (owner: string, amount: string): TokenBalance => ({
    owner,
    mint,
    uiTokenAmount: { amount },
  });
  const verified = verifySettlementBalances({
    preTokenBalances: [balance("payer", "100000"), balance("treasury", "20000")],
    postTokenBalances: [balance("payer", "50000"), balance("treasury", "70000")],
    treasury: "treasury",
    payer: "payer",
    mint,
    expectedBaseUnits: 50_000n,
  });
  assert.equal(verified.verified, true);
  assert.equal(verified.receivedBaseUnits, 50_000n);
  assert.equal(verified.sentBaseUnits, 50_000n);

  const unrelatedDeposit = verifySettlementBalances({
    preTokenBalances: [balance("payer", "100000"), balance("other", "100000"), balance("treasury", "20000")],
    postTokenBalances: [balance("payer", "100000"), balance("other", "50000"), balance("treasury", "70000")],
    treasury: "treasury",
    payer: "payer",
    mint,
    expectedBaseUnits: 50_000n,
  });
  assert.equal(unrelatedDeposit.verified, false);
  assert.match(unrelatedDeposit.error ?? "", /payer did not fund/);
});

test("settlement verification rejects short payments and the wrong mint", () => {
  const balance = (owner: string, amount: string, mint = "devnet-usdc"): TokenBalance => ({
    owner,
    mint,
    uiTokenAmount: { amount },
  });
  const base = {
    treasury: "treasury",
    payer: "payer",
    mint: "devnet-usdc",
    expectedBaseUnits: 50_000n,
  };
  const short = verifySettlementBalances({
    ...base,
    preTokenBalances: [balance("payer", "100000"), balance("treasury", "0")],
    postTokenBalances: [balance("payer", "50001"), balance("treasury", "49999")],
  });
  assert.equal(short.verified, false);

  const wrongMint = verifySettlementBalances({
    ...base,
    preTokenBalances: [balance("payer", "100000"), balance("treasury", "0")],
    postTokenBalances: [
      balance("payer", "50000"),
      balance("treasury", "70000", "other-mint"),
    ],
  });
  assert.equal(wrongMint.verified, false);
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
