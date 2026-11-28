import {
  canonicalizeModelId,
  canonicalizeProvider,
  normalizeTasks,
} from "./normalizer";
import type { NormalizedCatalogModel } from "./types";

const ALLOWED_DOC_HOSTS: ReadonlyArray<{ suffix: string; providerId: string }> = [
  { suffix: "openai.com", providerId: "openai" },
  { suffix: "anthropic.com", providerId: "anthropic" },
  { suffix: "ai.google.dev", providerId: "google" },
  { suffix: "deepmind.google", providerId: "google" },
  { suffix: "deepseek.com", providerId: "deepseek" },
  { suffix: "mistral.ai", providerId: "mistral" },
  { suffix: "x.ai", providerId: "xai" },
  { suffix: "groq.com", providerId: "groq" },
  { suffix: "together.ai", providerId: "together" },
  { suffix: "fireworks.ai", providerId: "fireworks" },
  { suffix: "cerebras.ai", providerId: "cerebras" },
  { suffix: "deepinfra.com", providerId: "deepinfra" },
  { suffix: "replicate.com", providerId: "replicate" },
  { suffix: "huggingface.co", providerId: "huggingface" },
  { suffix: "openrouter.ai", providerId: "openrouter" },
];

const DEFAULT_DISCOVERY_QUERIES = [
  "AI model pricing context window API documentation site:openai.com OR site:anthropic.com OR site:ai.google.dev OR site:docs.mistral.ai",
  "AI model release API pricing tokens site:api-docs.deepseek.com OR site:docs.x.ai OR site:console.groq.com OR site:docs.together.ai OR site:fireworks.ai",
];

const MAX_PAGES_PER_RUN = 6;
const MAX_PAGE_BYTES = 512 * 1024;
const PER_HOST_DELAY_MS = 600;
const ROBOTS_CACHE_TTL_MS = 60 * 60 * 1000;

const robotsCache = new Map<string, { checkedAt: number; disallowed: string[] }>();
const lastHostHit = new Map<string, number>();

function isPrivateOrLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1" ||
    host === "0.0.0.0" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.startsWith("169.254.") ||
    host.startsWith("10.") ||
    host.startsWith("192.168.")
  ) {
    return true;
  }
  const match172 = host.match(/^172\.(\d+)\./);
  if (match172) {
    const second = Number(match172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

export function matchAllowedProviderHost(hostname: string): string | null {
  const host = hostname.toLowerCase();
  for (const entry of ALLOWED_DOC_HOSTS) {
    if (host === entry.suffix || host.endsWith(`.${entry.suffix}`)) {
      return entry.providerId;
    }
  }
  return null;
}

export function validateDiscoveryPageUrl(rawUrl: string): {
  url: URL;
  providerId: string;
} | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return null;
    if (isPrivateOrLocalHostname(parsed.hostname)) return null;
    const providerId = matchAllowedProviderHost(parsed.hostname);
    if (!providerId) return null;
    return { url: parsed, providerId };
  } catch {
    return null;
  }
}

async function waitHostRateLimit(hostname: string): Promise<void> {
  const prev = lastHostHit.get(hostname) ?? 0;
  const elapsed = Date.now() - prev;
  if (elapsed < PER_HOST_DELAY_MS) {
    await new Promise((resolve) => setTimeout(resolve, PER_HOST_DELAY_MS - elapsed));
  }
  lastHostHit.set(hostname, Date.now());
}

async function isAllowedByRobots(url: URL): Promise<boolean> {
  const origin = url.origin;
  const cached = robotsCache.get(origin);
  let disallowed: string[];

  if (cached && Date.now() - cached.checkedAt < ROBOTS_CACHE_TTL_MS) {
    disallowed = cached.disallowed;
  } else {
    disallowed = [];
    try {
      await waitHostRateLimit(url.hostname);
      const res = await fetch(`${origin}/robots.txt`, {
        method: "GET",
        headers: { "user-agent": "PactlineCatalogBot/1.0" },
        cache: "no-store",
        signal: AbortSignal.timeout(4_000),
      });
      if (res.ok) {
        const text = (await res.text()).slice(0, 64_000);
        let inStarOrBot = false;
        for (const rawLine of text.split(/\r?\n/)) {
          const line = rawLine.split("#")[0]?.trim() ?? "";
          if (!line) continue;
          const [keyRaw, ...rest] = line.split(":");
          const key = keyRaw?.trim().toLowerCase();
          const val = rest.join(":").trim();
          if (key === "user-agent") {
            const ua = val.toLowerCase();
            inStarOrBot = ua === "*" || ua.includes("pactline");
          } else if (inStarOrBot && key === "disallow" && val) {
            disallowed.push(val);
          }
        }
      }
    } catch {
      // Fail conservative if robots fetch throws? Allow standard official public docs root if unreachable, disallow private paths.
    }
    robotsCache.set(origin, { checkedAt: Date.now(), disallowed });
  }

  for (const prefix of disallowed) {
    if (prefix === "/") return false;
    if (prefix && url.pathname.startsWith(prefix)) return false;
  }
  return true;
}

