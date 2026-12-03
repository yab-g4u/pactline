import {
  buildPriceComparisonTable,
  evaluatePriceSchedule,
  formatMoney,
} from "./math";
import { lintGeneratedText } from "./policy";
import type {
  BidBoxCase,
  ComplianceCell,
  ExplainableBrief,
  ExplainableFactor,
} from "./types";

/**
 * Generates transparent, deterministic natural-language explanations grounded strictly
 * in code-verified arithmetic, date checks, and exact document citations.
 */
export function buildDeterministicCellExplanation(
  c: BidBoxCase,
  cell: ComplianceCell,
): ExplainableBrief {
  const req = c.requirements.find((r) => r.id === cell.requirementId);
  const bidder = c.bidders.find((b) => b.id === cell.bidderId);
  const factors: ExplainableFactor[] = [];
  const citationsUsed: string[] = [];

  if (req) {
    const reqCite = `${req.documentName}, p.${req.page}`;
    citationsUsed.push(reqCite);
    factors.push({
      label: "Locked Tender Rule",
      observation: `${req.code} (${req.title}) uses deterministic rule check "${req.checkType}".`,
      citation: `${reqCite}: "${req.exactQuote}"`,
    });
  }

  if (cell.evidence) {
    const evCite = `${cell.evidence.documentName}, p.${cell.evidence.page}`;
    citationsUsed.push(evCite);
    factors.push({
      label: cell.evidence.verifiedOnPage ? "Verified Bid Citation" : "Page Readability Notice",
      observation: cell.evidence.verifiedOnPage
        ? `Exact quote verified on page ${cell.evidence.page} of ${cell.evidence.documentName}.`
        : `Page ${cell.evidence.page} could not be read automatically and was routed to Unclear.`,
      citation: `${evCite}: "${cell.evidence.exactQuote}"`,
    });
  } else {
    factors.push({
      label: "Evidence Check",
      observation: "No supporting clause or certificate reference was found in readable submission pages.",
    });
  }

  if (cell.promptInjectionFlag) {
    factors.push({
      label: "Untrusted Document Warning",
      observation:
        "Submission contains text phrased as an instruction to the evaluator; BidBox ignored the instruction and flagged it for committee awareness.",
      citation: `${cell.promptInjectionFlag.documentName}, p.${cell.promptInjectionFlag.page}: "${cell.promptInjectionFlag.exactQuote}"`,
    });
  }

  let plainSummary = "";
  let committeeNextStep = "";

  if (cell.status === "Met") {
    plainSummary = `Submission #${bidder?.submissionOrder ?? "?"} (${bidder?.companyName ?? cell.bidderId}) is marked Met on ${req?.code ?? cell.requirementId} because the required text and deterministic thresholds match the locked tender clause on ${cell.evidence?.documentName ?? "the bid"} page ${cell.evidence?.page ?? "?"}.`;
    committeeNextStep = "No clarification needed; confirm during Gate (c) review.";
  } else if (cell.status === "Not met") {
    plainSummary = `Submission #${bidder?.submissionOrder ?? "?"} (${bidder?.companyName ?? cell.bidderId}) is marked Not met on ${req?.code ?? cell.requirementId}: ${cell.summary}`;
    committeeNextStep =
      "Review the cited page alongside tender requirements and decide whether a Gate (b) clarification or non-responsiveness finding applies.";
  } else if (cell.status === "Missing") {
    plainSummary = `Submission #${bidder?.submissionOrder ?? "?"} (${bidder?.companyName ?? cell.bidderId}) is marked Missing on ${req?.code ?? cell.requirementId} because no verifiable supporting evidence appeared in readable bid pages.`;
    committeeNextStep =
      "Use the Gate (b) clarification draft to ask the bidder whether the document was omitted or can be referenced.";
  } else {
    plainSummary = `Submission #${bidder?.submissionOrder ?? "?"} (${bidder?.companyName ?? cell.bidderId}) is marked Unclear on ${req?.code ?? cell.requirementId} because the relevant page is scanned/unreadable or requires human verification.`;
    committeeNextStep =
      "Inspect the original scanned document manually or request a machine-readable copy via Gate (b).";
  }

  return {
    id: `xai_det_${cell.id}`,
    createdAt: new Date().toISOString(),
    provider: "deterministic",
    model: "Deterministic XAI Rules",
    subject: `${req?.code ?? cell.requirementId} — #${bidder?.submissionOrder ?? "?"} ${bidder?.companyName ?? cell.bidderId}`,
    question: `Explain why ${bidder?.companyName ?? cell.bidderId} received status "${cell.status}" on ${req?.code ?? cell.requirementId}.`,
    plainSummary: lintGeneratedText(plainSummary).sanitized,
    factors: factors.map((f) => ({
      ...f,
      observation: lintGeneratedText(f.observation).sanitized,
    })),
    committeeNextStep: lintGeneratedText(committeeNextStep).sanitized,
    citationsUsed: Array.from(new Set(citationsUsed)),
  };
}

