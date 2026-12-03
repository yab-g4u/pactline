import { lintGeneratedText, redactPersonalData } from "./policy";
import {
  type ProcurementSearchCategory,
  resolveSafeSearxngUrl,
  sanitizeExternalHttpUrl,
  stripHtmlTags,
  validateProcurementTopic,
} from "./search-guard";
import type { SearxngSearchResult } from "./types";

export interface SearxngSearchResponse {
  query: string;
  scopedQuery: string;
  category: ProcurementSearchCategory;
  searxngConfigured: boolean;
  apiKeyRequired: false;
  mode: "custom-searxng" | "public-searxng" | "open-procurement-index";
  results: SearxngSearchResult[];
  enginesUsed: string[];
  directSearxngLinks: Array<{ label: string; url: string }>;
}

interface RawSearxngResult {
  title?: string;
  url?: string;
  content?: string;
  engine?: string;
  engines?: string[];
  publishedDate?: string;
}

const PUBLIC_SEARXNG_INSTANCES = [
  "https://searx.be",
  "https://priv.au",
  "https://search.inetol.net",
  "https://paulgo.io",
];

function sanitizeResult(
  rawTitle: string,
  rawUrl: string | undefined,
  rawSnippet: string,
  engine: string,
  publishedDate?: string,
): SearxngSearchResult | null {
  const safeUrl = sanitizeExternalHttpUrl(rawUrl);
  if (!safeUrl) return null;

  const titleClean = stripHtmlTags(rawTitle).slice(0, 180);
  if (!titleClean) return null;

  const snippetClean = stripHtmlTags(rawSnippet).slice(0, 360);
  return {
    title: lintGeneratedText(redactPersonalData(titleClean).redactedText).sanitized,
    url: safeUrl,
    snippet:
      lintGeneratedText(redactPersonalData(snippetClean).redactedText).sanitized ||
      "Public procurement record returned without extended summary.",
    engine,
    publishedDate: publishedDate ? stripHtmlTags(publishedDate).slice(0, 32) : undefined,
  };
}

