"use client";

import { useCallback, useEffect, useState } from "react";
import { DEFAULT_GUARANTEE, type GuaranteeTerms } from "./guarantees";

const EVENT_NAME = "pactline:guarantee";

export function guaranteeKey(scope: string): string {
  return `pactline.guarantee.v1:${scope}`;
}

function sanitize(value: Partial<GuaranteeTerms>): GuaranteeTerms {
  const maxP95LatencyMs = Number(value.maxP95LatencyMs);
  const minSuccessRate = Number(value.minSuccessRate);
  const minSamples = Number(value.minSamples);
  const compensationUsdc = Number(value.compensationUsdc);

  return {
    maxP95LatencyMs:
      Number.isFinite(maxP95LatencyMs) && maxP95LatencyMs >= 100
        ? Math.round(maxP95LatencyMs)
        : DEFAULT_GUARANTEE.maxP95LatencyMs,
    minSuccessRate:
      Number.isFinite(minSuccessRate) && minSuccessRate > 0 && minSuccessRate <= 1
        ? minSuccessRate
        : DEFAULT_GUARANTEE.minSuccessRate,
    minSamples:
      Number.isFinite(minSamples) && minSamples >= 1 && minSamples <= 100
        ? Math.round(minSamples)
        : DEFAULT_GUARANTEE.minSamples,
    compensationUsdc:
      Number.isFinite(compensationUsdc) && compensationUsdc >= 0
        ? compensationUsdc
        : DEFAULT_GUARANTEE.compensationUsdc,
  };
}

export function readGuaranteeTerms(scope: string): GuaranteeTerms {
  if (typeof window === "undefined") {
    return DEFAULT_GUARANTEE;
  }
  try {
    const raw = window.localStorage.getItem(guaranteeKey(scope));
    if (!raw) {
      return DEFAULT_GUARANTEE;
    }
    return sanitize(JSON.parse(raw) as Partial<GuaranteeTerms>);
  } catch {
    return DEFAULT_GUARANTEE;
  }
}

export function writeGuaranteeTerms(scope: string, terms: GuaranteeTerms): GuaranteeTerms {
  const sanitized = sanitize(terms);
  if (typeof window !== "undefined") {
    window.localStorage.setItem(guaranteeKey(scope), JSON.stringify(sanitized));
    window.dispatchEvent(new Event(EVENT_NAME));
  }
  return sanitized;
}

export function useGuaranteeTerms(scope: string): {
  terms: GuaranteeTerms;
  save: (terms: GuaranteeTerms) => void;
  reset: () => void;
} {
  const [terms, setTerms] = useState<GuaranteeTerms>(DEFAULT_GUARANTEE);

  useEffect(() => {
    const sync = () => setTerms(readGuaranteeTerms(scope));
    sync();
    window.addEventListener("storage", sync);
    window.addEventListener(EVENT_NAME, sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener(EVENT_NAME, sync);
    };
  }, [scope]);

  const save = useCallback(
    (next: GuaranteeTerms) => {
      setTerms(writeGuaranteeTerms(scope, next));
    },
    [scope],
  );

  const reset = useCallback(() => {
    setTerms(writeGuaranteeTerms(scope, DEFAULT_GUARANTEE));
  }, [scope]);

  return { terms, save, reset };
}
