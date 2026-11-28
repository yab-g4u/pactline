export interface GuaranteeTerms {
  maxP95LatencyMs: number;
  minSuccessRate: number;
  minSamples: number;
  compensationUsdc: number;
}

export interface GatewaySample {
  latencyMs: number;
  ok: boolean;
  at: string;
}

export type GuaranteeStatus = "eligible" | "within-terms" | "insufficient-evidence";

export interface GuaranteeEvaluation {
  status: GuaranteeStatus;
  sampleCount: number;
  successRate: number;
  p95LatencyMs: number | null;
  reasons: string[];
  compensationUsdc: number;
}

export const DEFAULT_GUARANTEE: GuaranteeTerms = {
  maxP95LatencyMs: 2_500,
  minSuccessRate: 0.98,
  minSamples: 5,
  compensationUsdc: 0.05,
};

export function percentile(values: readonly number[], fraction: number): number | null {
  if (values.length === 0) {
    return null;
  }
  if (fraction <= 0 || fraction > 1) {
    throw new Error("Percentile fraction must be in (0, 1]");
  }
  const sorted = [...values].sort((left, right) => left - right);
  const index = Math.min(sorted.length - 1, Math.ceil(fraction * sorted.length) - 1);
  return sorted[index] ?? null;
}

export function evaluateGuarantee(
  samples: readonly GatewaySample[],
  terms: GuaranteeTerms = DEFAULT_GUARANTEE,
): GuaranteeEvaluation {
  const sampleCount = samples.length;
  const successful = samples.filter((sample) => sample.ok).length;
  const successRate = sampleCount === 0 ? 0 : successful / sampleCount;
  const p95LatencyMs = percentile(
    samples.filter((sample) => sample.ok).map((sample) => sample.latencyMs),
    0.95,
  );

  if (sampleCount < terms.minSamples) {
    return {
      status: "insufficient-evidence",
      sampleCount,
      successRate,
      p95LatencyMs,
      reasons: [
        `${sampleCount} of ${terms.minSamples} gateway samples collected`,
      ],
      compensationUsdc: terms.compensationUsdc,
    };
  }

  const reasons: string[] = [];
  if (p95LatencyMs !== null && p95LatencyMs > terms.maxP95LatencyMs) {
    reasons.push(
      `Measured p95 latency ${p95LatencyMs} ms exceeds the ${terms.maxP95LatencyMs} ms limit`,
    );
  }
  if (successRate < terms.minSuccessRate) {
    reasons.push(
      `Measured success rate ${(successRate * 100).toFixed(1)}% is below the ${(terms.minSuccessRate * 100).toFixed(1)}% floor`,
    );
  }

  return {
    status: reasons.length > 0 ? "eligible" : "within-terms",
    sampleCount,
    successRate,
    p95LatencyMs,
    reasons,
    compensationUsdc: terms.compensationUsdc,
  };
}