function parseSearxngHtmlResults(html: string, maxResults: number): SearxngSearchResult[] {
  const out: SearxngSearchResult[] = [];
  const articleRx = /<article[^>]*class="[^"]*\bresult\b[^"]*"[^>]*>([\s\S]*?)<\/article>/gi;
  let match: RegExpExecArray | null;
  while ((match = articleRx.exec(html)) !== null && out.length < maxResults) {
    const block = match[1] ?? "";
    const urlMatch = block.match(/<a[^>]+href="(https?:\/\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
    if (!urlMatch) continue;
    const contentMatch = block.match(/<p[^>]*class="[^"]*content[^"]*"[^>]*>([\s\S]*?)<\/p>/i);
    const cleaned = sanitizeResult(
      urlMatch[2] ?? "",
      urlMatch[1],
      contentMatch?.[1] ?? "",
      "searxng",
    );
    if (cleaned) out.push(cleaned);
  }
  return out;
}

async function querySingleSearxngHost(
  baseUrl: URL,
  scopedQuery: string,
  maxResults: number,
): Promise<{ results: SearxngSearchResult[]; enginesUsed: string[] } | null> {
  // 1) Try JSON format (works without any API key on JSON-enabled SearXNG instances)
  try {
    const jsonUrl = new URL("/search", baseUrl);
    jsonUrl.searchParams.set("q", scopedQuery);
    jsonUrl.searchParams.set("format", "json");
    jsonUrl.searchParams.set("categories", "general");
    jsonUrl.searchParams.set("language", "en");
    jsonUrl.searchParams.set("safesearch", "1");

    const res = await fetch(jsonUrl.toString(), {
      method: "GET",
      headers: {
        Accept: "application/json",
        "User-Agent": "BidBox-Procurement-Assistant/1.0",
      },
      signal: AbortSignal.timeout(4500),
    });

    if (res.ok) {
      const contentType = res.headers.get("content-type") ?? "";
      if (contentType.includes("json")) {
        const raw = (await res.json().catch(() => null)) as {
          results?: RawSearxngResult[];
        } | null;
        if (raw && Array.isArray(raw.results) && raw.results.length > 0) {
          const engines = new Set<string>();
          const parsed: SearxngSearchResult[] = [];
          for (const item of raw.results) {
            if (parsed.length >= maxResults) break;
            const engine =
              (Array.isArray(item.engines) && item.engines[0]) || item.engine || "searxng";
            const cleaned = sanitizeResult(
              item.title ?? "",
              item.url,
              item.content ?? "",
              engine,
              item.publishedDate,
            );
            if (cleaned) {
              engines.add(engine);
              parsed.push(cleaned);
            }
          }
          if (parsed.length > 0) {
            return { results: parsed, enginesUsed: Array.from(engines) };
          }
        }
      }
    }
  } catch {
    // fall through to HTML parsing
  }

  // 2) Try standard SearXNG HTML endpoint (works even when format=json is disabled)
  try {
    const htmlUrl = new URL("/search", baseUrl);
    htmlUrl.searchParams.set("q", scopedQuery);
    htmlUrl.searchParams.set("categories", "general");
    htmlUrl.searchParams.set("language", "en");
    htmlUrl.searchParams.set("safesearch", "1");

    const htmlRes = await fetch(htmlUrl.toString(), {
      method: "GET",
      headers: {
        Accept: "text/html",
        "User-Agent": "BidBox-Procurement-Assistant/1.0",
      },
      signal: AbortSignal.timeout(4500),
    });

    if (htmlRes.ok) {
      const html = await htmlRes.text();
      if (!/Making sure you(?:'|&#39;)re not a bot/i.test(html)) {
        const parsed = parseSearxngHtmlResults(html, maxResults);
        if (parsed.length > 0) {
          return { results: parsed, enginesUsed: ["searxng-html"] };
        }
      }
    }
  } catch {
    // caller handles fallback
  }

  return null;
}

function extractDrugKeyword(query: string): string {
  const cleaned = query
    .replace(/\b(who|msh|efda|ppb|kemsa|epss|gmp|reference|unit|price|tender|procurement|medicine|medicines|supplier|debarment|ethiopia|kenya|capsules?|tablets?|sachet|vials?|international)\b/gi, " ")
    .replace(/[^A-Za-z0-9\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const tokens = cleaned.split(" ").filter((t) => t.length >= 4 && !/^\d/.test(t));
  return tokens[0] || "amoxicillin";
}

async function queryOpenProcurementFallbacks(
  cleanQuery: string,
  scopedQuery: string,
  category: ProcurementSearchCategory,
  maxResults: number,
): Promise<{ results: SearxngSearchResult[]; enginesUsed: string[] }> {
  const results: SearxngSearchResult[] = [];
  const enginesUsed = new Set<string>();
  const drugKeyword = extractDrugKeyword(cleanQuery);

  const tasks: Array<Promise<void>> = [];

  // 1) World Bank Procurement & Public Documents API (zero API key required)
  tasks.push(
    (async () => {
      try {
        const wbUrl = new URL("https://search.worldbank.org/api/v3/wds");
        wbUrl.searchParams.set("format", "json");
        wbUrl.searchParams.set("qterm", scopedQuery);
        wbUrl.searchParams.set("rows", "4");

        const res = await fetch(wbUrl.toString(), {
          headers: { "User-Agent": "BidBox-Procurement-Assistant/1.0" },
          signal: AbortSignal.timeout(5000),
        });
        if (!res.ok) return;
        const data = (await res.json().catch(() => null)) as {
          documents?: Record<
            string,
            {
              id?: string;
              display_title?: string;
              url?: string;
              pdfurl?: string;
              docdt?: string;
              count?: string;
              docty?: string;
              majdocty?: string;
            }
          >;
        } | null;
        if (!data?.documents) return;

        for (const [key, doc] of Object.entries(data.documents)) {
          if (key === "facets" || !doc) continue;
          const link = doc.url || doc.pdfurl;
          const title = doc.display_title || doc.docty || `World Bank Document ${doc.id ?? key}`;
          const snippet = [
            doc.docty || doc.majdocty || "Public procurement / health project document",
            doc.count ? `Country: ${doc.count}` : "",
            doc.docdt ? `Date: ${doc.docdt.slice(0, 10)}` : "",
          ]
            .filter(Boolean)
            .join(" · ");
          const cleaned = sanitizeResult(
            title,
            link,
            snippet,
            "worldbank-procurement",
            doc.docdt?.slice(0, 10),
          );
          if (cleaned) {
            enginesUsed.add("worldbank-procurement");
            results.push(cleaned);
          }
        }
      } catch {
        // ignore individual source timeout
      }
    })(),
  );

  // 2) OpenFDA Drug & Manufacturer Registry (zero API key required)
  if (category === "reference_pricing" || category === "regulatory_gmp" || category === "all_procurement") {
    tasks.push(
      (async () => {
        try {
          const fdaUrl = new URL("https://api.fda.gov/drug/ndc.json");
          fdaUrl.searchParams.set("search", `generic_name:${drugKeyword}`);
          fdaUrl.searchParams.set("limit", "3");

          const res = await fetch(fdaUrl.toString(), {
            headers: { "User-Agent": "BidBox-Procurement-Assistant/1.0" },
            signal: AbortSignal.timeout(5000),
          });
          if (!res.ok) return;
          const data = (await res.json().catch(() => null)) as {
            results?: Array<{
              product_ndc?: string;
              generic_name?: string;
              dosage_form?: string;
              labeler_name?: string;
              marketing_category?: string;
              finished?: boolean;
            }>;
          } | null;
          for (const item of data?.results ?? []) {
            const title = `${item.generic_name ?? drugKeyword} (${item.dosage_form ?? "Dosage form"}) — ${item.labeler_name ?? "Registered Labeler"}`;
            const snippet = `OpenFDA NDC ${item.product_ndc ?? "N/A"} · Category: ${item.marketing_category ?? "Regulatory listing"} · Finished product: ${item.finished ? "Yes" : "Verify status"}`;
            const lookupUrl = `https://www.accessdata.fda.gov/scripts/cder/daf/index.cfm?event=BasicSearch.process`;
            const cleaned = sanitizeResult(title, lookupUrl, snippet, "openfda-registry");
            if (cleaned) {
              enginesUsed.add("openfda-registry");
              results.push(cleaned);
            }
          }
        } catch {
          // ignore
        }
      })(),
    );
  }

  // 3) Wikipedia / Wikimedia Public Reference Search (zero API key required)
  tasks.push(
    (async () => {
      try {
        const wikiUrl = new URL("https://en.wikipedia.org/w/api.php");
        wikiUrl.searchParams.set("action", "query");
        wikiUrl.searchParams.set("list", "search");
        wikiUrl.searchParams.set("srsearch", cleanQuery);
        wikiUrl.searchParams.set("format", "json");
        wikiUrl.searchParams.set("srlimit", "3");

        const res = await fetch(wikiUrl.toString(), {
          headers: { "User-Agent": "BidBox-Procurement-Assistant/1.0" },
          signal: AbortSignal.timeout(4500),
        });
        if (!res.ok) return;
        const data = (await res.json().catch(() => null)) as {
          query?: {
            search?: Array<{ title?: string; snippet?: string; pageid?: number }>;
          };
        } | null;
        for (const item of data?.query?.search ?? []) {
          if (!item.title) continue;
          const articleUrl = `https://en.wikipedia.org/wiki/${encodeURIComponent(item.title.replace(/\s+/g, "_"))}`;
          const cleaned = sanitizeResult(
            item.title,
            articleUrl,
            item.snippet ?? "",
            "wikipedia",
          );
          if (cleaned) {
            enginesUsed.add("wikipedia");
            results.push(cleaned);
          }
        }
      } catch {
        // ignore
      }
    })(),
  );

  await Promise.all(tasks);
  return {
    results: results.slice(0, maxResults),
    enginesUsed: Array.from(enginesUsed),
  };
}

export function buildDirectSearxngLinks(
  scopedQuery: string,
  customHost?: URL | null,
): Array<{ label: string; url: string }> {
  const hosts = customHost
    ? [customHost.origin, ...PUBLIC_SEARXNG_INSTANCES.slice(0, 2)]
    : PUBLIC_SEARXNG_INSTANCES.slice(0, 3);

  return hosts.map((origin) => {
    const u = new URL("/search", origin);
    u.searchParams.set("q", scopedQuery);
    u.searchParams.set("categories", "general");
    return {
      label: new URL(origin).hostname,
      url: u.toString(),
    };
  });
}

export async function runProcurementSearxngSearch(input: {
  query: string;
  category?: ProcurementSearchCategory;
  limit?: number;
  instanceUrl?: string;
}): Promise<SearxngSearchResponse> {
  const category: ProcurementSearchCategory = input.category ?? "all_procurement";
  const validation = validateProcurementTopic(input.query, category);
  if (!validation.allowed) {
    throw new Error(validation.reason || "Query is outside public procurement scope.");
  }

  const maxResults = Math.min(Math.max(input.limit ?? 8, 1), 12);
  const overrideUrl = resolveSafeSearxngUrl(input.instanceUrl);
  const envUrl = resolveSafeSearxngUrl(process.env.SEARXNG_URL);
  const customUrl = overrideUrl ?? envUrl;

  const directSearxngLinks = buildDirectSearxngLinks(validation.scopedQuery, customUrl);

  // 1) Try user/env SearXNG URL if provided (no API key required)
  if (customUrl) {
    const hit = await querySingleSearxngHost(customUrl, validation.scopedQuery, maxResults);
    if (hit && hit.results.length > 0) {
      return {
        query: validation.sanitizedQuery,
        scopedQuery: validation.scopedQuery,
        category,
        searxngConfigured: true,
        apiKeyRequired: false,
        mode: "custom-searxng",
        results: hit.results,
        enginesUsed: hit.enginesUsed,
        directSearxngLinks,
      };
    }
  }

  // 2) Try public zero-API-key SearXNG instances concurrently
  for (const instance of PUBLIC_SEARXNG_INSTANCES.slice(0, 2)) {
    const safePublic = resolveSafeSearxngUrl(instance);
    if (!safePublic) continue;
    const hit = await querySingleSearxngHost(safePublic, validation.scopedQuery, maxResults);
    if (hit && hit.results.length > 0) {
      return {
        query: validation.sanitizedQuery,
        scopedQuery: validation.scopedQuery,
        category,
        searxngConfigured: true,
        apiKeyRequired: false,
        mode: "public-searxng",
        results: hit.results,
        enginesUsed: hit.enginesUsed,
        directSearxngLinks,
      };
    }
  }

  // 3) Fallback to zero-API-key open procurement & medicine registries (World Bank, OpenFDA, Wikipedia)
  const fallback = await queryOpenProcurementFallbacks(
    validation.sanitizedQuery,
    validation.scopedQuery,
    category,
    maxResults,
  );

  return {
    query: validation.sanitizedQuery,
    scopedQuery: validation.scopedQuery,
    category,
    searxngConfigured: true,
    apiKeyRequired: false,
    mode: "open-procurement-index",
    results: fallback.results,
    enginesUsed: fallback.enginesUsed,
    directSearxngLinks,
  };
}
