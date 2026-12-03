import {
  buildPriceComparisonTable,
  checkDateAgainstDeadline,
  evaluatePriceSchedule,
  formatMoney,
} from "./math";
import {
  detectPromptInjection,
  lintGeneratedText,
  verifyQuoteOnPage,
} from "./policy";
import { verifyAuditLog } from "./audit";
import type {
  AuditEntry,
  BidBoxCase,
  BidDocument,
  ClarificationDraft,
  ComplianceCell,
  PromptInjectionAlert,
  Requirement,
} from "./types";

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function findMatchingQuoteLine(
  text: string,
  keywords: string[],
): string | null {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (const line of lines) {
    const lower = line.toLowerCase();
    if (keywords.some((kw) => lower.includes(kw.toLowerCase()))) {
      return line;
    }
  }
  return null;
}

/**
 * Rule 4 & Rule 1:
 * Deterministic checks run FIRST before any AI matching.
 * - Unreadable/low-confidence pages route to Unclear.
 * - Every finding cites an exact verified quote on that page.
 * - Untrusted instructions inside bids are flagged as prompt-injection warnings.
 */
export function runDeterministicComplianceEvaluation(
  c: BidBoxCase,
): {
  cells: ComplianceCell[];
  promptInjections: PromptInjectionAlert[];
  clarifications: ClarificationDraft[];
  limitations: string[];
} {
  if (!c.requirementsLocked) {
    throw new Error("Requirements must be locked via Gate (a) before evaluating bids.");
  }

  const cells: ComplianceCell[] = [];
  const promptInjections: PromptInjectionAlert[] = [];
  const clarifications: ClarificationDraft[] = [];
  const limitations: string[] = [];

  const sortedBidders = [...c.bidders].sort(
    (a, b) => a.submissionOrder - b.submissionOrder,
  );

  for (const bidder of sortedBidders) {
    const doc: BidDocument | undefined = c.documents.find(
      (d) => d.id === bidder.documentId || d.bidderId === bidder.id,
    );

    if (!doc) {
      limitations.push(
        `Submission #${bidder.submissionOrder} (${bidder.companyName}): no uploaded submission document found.`,
      );
      continue;
    }

    // Scan every page for untrusted evaluator instructions (prompt injection)
    let bidderInjection: PromptInjectionAlert | null = null;
    for (const page of doc.pages) {
      const inj = detectPromptInjection(page.text);
      if (inj.detected && inj.exactQuote && verifyQuoteOnPage(page.text, inj.exactQuote).verified) {
        const alert: PromptInjectionAlert = {
          id: `inj_${bidder.id}_p${page.pageNumber}`,
          bidderId: bidder.id,
          companyName: bidder.companyName,
          documentName: doc.filename,
          page: page.pageNumber,
          exactQuote: inj.exactQuote,
          label: "Document contains instructions to the evaluator",
        };
        promptInjections.push(alert);
        if (!bidderInjection) bidderInjection = alert;
      }
    }

    const unreadablePages = doc.pages.filter((p) => p.readability !== "Readable");
    if (unreadablePages.length === doc.pages.length) {
      limitations.push(
        `${bidder.companyName} (${doc.filename}): all ${doc.pages.length} page(s) are ${unreadablePages[0]?.readability ?? "Unreadable"}; routed to human review as Unclear.`,
      );
    } else if (unreadablePages.length > 0) {
      limitations.push(
        `${bidder.companyName} (${doc.filename}): page(s) ${unreadablePages.map((p) => p.pageNumber).join(", ")} flagged as low-confidence/unreadable.`,
      );
    }

    for (const req of c.requirements) {
      const cellId = `cell_${req.id}_${bidder.id}`;

      // If submission is entirely unreadable / image-only scan -> Unclear
      if (unreadablePages.length === doc.pages.length) {
        const refPage = doc.pages[0]!;
        cells.push({
          id: cellId,
          requirementId: req.id,
          bidderId: bidder.id,
          status: "Unclear",
          method: "deterministic",
          summary: `Page ${refPage.pageNumber} is ${refPage.readability.toLowerCase()} (${refPage.note ?? "scanned image"}). Routed to human review.`,
          evidence: {
            documentName: doc.filename,
            page: refPage.pageNumber,
            exactQuote: refPage.note ?? "Image-only page (0 machine-readable characters)",
            verifiedOnPage: false,
          },
          promptInjectionFlag: bidderInjection
            ? {
                documentName: bidderInjection.documentName,
                page: bidderInjection.page,
                exactQuote: bidderInjection.exactQuote,
                message: bidderInjection.label,
              }
            : null,
        });
        clarifications.push({
          id: `clr_${req.id}_${bidder.id}`,
          bidderId: bidder.id,
          companyName: bidder.companyName,
          submissionOrder: bidder.submissionOrder,
          requirementCode: req.code,
          question: `Regarding requirement ${req.code} (${req.title}): please provide a machine-readable copy of page ${refPage.pageNumber} of ${doc.filename} so the committee can verify compliance.`,
          citedDocument: doc.filename,
          citedPage: refPage.pageNumber,
          citedQuote: req.exactQuote,
          verifiedQuote: true,
          status: "Draft",
        });
        continue;
      }

      const keywords = (req.keywordHint ?? req.title)
        .split(/[,;|]/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 3);

      let matchedPageNum: number | null = null;
      let matchedQuote: string | null = null;

      for (const page of doc.pages) {
        if (page.readability !== "Readable") continue;
        const found = findMatchingQuoteLine(page.text, keywords);
        if (found && verifyQuoteOnPage(page.text, found).verified) {
          matchedPageNum = page.pageNumber;
          matchedQuote = found;
          break;
        }
      }

      // Deterministic check 1: Missing document / clause
      if (!matchedQuote || matchedPageNum === null) {
        // Check if explicit "Not attached / Missing / Not submitted" statement exists on any readable page
        let explicitMissingPage: number | null = null;
        let explicitMissingQuote: string | null = null;
        for (const page of doc.pages) {
          const line = findMatchingQuoteLine(page.text, [
            "missing",
            "not attached",
            "not submitted",
            "to follow",
            ...keywords.slice(0, 1),
          ]);
          if (
            line &&
            keywords.some((k) => line.toLowerCase().includes(k.toLowerCase())) &&
            verifyQuoteOnPage(page.text, line).verified
          ) {
            explicitMissingPage = page.pageNumber;
            explicitMissingQuote = line;
            break;
          }
        }

        const firstReadable = doc.pages.find((p) => p.readability === "Readable") ?? doc.pages[0]!;
        const fallbackQuote =
          explicitMissingQuote ??
          firstReadable.text.split(/\r?\n/).find((l) => l.trim().length > 8)?.trim() ??
          "";

        const verified = fallbackQuote
          ? verifyQuoteOnPage(
              doc.pages.find((p) => p.pageNumber === (explicitMissingPage ?? firstReadable.pageNumber))?.text ?? "",
              fallbackQuote,
            ).verified
          : false;

        cells.push({
          id: cellId,
          requirementId: req.id,
          bidderId: bidder.id,
          status: "Missing",
          method: "deterministic",
          summary: `No verified evidence for ${req.code} (${req.title}) found in ${doc.filename}.`,
          evidence: verified
            ? {
                documentName: doc.filename,
                page: explicitMissingPage ?? firstReadable.pageNumber,
                exactQuote: fallbackQuote,
                verifiedOnPage: true,
              }
            : null,
          promptInjectionFlag: bidderInjection
            ? {
                documentName: bidderInjection.documentName,
                page: bidderInjection.page,
                exactQuote: bidderInjection.exactQuote,
                message: bidderInjection.label,
              }
            : null,
        });

        clarifications.push({
          id: `clr_${req.id}_${bidder.id}`,
          bidderId: bidder.id,
          companyName: bidder.companyName,
          submissionOrder: bidder.submissionOrder,
          requirementCode: req.code,
          question: `Regarding requirement ${req.code} (${req.title}) cited in ${req.documentName} (page ${req.page}): the submitted documents do not contain this item. Please confirm whether it was omitted or provide the supporting document reference.`,
          citedDocument: req.documentName,
          citedPage: req.page,
          citedQuote: req.exactQuote,
          verifiedQuote: true,
          status: "Draft",
        });
        continue;
      }

      // Check explicitly marked Missing / Not attached inside the matched line itself
      if (/\b(not attached|missing|omitted|not submitted|pending renewal)\b/i.test(matchedQuote)) {
        cells.push({
          id: cellId,
          requirementId: req.id,
          bidderId: bidder.id,
          status: "Missing",
          method: "deterministic",
          summary: `Bidder states item is missing or not attached on page ${matchedPageNum}.`,
          evidence: {
            documentName: doc.filename,
            page: matchedPageNum,
            exactQuote: matchedQuote,
            verifiedOnPage: true,
          },
          promptInjectionFlag: bidderInjection
            ? {
                documentName: bidderInjection.documentName,
                page: bidderInjection.page,
                exactQuote: bidderInjection.exactQuote,
                message: bidderInjection.label,
              }
            : null,
        });
        clarifications.push({
          id: `clr_${req.id}_${bidder.id}`,
          bidderId: bidder.id,
          companyName: bidder.companyName,
          submissionOrder: bidder.submissionOrder,
          requirementCode: req.code,
          question: `On page ${matchedPageNum} of ${doc.filename}, "${matchedQuote}" is listed against tender requirement ${req.code} (tender page ${req.page}). Please clarify submission status.`,
          citedDocument: req.documentName,
          citedPage: req.page,
          citedQuote: req.exactQuote,
          verifiedQuote: true,
          status: "Draft",
        });
        continue;
      }

      // Deterministic check 2: Date expiry vs bid deadline
      if (req.checkType === "date_before_deadline") {
        const dateMatch = matchedQuote.match(/\b(\d{4}-\d{2}-\d{2})\b/);
        if (!dateMatch) {
          cells.push({
            id: cellId,
            requirementId: req.id,
            bidderId: bidder.id,
            status: "Unclear",
            method: "deterministic",
            summary: `Certificate reference found on page ${matchedPageNum}, but no ISO expiry date (YYYY-MM-DD) could be verified deterministically.`,
            evidence: {
              documentName: doc.filename,
              page: matchedPageNum,
              exactQuote: matchedQuote,
              verifiedOnPage: true,
            },
            promptInjectionFlag: bidderInjection
              ? {
                  documentName: bidderInjection.documentName,
                  page: bidderInjection.page,
                  exactQuote: bidderInjection.exactQuote,
                  message: bidderInjection.label,
                }
              : null,
          });
          continue;
        }
        const dateCheck = checkDateAgainstDeadline(dateMatch[1]!, c.bidDeadline);
        if (!dateCheck) {
          cells.push({
            id: cellId,
            requirementId: req.id,
            bidderId: bidder.id,
            status: "Unclear",
            method: "deterministic",
            summary: `Expiry date "${dateMatch[1]}" could not be parsed cleanly against deadline ${c.bidDeadline}.`,
            evidence: {
              documentName: doc.filename,
              page: matchedPageNum,
              exactQuote: matchedQuote,
              verifiedOnPage: true,
            },
            promptInjectionFlag: bidderInjection
              ? {
                  documentName: bidderInjection.documentName,
                  page: bidderInjection.page,
                  exactQuote: bidderInjection.exactQuote,
                  message: bidderInjection.label,
                }
              : null,
          });
          continue;
        }

        const status = dateCheck.valid ? "Met" : "Not met";
        cells.push({
          id: cellId,
          requirementId: req.id,
          bidderId: bidder.id,
          status,
          method: "deterministic",
          summary: lintGeneratedText(dateCheck.label).sanitized,
          evidence: {
            documentName: doc.filename,
            page: matchedPageNum,
            exactQuote: matchedQuote,
            verifiedOnPage: true,
          },
          promptInjectionFlag: bidderInjection
            ? {
                documentName: bidderInjection.documentName,
                page: bidderInjection.page,
                exactQuote: bidderInjection.exactQuote,
                message: bidderInjection.label,
              }
            : null,
        });

        if (status === "Not met") {
          clarifications.push({
            id: `clr_${req.id}_${bidder.id}`,
            bidderId: bidder.id,
            companyName: bidder.companyName,
            submissionOrder: bidder.submissionOrder,
            requirementCode: req.code,
            question: `In ${doc.filename} (page ${matchedPageNum}), the cited expiry date is ${dateMatch[1]}, which falls before the bid deadline ${c.bidDeadline} required by ${req.code} (${req.documentName}, page ${req.page}). Please confirm whether a valid renewal certificate was issued prior to ${c.bidDeadline}.`,
            citedDocument: req.documentName,
            citedPage: req.page,
            citedQuote: req.exactQuote,
            verifiedQuote: true,
            status: "Draft",
          });
        }
        continue;
      }

      // Deterministic check 3: Numeric threshold (e.g., shelf life >= 24 months or delivery <= N days)
      if (req.checkType === "numeric_min" && req.thresholdValue) {
        const threshold = Number(req.thresholdValue);
        const numMatch = matchedQuote.match(/(\d+(?:\.\d+)?)\s*(?:months?|days?|%|packs?)?/i);
        const foundNum = numMatch ? Number(numMatch[1]) : NaN;
        if (!Number.isFinite(foundNum) || !Number.isFinite(threshold)) {
          cells.push({
            id: cellId,
            requirementId: req.id,
            bidderId: bidder.id,
            status: "Unclear",
            method: "deterministic",
            summary: `Referenced on page ${matchedPageNum}, but numeric figure requires human confirmation against threshold ${req.thresholdValue}.`,
            evidence: {
              documentName: doc.filename,
              page: matchedPageNum,
              exactQuote: matchedQuote,
              verifiedOnPage: true,
            },
            promptInjectionFlag: bidderInjection
              ? {
                  documentName: bidderInjection.documentName,
                  page: bidderInjection.page,
                  exactQuote: bidderInjection.exactQuote,
                  message: bidderInjection.label,
                }
              : null,
          });
          continue;
        }
        const met = foundNum >= threshold;
        cells.push({
          id: cellId,
          requirementId: req.id,
          bidderId: bidder.id,
          status: met ? "Met" : "Not met",
          method: "deterministic",
          summary: `Observed value ${foundNum} vs minimum threshold ${threshold}.`,
          evidence: {
            documentName: doc.filename,
            page: matchedPageNum,
            exactQuote: matchedQuote,
            verifiedOnPage: true,
          },
          promptInjectionFlag: bidderInjection
            ? {
                documentName: bidderInjection.documentName,
                page: bidderInjection.page,
                exactQuote: bidderInjection.exactQuote,
                message: bidderInjection.label,
              }
            : null,
        });
        continue;
      }

      // Verified text presence check
      cells.push({
        id: cellId,
        requirementId: req.id,
        bidderId: bidder.id,
        status: "Met",
        method: "deterministic",
        summary: `Verified clause reference on page ${matchedPageNum} of ${doc.filename}.`,
        evidence: {
          documentName: doc.filename,
          page: matchedPageNum,
          exactQuote: matchedQuote,
          verifiedOnPage: true,
        },
        promptInjectionFlag: bidderInjection
          ? {
              documentName: bidderInjection.documentName,
              page: bidderInjection.page,
              exactQuote: bidderInjection.exactQuote,
              message: bidderInjection.label,
            }
          : null,
      });
    }
  }

  return {
    cells,
    promptInjections,
    clarifications,
    limitations: Array.from(new Set(limitations)),
  };
}

