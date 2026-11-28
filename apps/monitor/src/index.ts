import { pathToFileURL } from "node:url";

export type ProbeOutcome = "healthy" | "degraded" | "unavailable";

export interface ProviderTarget {
  id: string;
  url: string;
}

export interface ProbeResult {
  provider: string;
  endpoint: string;
  statusCode: number | null;
  latencyMs: number;
  outcome: ProbeOutcome;
  observedAt: string;
  error: string | null;
  source: "live" | "simulated";
}

export interface Incident {
  provider: string;
  state: "open";
  startedAt: string;
  failedSamples: 1;
}

export interface MonitoringReport {
  generatedAt: string;
  results: ProbeResult[];
  incidents: Incident[];
}

const DEFAULT_TIMEOUT_MS = 5_000;

export function classifyResponse(statusCode: number | null, error: string | null): ProbeOutcome {
  if (error !== null || statusCode === null) {
    return "unavailable";
  }
  return statusCode >= 200 && statusCode < 400 ? "healthy" : "degraded";
}

export function parseProviderUrls(raw: string): ProviderTarget[] {
  return raw
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean)
    .map((value) => {
      const url = new URL(value);
      if (url.protocol !== "https:" && url.protocol !== "http:") {
        throw new Error(`Unsupported provider protocol: ${url.protocol}`);
      }
      return { id: url.host, url: url.toString() };
    });
}

export async function probeProvider(
  target: ProviderTarget,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<ProbeResult> {
  if (!Number.isInteger(timeoutMs) || timeoutMs <= 0) {
    throw new Error("Probe timeout must be a positive integer");
  }
  const endpoint = new URL(target.url);
  if (endpoint.protocol !== "https:" && endpoint.protocol !== "http:") {
    throw new Error(`Unsupported provider protocol: ${endpoint.protocol}`);
  }

  const startedAt = performance.now();
  let statusCode: number | null = null;
  let error: string | null = null;
  try {
    const response = await fetch(endpoint, {
      method: "GET",
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
    });
    statusCode = response.status;
    await response.body?.cancel();
  } catch (cause) {
    error = cause instanceof Error ? cause.message : String(cause);
  }

  return {
    provider: target.id,
    endpoint: endpoint.toString(),
    statusCode,
    latencyMs: Math.round(performance.now() - startedAt),
    outcome: classifyResponse(statusCode, error),
    observedAt: new Date().toISOString(),
    error,
    source: "live",
  };
}

export function createIncident(result: ProbeResult): Incident | null {
  if (result.outcome === "healthy") {
    return null;
  }
  return {
    provider: result.provider,
    state: "open",
    startedAt: result.observedAt,
    failedSamples: 1,
  };
}

export async function runMonitoringCycle(
  targets: ProviderTarget[],
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<MonitoringReport> {
  const results = await Promise.all(targets.map((target) => probeProvider(target, timeoutMs)));
  return {
    generatedAt: new Date().toISOString(),
    results,
    incidents: results.flatMap((result) => {
      const incident = createIncident(result);
      return incident ? [incident] : [];
    }),
  };
}

async function main() {
  const rawUrls = process.env.PROVIDER_URLS ?? "https://text.pollinations.ai/models";
  const report = await runMonitoringCycle(parseProviderUrls(rawUrls));
  console.log(JSON.stringify(report, null, 2));
  if (report.incidents.length > 0) {
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
