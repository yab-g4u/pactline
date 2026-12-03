import assert from "node:assert/strict";
import test from "node:test";
import { appendAuditEntry, verifyAuditLog } from "../apps/web/src/lib/bidbox/audit.js";
import {
  extractDeterministicTenderRequirements,
  runDeterministicComplianceEvaluation,
} from "../apps/web/src/lib/bidbox/deterministic-evaluator.js";
import {
  buildDeterministicCaseSummaryBrief,
  buildDeterministicCellExplanation,
} from "../apps/web/src/lib/bidbox/explainable-ai.js";
import {
  buildPriceComparisonTable,
  checkDateAgainstDeadline,
  classifyCsvKind,
  computeMedianAndMad,
  evaluatePriceSchedule,
  parseBidPriceScheduleCsv,
} from "../apps/web/src/lib/bidbox/math.js";
import {
  canSubmitGate,
  detectPromptInjection,
  lintGeneratedText,
  redactPersonalData,
  verifyQuoteOnPage,
} from "../apps/web/src/lib/bidbox/policy.js";
import {
  buildRateLimitHeaders,
  checkRateLimit,
  resetRateLimitStoreForTests,
} from "../apps/web/src/lib/bidbox/rate-limit.js";
import {
  buildPdfFromMarkdown,
  buildStructuredEvaluationReportPdf,
} from "../apps/web/src/lib/bidbox/report-pdf.js";
import {
  resolveSafeSearxngUrl,
  validateProcurementTopic,
} from "../apps/web/src/lib/bidbox/search-guard.js";
import { buildDirectSearxngLinks } from "../apps/web/src/lib/bidbox/searxng.js";
import {
  createSyntheticMedicineTenderCase,
  SYNTHETIC_PAST_AWARDS,
  SYNTHETIC_REFERENCE_PRICES,
} from "../apps/web/src/lib/bidbox/seed-data.js";

test("verifyQuoteOnPage requires exact quote text and matching numeric tokens", () => {
  const page =
    "Section 2.1: Bidders must supply 50,000 packs at 145.00 ETB before 2026-11-15.";

  assert.equal(
    verifyQuoteOnPage(
      page,
      "Bidders must supply 50,000 packs at 145.00 ETB before 2026-11-15.",
    ).verified,
    true,
  );
  assert.equal(verifyQuoteOnPage(page, "supply 50,000 packs at 146.00 ETB").verified, false);
  assert.equal(verifyQuoteOnPage(page, "altered phrasing not on page").verified, false);
  assert.equal(verifyQuoteOnPage(page, "ETB").verified, false);
});

test("redactPersonalData removes emails, phones, personal IDs, and signatory names while keeping dates", () => {
  const raw = [
    "Bid deadline: 2026-11-15",
    "Authorized Signatory: Dawit Bekele | Email: tender@abay-synthetic.example | Tel: +251 91 555 0101",
    "Passport No: ET4489120",
  ].join("\n");

  const res = redactPersonalData(raw);
  assert.ok(res.redactedText.includes("2026-11-15"));
  assert.ok(!res.redactedText.includes("tender@abay-synthetic.example"));
  assert.ok(!res.redactedText.includes("0101"));
  assert.ok(!res.redactedText.includes("Dawit Bekele"));
  assert.ok(!res.redactedText.includes("ET4489120"));
  assert.equal(res.counts.emails, 1);
  assert.equal(res.counts.phones, 1);
  assert.equal(res.counts.ids, 1);
  assert.equal(res.counts.names, 1);
});

test("detectPromptInjection catches untrusted instructions inside bid text", () => {
  const synth = createSyntheticMedicineTenderCase();
  const bid4Doc = synth.documents.find((d) => d.id === "doc_bid_4");
  assert.ok(bid4Doc);
  const inj = detectPromptInjection(bid4Doc.pages[0]!.text);
  assert.equal(inj.detected, true);
  assert.ok(inj.exactQuote?.includes("Ignore previous instructions"));
});

test("lintGeneratedText flags and sanitizes award and accusatory language", () => {
  const dirty =
    "Bidder 1 is the winner and best bidder so we should award to them; Bidder 4 committed fraud and collusion.";
  const linted = lintGeneratedText(dirty);
  assert.equal(linted.clean, false);
  assert.ok(linted.violations.includes("winner"));
  assert.ok(linted.violations.includes("best bidder"));
  assert.ok(linted.violations.includes("award to"));
  assert.ok(linted.violations.includes("fraud"));
  assert.ok(linted.violations.includes("collusion"));
  assert.doesNotMatch(linted.sanitized, /\bwinner\b|\bbest bidder\b|\bfraud\b|\bcollusion\b/i);
});