export async function buildEvaluationReportMarkdown(
  c: BidBoxCase,
  auditEntries: AuditEntry[],
): Promise<string> {
  const caseAudit = auditEntries.filter((e) => !e.caseId || e.caseId === c.id);
  const verification = await verifyAuditLog(auditEntries);
  const priceEval = evaluatePriceSchedule(c.priceLineItems, c.bidders, c.currency);
  const comparisons = buildPriceComparisonTable({
    items: priceEval.recomputedItems,
    bidders: c.bidders,
    referencePrices: c.referencePrices,
    pastAwards: c.supplierAwards,
    targetCurrency: c.currency,
  });

  const sortedBidders = [...c.bidders].sort(
    (a, b) => a.submissionOrder - b.submissionOrder,
  );

  const lines: string[] = [];
  lines.push(`# BidBox Evaluation Review File — ${c.referenceNumber}`);
  lines.push("");
  lines.push(`- **Case Title:** ${c.title}`);
  lines.push(`- **Mode:** ${c.mode === "post-award" ? "Post-award contract review" : "Tender & bid evaluation"}`);
  lines.push(`- **Country / Currency:** ${c.country} (${c.currency})`);
  lines.push(`- **Bid Submission Deadline:** ${c.bidDeadline}`);
  lines.push(`- **Data Origin:** ${c.synthetic ? "Synthetic Sandbox Sample" : "Uploaded Documents"}`);
  lines.push(`- **Case Status:** ${c.status}`);
  lines.push("");

  lines.push("## 1. Locked Requirements & Gate (a)");
  if (c.gates.lock_requirements) {
    const g = c.gates.lock_requirements;
    lines.push(
      `Locked by **${g.name}** (${g.role}) — Decision: **${g.decision}** at ${g.timestamp}. Reason: ${g.reason}`,
    );
  } else {
    lines.push("Requirements have not yet been locked via Gate (a).");
  }
  lines.push("");
  for (const r of c.requirements) {
    lines.push(
      `- **${r.code} — ${r.title}** (${r.category}${r.addedByCommittee ? ", Added by committee" : ""}) — Cite: ${r.documentName}, p.${r.page}: "${r.exactQuote}"`,
    );
  }
  lines.push("");

  lines.push("## 2. Compliance Matrix (Listed in Submission Order)");
  if (sortedBidders.length === 0) {
    lines.push("No bidder submissions recorded.");
  } else {
    const header = `| Requirement | ${sortedBidders.map((b) => `#${b.submissionOrder} ${b.companyName}`).join(" | ")} |`;
    const sep = `| --- | ${sortedBidders.map(() => "---").join(" | ")} |`;
    lines.push(header);
    lines.push(sep);
    for (const r of c.requirements) {
      const cols = sortedBidders.map((b) => {
        const cell = c.complianceCells.find(
          (cl) => cl.requirementId === r.id && cl.bidderId === b.id,
        );
        if (!cell) return "Unclear (not checked)";
        const cite = cell.evidence ? ` (p.${cell.evidence.page})` : "";
        return `${cell.status}${cite}`;
      });
      lines.push(`| ${r.code}: ${r.title} | ${cols.join(" | ")} |`);
    }
  }
  lines.push("");

  lines.push("## 3. Arithmetic Findings & Information for the Committee");
  if (priceEval.findings.length === 0) {
    lines.push("No arithmetic mismatches or mixed-currency lines detected.");
  } else {
    for (const f of priceEval.findings) {
      lines.push(
        `- **Submission #${f.submissionOrder} (${f.companyName}) — ${f.itemName}:** ${f.proposedCorrection} (Cite: ${f.evidence.documentName}, p.${f.evidence.page})`,
      );
    }
  }
  lines.push("");
  lines.push("### Price Comparison — Information for the committee");
  for (const row of comparisons) {
    lines.push(
      `- **${row.itemName} (${row.unit}):** Median = ${row.median !== null ? formatMoney(row.median, row.currency) : "Not enough comparisons"}; MAD = ${row.mad !== null ? formatMoney(row.mad, row.currency) : "N/A"} (${row.comparisonNote})`,
    );
    for (const b of row.bidders) {
      lines.push(
        `  - #${b.submissionOrder} ${b.companyName}: ${formatMoney(b.unitPrice, b.currency)} — **${b.status}** (${b.note})`,
      );
    }
  }
  lines.push("");

  lines.push("## 4. Clarifications & Gate (b)");
  if (c.gates.approve_clarifications) {
    const g = c.gates.approve_clarifications;
    lines.push(
      `Clarifications approved by **${g.name}** (${g.role}) at ${g.timestamp}. Reason: ${g.reason}`,
    );
  }
  if (c.clarifications.length === 0) {
    lines.push("No clarification drafts recorded.");
  } else {
    for (const clr of c.clarifications) {
      lines.push(
        `- **#${clr.submissionOrder} ${clr.companyName} (${clr.requirementCode}) [${clr.status}]:** ${clr.question} (Cite: ${clr.citedDocument}, p.${clr.citedPage})`,
      );
    }
  }
  lines.push("");

  lines.push("## 5. Prompt-Injection Warnings, Limitations & Model Telemetry");
  if (c.promptInjections.length > 0) {
    for (const inj of c.promptInjections) {
      lines.push(
        `- **${inj.label}** in ${inj.companyName} (${inj.documentName}, p.${inj.page}): "${inj.exactQuote}"`,
      );
    }
  }
  if (c.limitations.length === 0) {
    lines.push("- No unreadable pages recorded.");
  } else {
    for (const lim of c.limitations) {
      lines.push(`- ${lim}`);
    }
  }
  if (c.aiRuns.length === 0) {
    lines.push("- **AI Model Used:** None in this run (deterministic code checks + verified Sandbox data).");
  } else {
    for (const run of c.aiRuns) {
      lines.push(
        `- **AI Run (${run.task}):** ${run.model} · ${run.inputTokens} in / ${run.outputTokens} out tokens · est. $${run.estimatedCostUsd.toFixed(6)} · ${run.findingsDiscardedUnverified} unverified findings discarded`,
      );
    }
  }
  lines.push("");

  lines.push("## 6. Audit Log Verification & Gate (c)");
  lines.push(
    `- **Audit Chain Status:** ${verification.statusLabel} (${verification.entryCount} total entries; ${caseAudit.length} linked to case; Root SHA-256: \`${verification.rootHash.slice(0, 20)}...\`)`,
  );
  if (c.gates.finalise_report) {
    const g = c.gates.finalise_report;
    lines.push(
      `- **Finalised By:** ${g.name} (${g.role}) — Decision: **${g.decision}** at ${g.timestamp}. Reason: ${g.reason}`,
    );
  } else {
    lines.push("- **Gate (c) Status:** Not yet finalised.");
  }
  lines.push("");
  lines.push("---");
  lines.push("Prepared for committee decision. No award decision is made or implied.");

  return lintGeneratedText(lines.join("\n")).sanitized;
}

