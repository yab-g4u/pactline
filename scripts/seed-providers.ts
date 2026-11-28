import { writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

export interface ProviderConfig {
  id: string;
  endpoint: string;
  active: boolean;
}

const DEFAULT_PROVIDER = "pollinations=https://text.pollinations.ai/models";

export function parseProviderSpecs(specs: readonly string[]): ProviderConfig[] {
  const values = specs.length > 0 ? specs : [DEFAULT_PROVIDER];
  const seen = new Set<string>();

  return values.map((spec) => {
    const separator = spec.indexOf("=");
    if (separator <= 0) {
      throw new Error("Provider specs must use id=https://endpoint");
    }
    const id = spec.slice(0, separator).trim();
    const endpoint = new URL(spec.slice(separator + 1).trim());
    if (!id || seen.has(id)) {
      throw new Error(`Provider id must be non-empty and unique: ${id}`);
    }
    if (endpoint.protocol !== "https:" && endpoint.protocol !== "http:") {
      throw new Error(`Unsupported provider protocol: ${endpoint.protocol}`);
    }
    if (endpoint.username || endpoint.password) {
      throw new Error("Provider endpoints must not contain credentials");
    }
    seen.add(id);
    return { id, endpoint: endpoint.toString(), active: true };
  });
}

async function main() {
  const { values } = parseArgs({
    allowPositionals: false,
    options: {
      provider: { type: "string", multiple: true },
      output: { type: "string" },
    },
  });
  const providers = parseProviderSpecs(values.provider ?? []);
  const json = `${JSON.stringify(providers, null, 2)}\n`;
  if (values.output) {
    await writeFile(values.output, json, "utf8");
    return;
  }
  console.log(json.trimEnd());
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
