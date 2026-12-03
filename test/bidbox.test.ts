import assert from "node:assert/strict";
import test from "node:test";
import { appendAuditEntry, verifyAuditLog } from "../apps/web/src/lib/bidbox/audit.js";
import { runDeterministicComplianceEvaluation } from "../apps/web/src/lib/bidbox/deterministic-evaluator.js";
import {
  buildPriceComparisonTable,
  checkDateAgainstDeadline,
  computeMedianAndMad,
  evaluatePriceSchedule,
} from "../apps/web/src/lib/bidbox/math.js";
import {
  canSubmitGate,
  detectPromptInjection,
  lintGeneratedText,
  redactPersonalData,
  verifyQuoteOnPage,
} from "../apps/web/src/lib/bidbox/policy.js";
import { buildPdfFromMarkdown } from "../apps/web/src/lib/bidbox/report-pdf.js";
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
