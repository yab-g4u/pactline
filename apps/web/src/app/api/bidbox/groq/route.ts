import { z } from "zod";
import { isSameOriginRequest } from "@/lib/auth";
import { runGroqProcurementExplainability } from "@/lib/bidbox/groq";
import {
  buildRateLimitHeaders,
  checkRateLimit,
  createRateLimitedResponse,
  extractClientKey,
} from "@/lib/bidbox/rate-limit";
import { validateProcurementTopic } from "@/lib/bidbox/search-guard";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const GROQ_RATE_LIMIT = {
  bucket: "bidbox_groq_ai",
  limit: 20,
  windowMs: 60_000,
};

const RequestSchema = z.object({
  caseReference: z.string().min(1).max(80),
  caseTitle: z.string().min(1).max(240),
  country: z.string().min(1).max(32),
  currency: z.string().min(1).max(12),
  bidDeadline: z.string().min(4).max(32),
  subject: z.string().min(2).max(200),
  question: z.string().min(3).max(400),
  evidenceSnippets: z.array(z.string().max(600)).max(20).default([]),
  arithmeticSummary: z.array(z.string().max(400)).max(20).default([]),
  priceOutlierSummary: z.array(z.string().max(400)).max(20).default([]),
  searchResults: z
    .array(
      z.object({
        title: z.string().max(200),
        url: z.string().max(500),
        snippet: z.string().max(500),
        engine: z.string().max(64),
      }),
    )
    .max(8)
    .optional(),
  pricing: z
    .object({
      inputUsdPerMillion: z.number().min(0).max(100),
      outputUsdPerMillion: z.number().min(0).max(100),
    })
    .optional(),
});

export async function GET() {
  return Response.json({
    groqConfigured: Boolean(process.env.GROQ_API_KEY?.trim()),
    model: process.env.GROQ_MODEL?.trim() || "llama-3.3-70b-versatile",
    scope: "public-procurement-only",
    rateLimit: {
      requestsPerMinute: GROQ_RATE_LIMIT.limit,
    },
  });
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return Response.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }

  const rlDecision = checkRateLimit(extractClientKey(request), GROQ_RATE_LIMIT);
  if (!rlDecision.allowed) {
    return createRateLimitedResponse(rlDecision);
  }
  const rlHeaders = buildRateLimitHeaders(rlDecision);

  if (!process.env.GROQ_API_KEY?.trim()) {
    return Response.json(
      {
        error:
          "GROQ_API_KEY is not configured in Settings > Secrets. BidBox continues with deterministic natural-language explanations.",
        code: "GROQ_KEY_MISSING",
      },
      { status: 503, headers: rlHeaders },
    );
  }

  let jsonBody: unknown;
  try {
    jsonBody = await request.json();
  } catch {
    return Response.json(
      { error: "Request body must be valid JSON." },
      { status: 400, headers: rlHeaders },
    );
  }

  const parsed = RequestSchema.safeParse(jsonBody);
  if (!parsed.success) {
    return Response.json(
      { error: "Invalid Groq procurement explainability payload." },
      { status: 400, headers: rlHeaders },
    );
  }

  const topic = validateProcurementTopic(parsed.data.question, "all_procurement", {
    hasCaseContext: true,
  });
  if (!topic.allowed) {
    return Response.json(
      { error: topic.reason ?? "Question outside public procurement scope.", code: "OUT_OF_SCOPE" },
      { status: 400, headers: rlHeaders },
    );
  }

  try {
    const result = await runGroqProcurementExplainability(
      parsed.data,
      parsed.data.pricing,
    );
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
    const msg = err instanceof Error ? err.message : "Groq request failed";
    const status = msg.includes("outside") || msg.includes("restricted") ? 400 : 502;
    return Response.json({ error: msg }, { status, headers: rlHeaders });
  }
}