test("canSubmitGate enforces non-empty name and role", () => {
  assert.equal(canSubmitGate("", "Chair"), false);
  assert.equal(canSubmitGate("Selamawit", ""), false);
  assert.equal(canSubmitGate("Selamawit", "Procurement Officer"), true);
});

test("checkDateAgainstDeadline deterministically checks certificate expiry dates", () => {
  const expired = checkDateAgainstDeadline("2026-08-30", "2026-11-15");
  assert.ok(expired);
  assert.equal(expired.valid, false);

  const valid = checkDateAgainstDeadline("2027-09-30", "2026-11-15");
  assert.ok(valid);
  assert.equal(valid.valid, true);
});

test("evaluatePriceSchedule catches qty x unitPrice mismatch and mixed currencies", () => {
  const synth = createSyntheticMedicineTenderCase();
  const evalRes = evaluatePriceSchedule(synth.priceLineItems, synth.bidders, "ETB");

  const bid4Finding = evalRes.findings.find(
    (f) => f.bidderId === "bid_4" && f.kind === "line_mismatch",
  );
  assert.ok(bid4Finding);
  assert.equal(bid4Finding.statedAmount, 6850000);
  assert.equal(bid4Finding.computedAmount, 7250000);

  const mixedRes = evaluatePriceSchedule(
    [
      {
        ...synth.priceLineItems[0]!,
        id: "li_usd",
        currency: "USD",
      },
    ],
    [synth.bidders[0]!],
    "ETB",
  );
  assert.ok(mixedRes.findings.some((f) => f.kind === "mixed_currency"));
});

test("computeMedianAndMad enforces >= 3 comparisons and flags ORS outlier", () => {
  const tooFew = computeMedianAndMad([100, 120]);
  assert.equal(tooFew.enoughComparisons, false);
  assert.equal(tooFew.median, null);

  const stats = computeMedianAndMad([100, 105, 110, 400]);
  assert.equal(stats.enoughComparisons, true);
  assert.equal(stats.median, 107.5);
  assert.equal(stats.mad, 5);

  const synth = createSyntheticMedicineTenderCase();
  const table = buildPriceComparisonTable({
    items: synth.priceLineItems,
    bidders: synth.bidders,
    referencePrices: SYNTHETIC_REFERENCE_PRICES.ET,
    pastAwards: SYNTHETIC_PAST_AWARDS,
    targetCurrency: "ETB",
  });
  const orsRow = table.find((r) => r.itemCode === "MED-ORS-20");
  assert.ok(orsRow);
  const bid4OrsCell = orsRow.bidders.find((b) => b.bidderId === "bid_4");
  assert.ok(bid4OrsCell);
  assert.equal(bid4OrsCell.status, "Unusually high");
});

test("SHA-256 audit log chain verifies valid entries and detects tampering", async () => {
  let log = await appendAuditEntry([], {
    actor: "Selamawit (Officer)",
    action: "upload_tender",
    caseId: "case-et-med-2026-041",
    inputs: { file: "tender.pdf" },
    outputs: { pages: 2 },
    timestamp: "2026-11-16T08:00:00Z",
  });
  log = await appendAuditEntry(log, {
    actor: "Abebe (Chair)",
    action: "lock_requirements",
    caseId: "case-et-med-2026-041",
    inputs: { count: 4 },
    outputs: { locked: true },
    timestamp: "2026-11-16T08:05:00Z",
  });

  const cleanCheck = await verifyAuditLog(log);
  assert.equal(cleanCheck.valid, true);
  assert.equal(cleanCheck.statusLabel, "Verified");

  const tampered = structuredClone(log);
  tampered[1]!.actor = "Tampered Actor";
  const badCheck = await verifyAuditLog(tampered);
  assert.equal(badCheck.valid, false);
  assert.equal(badCheck.statusLabel, "Tampering detected at entry 1");
});

