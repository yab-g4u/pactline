import { z } from "zod";
import { isSameOriginRequest } from "@/lib/auth";
import {
  buildRateLimitHeaders,
  checkRateLimit,
  createRateLimitedResponse,
  extractClientKey,
} from "@/lib/bidbox/rate-limit";
import {
  resolveSafeSearxngUrl,
  validateProcurementTopic,
} from "@/lib/bidbox/search-guard";
import { runProcurementSearxngSearch } from "@/lib/bidbox/searxng";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const SEARCH_RATE_LIMIT = {
  bucket: "bidbox_searxng_search",
  limit: 25,
  windowMs: 60_000,
};

const SearchSchema = z.object({
  query: z.string().min(3).max(400),
  category: z
    .enum([
      "all_procurement",
      "reference_pricing",
      "regulatory_gmp",
      "supplier_registry",
    ])
    .optional(),
  limit: z.number().int().min(1).max(12).optional(),
  instanceUrl: z.string().max(240).optional(),
});

export function GET() {
  const safeCustomUrl = resolveSafeSearxngUrl(process.env.SEARXNG_URL);
  return Response.json({
    searxngConfigured: true,
    apiKeyRequired: false,
    customInstanceConfigured: Boolean(safeCustomUrl),
    scope: "public-procurement-only",
    rateLimit: {
      requestsPerMinute: SEARCH_RATE_LIMIT.limit,
    },
  });
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return Response.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }

  const rlDecision = checkRateLimit(extractClientKey(request), SEARCH_RATE_LIMIT);
  if (!rlDecision.allowed) {
    return createRateLimitedResponse(rlDecision);
  }
  const rlHeaders = buildRateLimitHeaders(rlDecision);

  let jsonBody: unknown;
  try {
    jsonBody = await request.json();
  } catch {
    return Response.json(
      { error: "Request body must be valid JSON." },
      { status: 400, headers: rlHeaders },
    );
  }

  const parsed = SearchSchema.safeParse(jsonBody);
  if (!parsed.success) {
    return Response.json(
      { error: "Search query must be 3 to 400 characters." },
      { status: 400, headers: rlHeaders },
    );
  }

  if (parsed.data.instanceUrl?.trim() && !resolveSafeSearxngUrl(parsed.data.instanceUrl)) {
    return Response.json(
      {
        error:
          "Custom SearXNG instance URL must be a valid public HTTP(S) address (local/private network URLs are blocked).",
      },
      { status: 400, headers: rlHeaders },
    );
  }

  const topic = validateProcurementTopic(
    parsed.data.query,
    parsed.data.category ?? "all_procurement",
  );
  if (!topic.allowed) {
    return Response.json(
      {
        error: topic.reason ?? "Query must be related to public procurement.",
        code: "OUT_OF_SCOPE",
      },
      { status: 400, headers: rlHeaders },
    );
  }

  try {
    const result = await runProcurementSearxngSearch(parsed.data);
    return Response.json(
      {
        ...result,
        rateLimit: {
          limit: rlDecision.limit,
          remaining: rlDecision.remaining,
        },
      },
      { status: 200, headers: rlHeaders },
    );
  } catch (err) {
    return Response.json(
      {
        error: err instanceof Error ? err.message : "Procurement search failed.",
        scopedQuery: topic.scopedQuery,
      },
      { status: 502, headers: rlHeaders },
    );
  }
}