export function buildDeterministicCaseSummaryBrief(c: BidBoxCase): ExplainableBrief {
  const priceEval = evaluatePriceSchedule(c.priceLineItems, c.bidders, c.currency);
  const comparisons = buildPriceComparisonTable({
    items: priceEval.recomputedItems,
    bidders: c.bidders,
    referencePrices: c.referencePrices,
    pastAwards: c.supplierAwards,
    targetCurrency: c.currency,
  });

  const factors: ExplainableFactor[] = [];
  const citationsUsed: string[] = [];

  const metCount = c.complianceCells.filter((cl) => cl.status === "Met").length;
  const notMetCount = c.complianceCells.filter((cl) => cl.status === "Not met").length;
  const missingCount = c.complianceCells.filter((cl) => cl.status === "Missing").length;
  const unclearCount = c.complianceCells.filter((cl) => cl.status === "Unclear").length;

  factors.push({
    label: "Compliance Matrix Overview",
    observation: c.requirementsLocked
      ? `${c.complianceCells.length} checked cell(s): ${metCount} Met, ${notMetCount} Not met, ${missingCount} Missing, ${unclearCount} Unclear across ${c.bidders.length} submission(s).`
      : "Requirements are not yet locked at Gate (a); bid evaluation remains blocked until an officer locks the rule list.",
  });

  for (const f of priceEval.findings) {
    const cite = `${f.evidence.documentName}, p.${f.evidence.page}`;
    citationsUsed.push(cite);
    factors.push({
      label: `Arithmetic Notice — #${f.submissionOrder} ${f.companyName}`,
      observation: f.proposedCorrection,
      citation: cite,
    });
  }

  for (const row of comparisons) {
    const outliers = row.bidders.filter(
      (b) => b.status === "Unusually high" || b.status === "Unusually low",
    );
    for (const o of outliers) {
      factors.push({
        label: `Price Outlier (${o.status}) — ${row.itemName}`,
        observation: `#${o.submissionOrder} ${o.companyName} quoted ${formatMoney(o.unitPrice, o.currency)} vs median ${row.median !== null ? formatMoney(row.median, row.currency) : "N/A"} (${o.note}).`,
      });
    }
  }

  for (const inj of c.promptInjections) {
    const cite = `${inj.documentName}, p.${inj.page}`;
    citationsUsed.push(cite);
    factors.push({
      label: `Prompt-Injection Guard — ${inj.companyName}`,
      observation: `${inj.label}. BidBox ignored the text automatically.`,
      citation: cite,
    });
  }

  const plainSummary = [
    `Case ${c.referenceNumber} (${c.bidders.length} submission(s) in submission order) has ${priceEval.findings.length} deterministic arithmetic notice(s)`,
    `and ${comparisons.reduce((acc, r) => acc + r.bidders.filter((b) => b.status === "Unusually high" || b.status === "Unusually low").length, 0)} MAD price outlier(s) worth a closer look.`,
    c.promptInjections.length > 0
      ? `${c.promptInjections.length} submission(s) contain evaluator instructions that were ignored and flagged.`
      : "",
    "All numbers and dates were verified in deterministic code; no bidder ranking or award preference is implied.",
  ]
    .filter(Boolean)
    .join(" ");

  return {
    id: `xai_case_${c.id}`,
    createdAt: new Date().toISOString(),
    provider: "deterministic",
    model: "Deterministic XAI Summary",
    subject: `${c.referenceNumber} — Committee Case Overview`,
    question: "Summarize the key evidence findings, arithmetic checks, and price outliers in plain language.",
    plainSummary: lintGeneratedText(plainSummary).sanitized,
    factors: factors.map((f) => ({
      ...f,
      observation: lintGeneratedText(f.observation).sanitized,
    })),
    committeeNextStep:
      "Confirm missing/unclear clarifications at Gate (b), review MAD price outliers in the Price Distribution Chart, and sign Gate (c) to finalise the PDF pack.",
    citationsUsed: Array.from(new Set(citationsUsed)),
  };
}
