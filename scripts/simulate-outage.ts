import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import { createIncident, type ProbeResult } from "../apps/monitor/src/index.js";

export interface SimulationReport {
  provider: string;
  samples: ProbeResult[];
  incidents: ReturnType<typeof createIncident>[];
}

export function buildSimulation(provider = "pollinations", sampleCount = 4): SimulationReport {
  if (!Number.isInteger(sampleCount) || sampleCount < 2 || sampleCount > 100) {
    throw new Error("Sample count must be an integer between 2 and 100");
  }
  const baseTimestamp = Date.UTC(2026, 0, 1);
  const samples: ProbeResult[] = Array.from({ length: sampleCount }, (_, index) => {
    const failed = index > 0;
    return {
      provider,
      endpoint: "https://text.pollinations.ai/models",
      statusCode: failed ? null : 200,
      latencyMs: failed ? 5_000 : 25,
      outcome: failed ? "unavailable" : "healthy",
      observedAt: new Date(baseTimestamp + index * 1_000).toISOString(),
      error: failed ? "simulated timeout" : null,
      source: "simulated",
    };
  });
  return {
    provider,
    samples,
    incidents: samples.flatMap((sample) => {
      const incident = createIncident(sample);
      return incident ? [incident] : [];
    }),
  };
}

async function main() {
  const { values } = parseArgs({
    allowPositionals: false,
    options: {
      provider: { type: "string", default: "pollinations" },
      samples: { type: "string", default: "4" },
    },
  });
  const report = buildSimulation(values.provider, Number(values.samples));
  console.log(JSON.stringify(report, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