function stripHtmlToPlainText(html: string): { title: string | null; text: string } {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch?.[1]?.replace(/\s+/g, " ").trim() || null;

  const cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

  return { title, text: cleaned.slice(0, 40_000) };
}

function extractContextWindow(text: string): number | null {
  const kMatch = text.match(/\b(32|64|128|200|256|512|1000)\s*[kK]\s*(?:tokens?|context(?:\s+window)?)\b/);
  if (kMatch) {
    return Number(kMatch[1]) * 1024;
  }
  const mMatch = text.match(/\b(1|2)\s*[mM]\s*(?:tokens?|context(?:\s+window)?)\b/);
  if (mMatch) {
    return Number(mMatch[1]) * 1_000_000;
  }
  return null;
}

function extractExplicitPerMillionPrices(text: string): {
  input: number | null;
  output: number | null;
} {
  const inMatch = text.match(/\$(\d+(?:\.\d{1,4})?)\s*(?:\/|per)\s*(?:1M|million)\s*(?:input|prompt)?\s*tokens/i);
  const outMatch = text.match(/\$(\d+(?:\.\d{1,4})?)\s*(?:\/|per)\s*(?:1M|million)\s*(?:output|completion)\s*tokens/i);
  const input = inMatch ? Number(inMatch[1]) : null;
  const output = outMatch ? Number(outMatch[1]) : null;
  return {
    input: input !== null && Number.isFinite(input) && input >= 0 ? input : null,
    output: output !== null && Number.isFinite(output) && output >= 0 ? output : null,
  };
}

function extractModalitiesFromText(text: string): { input: string[]; output: string[] } {
  const lower = text.toLowerCase();
  const input = new Set<string>(["text"]);
  const output = new Set<string>(["text"]);
  if (/\bvision\b|\bmultimodal\b|\bimage input\b/.test(lower)) input.add("image");
  if (/\baudio\b|\bspeech\b/.test(lower)) input.add("audio");
  return { input: Array.from(input), output: Array.from(output) };
}

function extractModelSlugFromDocUrl(url: URL, title: string | null): string | null {
  const segments = url.pathname.split("/").filter(Boolean);
  const last = segments[segments.length - 1] ?? "";
  if (/^[a-z0-9][a-z0-9._-]{2,48}$/i.test(last) && !/^(docs|models|pricing|api|overview)$/i.test(last)) {
    return last;
  }
  const titleSlug = title?.match(/\b(gpt-[0-9.a-z-]+|claude-[0-9.a-z-]+|gemini-[0-9.a-z-]+|deepseek-[a-z0-9-]+|grok-[0-9.a-z-]+|mistral-[a-z0-9-]+|llama-[0-9.a-z-]+)\b/i);
  return titleSlug?.[1] ?? null;
}

export interface SearxngDiscoveryResult {
  status: "ok" | "unconfigured" | "error";
  models: NormalizedCatalogModel[];
  discoveredPages: Array<{ url: string; title: string | null; providerId: string }>;
  error: string | null;
  note: string;
}

