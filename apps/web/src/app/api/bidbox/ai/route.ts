import { isSameOriginRequest } from "@/lib/auth";
import {
  aiClassifyDocument,
  aiDraftClarifications,
  aiExtractRequirements,
  aiMatchBidCompliance,
} from "@/lib/bidbox/gemini";
import type { BidDocument, Requirement, TokenPricingConfig } from "@/lib/bidbox/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return Response.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }

  if (!process.env.GEMINI_API_KEY?.trim()) {
    return Response.json(
      {
        error:
          "GEMINI_API_KEY is not configured in Settings > Secrets. BidBox is running in deterministic Sandbox mode.",
        code: "GEMINI_KEY_MISSING",
      },
      { status: 503 },
    );
  }

  let body: {
    task?: string;
    pricing?: TokenPricingConfig;
    tenderDocument?: BidDocument;
    document?: BidDocument;
    bidDocument?: BidDocument;
    requirements?: Requirement[];
    bidderId?: string;
    companyName?: string;
    submissionOrder?: number;
  };

  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "Request body must be JSON" }, { status: 400 });
  }

  try {
    if (body.task === "extract_requirements" && body.tenderDocument) {
      const result = await aiExtractRequirements({
        tenderDocument: body.tenderDocument,
        pricing: body.pricing,
      });
      return Response.json(result);
    }

    if (body.task === "classify_document" && body.document) {
      const result = await aiClassifyDocument({
        document: body.document,
        pricing: body.pricing,
      });
      return Response.json(result);
    }

    if (
      body.task === "match_compliance" &&
      body.bidDocument &&
      Array.isArray(body.requirements) &&
      body.bidderId &&
      body.companyName
    ) {
      const result = await aiMatchBidCompliance({
        requirements: body.requirements,
        bidderId: body.bidderId,
        companyName: body.companyName,
        bidDocument: body.bidDocument,
        pricing: body.pricing,
      });
      return Response.json(result);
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
      return Response.json(result);
    }

    return Response.json(
      { error: "Unsupported AI task or missing required document payload." },
      { status: 400 },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gemini request failed";
    return Response.json({ error: message }, { status: 502 });
  }
}