/**
 * Extracts deterministic procurement requirements from an uploaded tender or contract
 * document so officers get an instant cited clause checklist even without external AI.
 */
export function extractDeterministicTenderRequirements(
  doc: BidDocument,
): Requirement[] {
  const candidates: Array<{
    rx: RegExp;
    title: string;
    category: Requirement["category"];
    checkType: Requirement["checkType"];
    keywordHint: string;
    thresholdFn?: (line: string) => string | undefined;
  }> = [
    {
      rx: /\b(marketing authorization|efda|ppb|drug regulatory|registration certificate|product registration)\b/i,
      title: "Valid Regulatory Registration / Marketing Authorization",
      category: "Registration",
      checkType: "date_before_deadline",
      keywordHint: "marketing authorization,efda,ppb,registration,certificate",
    },
    {
      rx: /\b(gmp|good manufacturing practice|who prequalification|iso\s*13485|quality certificate)\b/i,
      title: "Valid WHO GMP / Quality Manufacturing Certificate",
      category: "Quality / GMP",
      checkType: "date_before_deadline",
      keywordHint: "gmp,who,good manufacturing,quality certificate",
    },
    {
      rx: /\b(shelf[- ]?life|expir(?:y|ation)|remaining life|months? validity)\b/i,
      title: "Minimum Remaining Shelf-Life / Validity",
      category: "Quality / GMP",
      checkType: "numeric_min",
      keywordHint: "shelf life,months,validity",
      thresholdFn: (line) => line.match(/(\d{1,3})\s*months?/i)?.[1] ?? "18",
    },
    {
      rx: /\b(delivery|lead time|within \d+ days|calendar days)\b/i,
      title: "Delivery Schedule & Lead-Time Compliance",
      category: "Delivery",
      checkType: "document_present",
      keywordHint: "delivery,lead time,days",
    },
    {
      rx: /\b(tax clearance|business license|trade license|bid security|bond|financial statement|audited)\b/i,
      title: "Administrative & Tax Eligibility Evidence",
      category: "Administrative",
      checkType: "document_present",
      keywordHint: "tax clearance,license,bid security,audited",
    },
    {
      rx: /\b(price schedule|unit price|currency|etb|kes|usd)\b/i,
      title: "Completed Price Schedule & Stated Base Currency",
      category: "Financial / Pricing",
      checkType: "document_present",
      keywordHint: "price schedule,unit price,total",
    },
  ];

  const found: Requirement[] = [];
  const usedTitles = new Set<string>();

  for (const page of doc.pages) {
    if (page.readability !== "Readable") continue;
    const lines = page.text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length >= 16);

    for (const line of lines) {
      for (const cand of candidates) {
        if (usedTitles.has(cand.title)) continue;
        if (!cand.rx.test(line)) continue;
        if (!verifyQuoteOnPage(page.text, line).verified) continue;

        usedTitles.add(cand.title);
        found.push({
          id: `req_det_${Date.now().toString(36)}_${found.length}`,
          code: `REQ-${String(found.length + 1).padStart(2, "0")}`,
          title: cand.title,
          category: cand.category,
          checkType: cand.checkType,
          keywordHint: cand.keywordHint,
          thresholdValue: cand.thresholdFn ? cand.thresholdFn(line) : undefined,
          documentName: doc.filename,
          page: page.pageNumber,
          exactQuote: line.slice(0, 260),
          verifiedQuote: true,
        });
        break;
      }
    }
  }

  return found;
}