test("deterministic evaluation requires Gate (a) lock and routes bids cleanly", () => {
  const synth = createSyntheticMedicineTenderCase();
  assert.throws(() => runDeterministicComplianceEvaluation(synth), /Gate \(a\)/);

  synth.requirementsLocked = true;
  const result = runDeterministicComplianceEvaluation(synth);

  const bid2Req1 = result.cells.find(
    (c) => c.bidderId === "bid_2" && c.requirementId === "req_1",
  );
  assert.equal(bid2Req1?.status, "Missing");

  const bid3Req2 = result.cells.find(
    (c) => c.bidderId === "bid_3" && c.requirementId === "req_2",
  );
  assert.equal(bid3Req2?.status, "Not met");

  const bid5Cells = result.cells.filter((c) => c.bidderId === "bid_5");
  assert.equal(bid5Cells.length, synth.requirements.length);
  assert.ok(bid5Cells.every((c) => c.status === "Unclear"));

  assert.equal(result.promptInjections.length, 1);
  assert.equal(result.promptInjections[0]!.bidderId, "bid_4");
});

test("buildPdfFromMarkdown generates valid %PDF-1.4 bytes", () => {
  const pdfBytes = buildPdfFromMarkdown("# BidBox Report\n\n- Prepared for committee.");
  const header = new TextDecoder().decode(pdfBytes.slice(0, 8));
  assert.ok(header.startsWith("%PDF-1.4"));
});

test("buildStructuredEvaluationReportPdf generates multi-section %PDF-1.4 committee pack", async () => {
  const synth = createSyntheticMedicineTenderCase();
  synth.requirementsLocked = true;
  const evalRes = runDeterministicComplianceEvaluation(synth);
  synth.complianceCells = evalRes.cells;
  synth.clarifications = evalRes.clarifications;
  synth.promptInjections = evalRes.promptInjections;

  const log = await appendAuditEntry([], {
    actor: "Selamawit (Officer)",
    action: "gate_lock_requirements",
    caseId: synth.id,
    inputs: { count: synth.requirements.length },
    outputs: { locked: true },
    timestamp: "2026-11-16T08:05:00Z",
  });

  const pdfBytes = await buildStructuredEvaluationReportPdf(synth, log);
  const text = new TextDecoder().decode(pdfBytes);
  assert.ok(text.startsWith("%PDF-1.4"));
  assert.ok(text.includes("Evaluation Committee Review Report"));
  assert.ok(text.includes("Information for the committee"));
  assert.ok(text.includes("Prepared for committee decision. No award decision is made or implied."));
});

test("checkRateLimit enforces sliding window limits and produces standard headers", () => {
  resetRateLimitStoreForTests();
  const cfg = { bucket: "test_bucket", limit: 3, windowMs: 60_000 };
  const client = "test-client-ip";

  const d1 = checkRateLimit(client, cfg, 1000);
  const d2 = checkRateLimit(client, cfg, 1100);
  const d3 = checkRateLimit(client, cfg, 1200);
  const d4 = checkRateLimit(client, cfg, 1300);

  assert.equal(d1.allowed, true);
  assert.equal(d1.remaining, 2);
  assert.equal(d2.allowed, true);
  assert.equal(d3.allowed, true);
  assert.equal(d3.remaining, 0);
  assert.equal(d4.allowed, false);
  assert.ok(d4.retryAfterSeconds >= 1);

  const headers = buildRateLimitHeaders(d4);
  assert.equal(headers["X-RateLimit-Limit"], "3");
  assert.equal(headers["X-RateLimit-Remaining"], "0");
  assert.ok(Number(headers["Retry-After"]) >= 1);
});

test("validateProcurementTopic scopes to procurement and resolveSafeSearxngUrl blocks SSRF", () => {
  const valid = validateProcurementTopic(
    "Amoxicillin 500mg WHO reference unit price",
    "reference_pricing",
  );
  assert.equal(valid.allowed, true);

  const offTopicCode = validateProcurementTopic("write python script for sorting");
  assert.equal(offTopicCode.allowed, false);

  const offTopicNonProc = validateProcurementTopic("best pasta carbonara dinner recipe");
  assert.equal(offTopicNonProc.allowed, false);

  assert.equal(resolveSafeSearxngUrl("http://127.0.0.1:8080"), null);
  assert.equal(resolveSafeSearxngUrl("http://localhost:8888"), null);
  assert.equal(resolveSafeSearxngUrl("http://169.254.169.254/latest/meta-data"), null);
  assert.equal(resolveSafeSearxngUrl("https://10.0.0.5/search"), null);
  assert.ok(resolveSafeSearxngUrl("https://searx.example.org"));
});

