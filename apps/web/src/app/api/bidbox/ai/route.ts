import { isSameOriginRequest } from "@/lib/auth";
import {
  aiClassifyDocument,
  aiDraftClarifications,
  aiExtractRequirements,
  aiMatchBidCompliance,
} from "@/lib/bidbox/gemini";
import {
  buildRateLimitHeaders,
  checkRateLimit,
  createRateLimitedResponse,
  extractClientKey,
} from "@/lib/bidbox/rate-limit";
import type { BidDocument, Requirement, TokenPricingConfig } from "@/lib/bidbox/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const GEMINI_RATE_LIMIT = {
  bucket: "bidbox_gemini_ai",
  limit: 20,
  windowMs: 60_000,
};

function normalizeDocFromPages(
  role: "tender" | "bid" | "contract",
  documentName: string,
  pages: Array<{ pageNumber: number; text: string; readability?: "Readable" | "Low confidence" | "Unreadable" }>,
): BidDocument {
  return {
    id: `doc_api_${Date.now().toString(36)}`,
    role,
    filename: documentName,
    mimeType: "text/plain",
    uploadedAt: new Date().toISOString(),
    redactedCount: 0,
    redactionSummary: { emails: 0, phones: 0, ids: 0, names: 0 },
    pages: pages.map((p) => ({
      pageNumber: p.pageNumber,
      text: p.text,
      readability: p.readability ?? "Readable",
      charCount: p.text.length,
    })),
  };
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return Response.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }

  const rlDecision = checkRateLimit(extractClientKey(request), GEMINI_RATE_LIMIT);
  if (!rlDecision.allowed) {
    return createRateLimitedResponse(rlDecision);
  }
  const rlHeaders = buildRateLimitHeaders(rlDecision);

  if (!process.env.GEMINI_API_KEY?.trim()) {
    return Response.json(
      {
        error:
          "GEMINI_API_KEY is not configured in Settings > Secrets. BidBox is running in deterministic Sandbox mode.",
        code: "GEMINI_KEY_MISSING",
      },
      { status: 503, headers: rlHeaders },
    );
  }

  let body: {
    task?: string;
    pricing?: TokenPricingConfig;
    tenderDocument?: BidDocument;
    document?: BidDocument;
    bidDocument?: BidDocument;
    documentName?: string;
    pages?: Array<{ pageNumber: number; text: string; readability?: "Readable" | "Low confidence" | "Unreadable" }>;
    requirements?: Requirement[];
    bidderId?: string;
    companyName?: string;
    submissionOrder?: number;
  };

  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "Request body must be JSON" }, { status: 400, headers: rlHeaders });
  }

  try {
    if (body.task === "extract_requirements") {
      const tenderDoc =
        body.tenderDocument ??
        (body.documentName && Array.isArray(body.pages)
          ? normalizeDocFromPages("tender", body.documentName, body.pages)
          : null);
      if (tenderDoc) {
        const result = await aiExtractRequirements({
          tenderDocument: tenderDoc,
          pricing: body.pricing,
        });
        return Response.json(
          {
            ...result,
            kept: result.requirements,
            model: result.telemetry.model,
            inputTokens: result.telemetry.inputTokens,
            outputTokens: result.telemetry.outputTokens,
            discardedUnverified: result.telemetry.findingsDiscardedUnverified,
          },
          { headers: rlHeaders },
        );
      }
    }

    if (body.task === "classify_document" && body.document) {
      const result = await aiClassifyDocument({
        document: body.document,
        pricing: body.pricing,
      });
      return Response.json(result, { headers: rlHeaders });
    }

    if (body.task === "match_compliance" && Array.isArray(body.requirements)) {
      const bidDoc =
        body.bidDocument ??
        (body.documentName && Array.isArray(body.pages)
          ? normalizeDocFromPages("bid", body.documentName, body.pages)
          : null);
      if (bidDoc) {
        const result = await aiMatchBidCompliance({
          requirements: body.requirements,
          bidderId: body.bidderId ?? "bid_1",
          companyName: body.companyName ?? "Submitted Bidder",
          bidDocument: bidDoc,
          pricing: body.pricing,
        });
        return Response.json(
          {
            ...result,
            kept: result.cells.map((c) => ({
              requirementId: c.requirementId,
              status: c.status,
              summary: c.summary,
              page: c.evidence?.page ?? 1,
              exactQuote: c.evidence?.exactQuote ?? "",
            })),
            model: result.telemetry.model,
            inputTokens: result.telemetry.inputTokens,
            outputTokens: result.telemetry.outputTokens,
            discardedUnverified: result.telemetry.findingsDiscardedUnverified,
          },
          { headers: rlHeaders },
        );
      }
    }

    if (
      body.task === "draft_clarifications" &&
      body.tenderDocument &&
      Array.isArray(body.requirements) &&
      body.bidderId &&
      body.companyName
    ) {
      const result = await aiDraftClarifications({
        bidderId: body.bidderId,
        companyName: body.companyName,
        submissionOrder: body.submissionOrder ?? 1,
        tenderDocument: body.tenderDocument,
        requirements: body.requirements,
        pricing: body.pricing,
      });
      return Response.json(result, { headers: rlHeaders });
    }

    return Response.json(
      { error: "Unsupported AI task or missing required document payload." },
      { status: 400, headers: rlHeaders },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gemini request failed";
    return Response.json({ error: message }, { status: 502, headers: rlHeaders });
  }
}