export async function runSearxngDiscovery(
  customQuery?: string,
): Promise<SearxngDiscoveryResult> {
  const rawBase = process.env.SEARXNG_URL?.trim() || "";
  if (!rawBase) {
    return {
      status: "unconfigured",
      models: [],
      discoveredPages: [],
      error: null,
      note: "SEARXNG_URL is not configured. Set SEARXNG_URL on the server to enable secondary web discovery.",
    };
  }

  let searxBase: URL;
  try {
    searxBase = new URL(rawBase);
    if (searxBase.protocol !== "https:" && searxBase.protocol !== "http:") {
      throw new Error("SEARXNG_URL must use http or https");
    }
  } catch (cause) {
    return {
      status: "error",
      models: [],
      discoveredPages: [],
      error: cause instanceof Error ? cause.message : "Invalid SEARXNG_URL",
      note: "Invalid SEARXNG_URL configuration.",
    };
  }

  const queries = customQuery?.trim()
    ? [customQuery.trim().slice(0, 180)]
    : DEFAULT_DISCOVERY_QUERIES;

  const candidateUrls = new Map<string, { url: URL; providerId: string; snippetTitle?: string }>();

  try {
    for (const q of queries) {
      const searchUrl = new URL("/search", searxBase);
      searchUrl.searchParams.set("q", q);
      searchUrl.searchParams.set("format", "json");
      searchUrl.searchParams.set("categories", "it");
      searchUrl.searchParams.set("language", "en");

      const res = await fetch(searchUrl.toString(), {
        method: "GET",
        headers: { accept: "application/json", "user-agent": "PactlineCatalogBot/1.0" },
        cache: "no-store",
        signal: AbortSignal.timeout(6_000),
      });
      if (!res.ok) {
        throw new Error(`SearXNG returned HTTP ${res.status}`);
      }
      const data = (await res.json()) as {
        results?: Array<{ url?: string; title?: string }>;
      };
      for (const hit of data.results ?? []) {
        if (!hit.url) continue;
        const validated = validateDiscoveryPageUrl(hit.url);
        if (validated && !candidateUrls.has(validated.url.toString())) {
          candidateUrls.set(validated.url.toString(), {
            ...validated,
            snippetTitle: hit.title,
          });
        }
      }
    }
  } catch (cause) {
    return {
      status: "error",
      models: [],
      discoveredPages: [],
      error: cause instanceof Error ? cause.message : String(cause),
      note: "SearXNG search request failed.",
    };
  }

  const discoveredModels: NormalizedCatalogModel[] = [];
  const discoveredPages: Array<{ url: string; title: string | null; providerId: string }> = [];
  const retrievedAt = new Date().toISOString();

  for (const candidate of Array.from(candidateUrls.values()).slice(0, MAX_PAGES_PER_RUN)) {
    const allowed = await isAllowedByRobots(candidate.url);
    if (!allowed) continue;

    await waitHostRateLimit(candidate.url.hostname);
    try {
      const pageRes = await fetch(candidate.url.toString(), {
        method: "GET",
        headers: {
          accept: "text/html,application/xhtml+xml,text/plain",
          "user-agent": "PactlineCatalogBot/1.0",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(6_000),
      });
      if (!pageRes.ok) continue;

      const html = (await pageRes.text()).slice(0, MAX_PAGE_BYTES);
      const { title, text } = stripHtmlToPlainText(html);
      const docTitle = title || candidate.snippetTitle || null;
      discoveredPages.push({
        url: candidate.url.toString(),
        title: docTitle,
        providerId: candidate.providerId,
      });

      const modelSlug = extractModelSlugFromDocUrl(candidate.url, docTitle);
      if (!modelSlug) continue;

      const { id: providerId, name: providerName } = canonicalizeProvider(candidate.providerId);
      const canonicalModelId = canonicalizeModelId(modelSlug);
      const prices = extractExplicitPerMillionPrices(text);
      const contextWindow = extractContextWindow(text);
      const modalities = extractModalitiesFromText(text);

      const lowerText = text.toLowerCase();
      const rawTasks: string[] = ["chat"];
      if (/\breasoning\b/.test(lowerText)) rawTasks.push("reasoning");
      if (/\bcod(ing|e generation)\b/.test(lowerText)) rawTasks.push("coding");
      if (modalities.input.includes("image")) rawTasks.push("vision");

      discoveredModels.push({
        uid: `${providerId}::${canonicalModelId}`,
        providerId,
        providerName,
        canonicalModelId,
        modelId: modelSlug,
        displayName: docTitle || modelSlug,
        aliases: [],
        description: `Discovered via SearXNG from official ${providerName} documentation (pending structured API verification).`,
        tasks: normalizeTasks(rawTasks),
        modalities,
        contextWindow,
        maxOutputTokens: null,
        pricing: {
          inputPerMillionUsd: prices.input,
          outputPerMillionUsd: prices.output,
          pricingSourceUrl:
            prices.input !== null || prices.output !== null ? candidate.url.toString() : null,
        },
        inferenceProviders: [providerName],
        executableInGateway: false,
        gatewayProviderId: null,
        gatewayModelId: null,
        verificationStatus: "discovered_unverified",
        primarySource: "searxng",
        sourceUrl: candidate.url.toString(),
        sources: [
          {
            engine: "searxng",
            url: candidate.url.toString(),
            retrievedAt,
            verificationStatus: "discovered_unverified",
            title: docTitle ?? undefined,
          },
        ],
        retrievedAt,
        lastUpdatedAt: retrievedAt,
      });
    } catch {
      // Skip failing or slow page cleanly without breaking ingestion.
    }
  }

  return {
    status: "ok",
    models: discoveredModels,
    discoveredPages,
    error: null,
    note: `Discovered ${discoveredPages.length} official doc page(s) and extracted ${discoveredModels.length} candidate model record(s).`,
  };
}