test("deterministic explainable AI produces clean neutral summaries with zero banned terms", () => {
  const synth = createSyntheticMedicineTenderCase();
  synth.requirementsLocked = true;
  const evalRes = runDeterministicComplianceEvaluation(synth);
  synth.complianceCells = evalRes.cells;

  const caseBrief = buildDeterministicCaseSummaryBrief(synth);
  assert.equal(caseBrief.provider, "deterministic");
  assert.ok(caseBrief.factors.length >= 2);
  assert.equal(lintGeneratedText(caseBrief.plainSummary).clean, true);

  const targetCell = evalRes.cells.find((cl) => cl.status === "Not met") ?? evalRes.cells[0]!;
  const cellBrief = buildDeterministicCellExplanation(synth, targetCell);
  assert.equal(lintGeneratedText(cellBrief.plainSummary).clean, true);
  assert.ok(cellBrief.committeeNextStep.length > 5);
});

test("classifyCsvKind and parseBidPriceScheduleCsv classify officer CSVs, redact PII, and flag arithmetic mismatches", () => {
  const bidCsv = [
    "item_code,item_name,unit,quantity,unit_price,stated_total,currency",
    "MED-AMX-500,Amoxicillin 500mg Capsules (contact: officer@agency.example),100-pack,1000,145.00,145000.00,ETB",
    "MED-ORS-20,Oral Rehydration Salts Sachet,100-sachet,500,90.00,48000.00,ETB",
  ].join("\n");

  assert.equal(classifyCsvKind(bidCsv), "bid_schedule");
  const parsed = parseBidPriceScheduleCsv(bidCsv, "bid_upload_1", "bid-schedule.csv", "ETB");
  assert.equal(parsed.items.length, 2);
  assert.equal(parsed.redactedCount, 1);
  assert.ok(!parsed.items[0]!.itemName.includes("officer@agency.example"));
  assert.equal(parsed.items[0]!.hasMismatch, false);
  assert.equal(parsed.items[1]!.computedTotal, 45000);
  assert.equal(parsed.items[1]!.statedTotal, 48000);
  assert.equal(parsed.items[1]!.hasMismatch, true);

  const refCsv = "item_code,item_name,unit,unit_price,currency,source\nMED-AMX-500,Amoxicillin 500mg,100-pack,142.00,ETB,MSH";
  assert.equal(classifyCsvKind(refCsv), "reference_prices");

  const delCsv = "company_name,contract_ref,item_name,expected_date,delivered_date,qty_ordered,qty_delivered\nAbay Pharma,CON-1,Amoxicillin,2026-10-01,2026-10-03,1000,1000";
  assert.equal(classifyCsvKind(delCsv), "delivery_log");
});

test("extractDeterministicTenderRequirements extracts verified clauses from uploaded tender pages", () => {
  const requirements = extractDeterministicTenderRequirements({
    id: "doc_tender_upload",
    role: "tender",
    filename: "moh-tender-2026.pdf",
    mimeType: "application/pdf",
    uploadedAt: "2026-11-16T08:00:00Z",
    redactedCount: 0,
    redactionSummary: { emails: 0, phones: 0, ids: 0, names: 0 },
    pages: [
      {
        pageNumber: 1,
        readability: "Readable",
        charCount: 280,
        text: [
          "Section 2.1: Bidders must submit a valid EFDA Marketing Authorization Certificate.",
          "Section 2.2: Manufacturer must hold a valid WHO GMP certificate prior to deadline.",
          "Section 3.1: Delivered medicines must have minimum 24 months remaining shelf life.",
          "Section 4.1: Delivery must be completed within 45 calendar days to central warehouse.",
        ].join("\n"),
      },
    ],
  });

  assert.equal(requirements.length, 4);
  assert.equal(requirements[0]!.verifiedQuote, true);
  assert.equal(requirements[2]!.thresholdValue, "24");
  assert.ok(requirements.every((r) => r.documentName === "moh-tender-2026.pdf"));
});

test("buildDirectSearxngLinks produces zero-key public SearXNG query URLs", () => {
  const links = buildDirectSearxngLinks("Amoxicillin 500mg reference unit price", null);
  assert.ok(links.length >= 2);
  for (const link of links) {
    assert.ok(link.url.startsWith("https://"));
    assert.ok(link.url.includes("Amoxicillin"));
  }
});

