"use client";

import { appendAuditEntry, verifyAuditLog } from "./audit";
import {
  extractDeterministicTenderRequirements,
  runDeterministicComplianceEvaluation,
} from "./deterministic-evaluator";
import { extractAndRedactDocument } from "./doc-extract";
import {
  buildPriceComparisonTable,
  classifyCsvKind,
  evaluatePriceSchedule,
  formatMoney,
  parseBidPriceScheduleCsv,
  parseDeliveryCsv,
  parseReferencePriceCsv,
} from "./math";
import {
  canSubmitGate,
  detectPromptInjection,
  lintGeneratedText,
  verifyQuoteOnPage,
} from "./policy";
import { sanitizeExternalHttpUrl } from "./search-guard";
import {
  COUNTRY_PROFILES,
  createInitialSeedCases,
  SYNTHETIC_DELIVERY_RECORDS,
  SYNTHETIC_PAST_AWARDS,
  SYNTHETIC_REFERENCE_PRICES,
} from "./seed-data";
import type {
  AiRunTelemetry,
  ArithmeticFinding,
  AuditEntry,
  AuditVerificationResult,
  BidBoxCase,
  CaseMode,
  CommitteeMember,
  ComplianceCell,
  ComplianceStatus,
  CountryCode,
  DocumentClassification,
  ExplainableBrief,
  GateSignOff,
  PriceComparisonRow,
  PriceLineItem,
  Requirement,
  RequirementConfirmationStatus,
  ReviewQueueStatus,
  SearxngSearchResult,
  TokenPricingConfig,
} from "./types";
import { DEFAULT_COMMITTEE_MEMBERS } from "./workflow";

const CASES_KEY = "bidbox_cases_v1";
const AUDIT_KEY = "bidbox_audit_v1";
const PRICING_KEY = "bidbox_pricing_v1";
const COMMITTEE_KEY = "bidbox_committee_v1";

export function loadCommitteeDirectory(): CommitteeMember[] {
  if (typeof window === "undefined") return DEFAULT_COMMITTEE_MEMBERS;
  try {
    const raw = localStorage.getItem(COMMITTEE_KEY);
    if (!raw) return DEFAULT_COMMITTEE_MEMBERS;
    const parsed = JSON.parse(raw) as CommitteeMember[];
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_COMMITTEE_MEMBERS;
    return parsed;
  } catch {
    return DEFAULT_COMMITTEE_MEMBERS;
  }
}

export function saveCommitteeDirectory(members: CommitteeMember[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(COMMITTEE_KEY, JSON.stringify(members));
  } catch {
    // ignore storage quota errors
  }
}

export const DEFAULT_TOKEN_PRICING: TokenPricingConfig = {
  inputUsdPerMillion: 0.15,
  outputUsdPerMillion: 0.6,
};

export function loadTokenPricing(): TokenPricingConfig {
  if (typeof window === "undefined") return DEFAULT_TOKEN_PRICING;
  try {
    const raw = localStorage.getItem(PRICING_KEY);
    if (!raw) return DEFAULT_TOKEN_PRICING;
    const parsed = JSON.parse(raw) as Partial<TokenPricingConfig>;
    return {
      inputUsdPerMillion:
        typeof parsed.inputUsdPerMillion === "number" && parsed.inputUsdPerMillion >= 0
          ? parsed.inputUsdPerMillion
          : DEFAULT_TOKEN_PRICING.inputUsdPerMillion,
      outputUsdPerMillion:
        typeof parsed.outputUsdPerMillion === "number" && parsed.outputUsdPerMillion >= 0
          ? parsed.outputUsdPerMillion
          : DEFAULT_TOKEN_PRICING.outputUsdPerMillion,
    };
  } catch {
    return DEFAULT_TOKEN_PRICING;
  }
}

export function saveTokenPricing(config: TokenPricingConfig): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(PRICING_KEY, JSON.stringify(config));
  } catch {
    // ignore storage quota errors
  }
}

export function computeAiCostUsd(
  inputTokens: number,
  outputTokens: number,
  pricing: TokenPricingConfig,
): number {
  const inCost = (Math.max(0, inputTokens) / 1_000_000) * pricing.inputUsdPerMillion;
  const outCost = (Math.max(0, outputTokens) / 1_000_000) * pricing.outputUsdPerMillion;
  return Number((inCost + outCost).toFixed(6));
}

export function loadStoredCases(): BidBoxCase[] {
  if (typeof window === "undefined") return createInitialSeedCases();
  try {
    const raw = localStorage.getItem(CASES_KEY);
    if (!raw) {
      const seed = createInitialSeedCases();
      localStorage.setItem(CASES_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw) as BidBoxCase[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      const seed = createInitialSeedCases();
      localStorage.setItem(CASES_KEY, JSON.stringify(seed));
      return seed;
    }
    return parsed;
  } catch {
    return createInitialSeedCases();
  }
}

export function saveStoredCases(cases: BidBoxCase[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(CASES_KEY, JSON.stringify(cases));
  } catch {
    // ignore
  }
}

export async function loadOrInitAuditLog(): Promise<AuditEntry[]> {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(AUDIT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AuditEntry[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // rebuild clean initial log
  }
  const initial = await buildInitialAuditLog();
  saveAuditLog(initial);
  return initial;
}

export function saveAuditLog(entries: AuditEntry[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(AUDIT_KEY, JSON.stringify(entries));
  } catch {
    // ignore
  }
}

export async function buildInitialAuditLog(): Promise<AuditEntry[]> {
  let log: AuditEntry[] = [];
  log = await appendAuditEntry(log, {
    actor: "System Sandbox Seed",
    action: "seed_sandbox_case",
    caseId: "case-et-med-2026-041",
    inputs: { referenceNumber: "MOE-MOH-2026-041", country: "ET", synthetic: true },
    outputs: { biddersLoaded: 5, extractedRequirements: 4, piiRedacted: true },
    timestamp: "2026-11-16T08:00:00.000Z",
  });
  log = await appendAuditEntry(log, {
    actor: "Synthetic Audit Reviewer (Internal Auditor)",
    action: "gate_lock_requirements",
    caseId: "case-post-award-2026-019",
    inputs: { gate: "lock_requirements", requirementCount: 1 },
    outputs: { locked: true, decision: "Approved" },
    timestamp: "2026-11-18T10:02:00.000Z",
  });
  return log;
}

export async function resetSandboxAll(): Promise<{
  cases: BidBoxCase[];
  audit: AuditEntry[];
}> {
  const cases = createInitialSeedCases();
  const audit = await buildInitialAuditLog();
  saveStoredCases(cases);
  saveAuditLog(audit);
  return { cases, audit };
}

/**
 * Extracts structured price schedule lines matching standard tabular rows:
 * CODE | Item Name | Qty: 100 | Unit: 50.00 ETB | Line Total: 5,000.00 ETB
 */
export function extractLineItemsFromPages(
  pages: Array<{ pageNumber: number; text: string }>,
  bidderId: string,
  documentName: string,
  defaultCurrency: string,
): PriceLineItem[] {
  const items: PriceLineItem[] = [];
  const lineRx =
    /^([A-Z0-9-]+)\s*\|\s*([^|]+)\|\s*Qty:\s*([0-9,]+(?:\.\d+)?)\s*\|\s*(?:Contract\s+)?Unit(?:\s+Price)?:\s*([0-9,]+(?:\.\d+)?)\s*([A-Z]{3})?\s*\|\s*(?:Line|Stated)\s+Total:\s*([0-9,]+(?:\.\d+)?)\s*([A-Z]{3})?/i;

  for (const page of pages) {
    const lines = page.text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const trimmed = lines[i]!.trim();
      const m = trimmed.match(lineRx);
      if (!m) continue;
      const itemCode = m[1]!.trim();
      const itemName = m[2]!.trim();
      const quantity = Number(m[3]!.replace(/,/g, ""));
      const unitPrice = Number(m[4]!.replace(/,/g, ""));
      const currency = (m[5] || m[7] || defaultCurrency).toUpperCase();
      const statedTotal = Number(m[6]!.replace(/,/g, ""));
      if (!Number.isFinite(quantity) || !Number.isFinite(unitPrice) || !Number.isFinite(statedTotal)) {
        continue;
      }
      const computedTotal = Math.round((quantity * unitPrice + Number.EPSILON) * 100) / 100;
      const mismatchAmount = Math.round((statedTotal - computedTotal + Number.EPSILON) * 100) / 100;
      items.push({
        id: `li_${bidderId}_p${page.pageNumber}_${i}`,
        bidderId,
        itemCode,
        itemName,
        unit: "unit",
        quantity,
        unitPrice,
        statedTotal,
        currency,
        computedTotal,
        mismatchAmount,
        hasMismatch: Math.abs(mismatchAmount) > 0.01,
        documentName,
        page: page.pageNumber,
        exactQuote: trimmed,
      });
    }
  }
  return items;
}

export async function createNewBidBoxCase(input: {
  referenceNumber: string;
  title: string;
  mode: CaseMode;
  country: CountryCode;
  currency?: string;
  bidDeadline: string;
  contractorName?: string;
  procuringEntity?: string;
  procurementCategory?: string;
  committeeMembers?: CommitteeMember[];
  includeSampleRefs?: boolean;
}): Promise<{ newCase: BidBoxCase; auditEntry: AuditEntry }> {
  const profile = COUNTRY_PROFILES[input.country];
  const currency = (input.currency || profile.currency || "ETB").toUpperCase();
  const id = `case-${Date.now().toString(36)}`;
  const now = new Date().toISOString();

  const newCase: BidBoxCase = {
    id,
    referenceNumber: input.referenceNumber.trim() || `BB-${new Date().getFullYear()}-NEW`,
    title: input.title.trim() || "Untitled Public Procurement Review",
    mode: input.mode,
    country: input.country,
    currency,
    bidDeadline: input.bidDeadline || new Date().toISOString().slice(0, 10),
    status: "Setup",
    synthetic: false,
    createdAt: now,
    updatedAt: now,
    documents: [],
    bidders: [],
    requirements: [],
    requirementsLocked: false,
    gates: {},
    complianceCells: [],
    priceLineItems: [],
    arithmeticFindings: [],
    referencePrices: input.includeSampleRefs ? SYNTHETIC_REFERENCE_PRICES[input.country] : [],
    supplierAwards: input.includeSampleRefs ? SYNTHETIC_PAST_AWARDS : [],
    deliveryRecords: input.includeSampleRefs ? SYNTHETIC_DELIVERY_RECORDS : [],
    clarifications: [],
    promptInjections: [],
    aiRuns: [],
    limitations: [],
    procuringEntity: input.procuringEntity?.trim() || undefined,
    procurementCategory: input.procurementCategory?.trim() || "Pharmaceuticals & Medicines",
    committeeMembers: input.committeeMembers?.length
      ? input.committeeMembers
      : loadCommitteeDirectory(),
    criteriaVersion: 1,
    evaluationVersion: 0,
    evaluationHistory: [],
    approvalsNeedRefresh: false,
    ...(input.mode === "post-award" && input.contractorName
      ? {
          contractSummary: {
            contractorName: input.contractorName.trim(),
            contractRef: input.referenceNumber.trim(),
            awardedDate: input.bidDeadline,
            contractValue: 0,
            currency,
            notes: "Created for post-award price and delivery verification.",
          },
        }
      : {}),
  };

  const cases = loadStoredCases();
  const nextCases = [newCase, ...cases];
  saveStoredCases(nextCases);

  const currentLog = await loadOrInitAuditLog();
  const nextLog = await appendAuditEntry(currentLog, {
    actor: "Committee Officer",
    action: "create_case",
    caseId: newCase.id,
    inputs: {
      referenceNumber: newCase.referenceNumber,
      mode: newCase.mode,
      country: newCase.country,
      currency: newCase.currency,
    },
    outputs: { status: newCase.status },
  });
  saveAuditLog(nextLog);

  return { newCase, auditEntry: nextLog[nextLog.length - 1]! };
}

export async function uploadDocumentToCase(input: {
  caseId: string;
  role: "tender" | "bid" | "contract";
  filename: string;
  mimeType: string;
  buffer: ArrayBuffer;
  companyName?: string;
  bidderId?: string;
  classification?: DocumentClassification;
}): Promise<BidBoxCase> {
  const cases = loadStoredCases();
  const idx = cases.findIndex((c) => c.id === input.caseId);
  if (idx < 0) throw new Error("Case not found");
  const target = cases[idx]!;

  const docId = `doc_${Date.now().toString(36)}_${Math.floor(Math.random() * 1000)}`;
  let bidderId: string | undefined = input.bidderId;
  const nextBidders = [...target.bidders];

  if (!bidderId && (input.role === "bid" || input.role === "contract")) {
    bidderId = `bid_${Date.now().toString(36)}_${Math.floor(Math.random() * 1000)}`;
    const nextOrder =
      nextBidders.reduce((max, b) => Math.max(max, b.submissionOrder), 0) + 1;
    nextBidders.push({
      id: bidderId,
      submissionOrder: nextOrder,
      companyName:
        input.companyName?.trim() ||
        input.filename.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " "),
      country: COUNTRY_PROFILES[target.country].name,
      submittedAt: new Date().toISOString(),
      documentId: docId,
      synthetic: false,
    });
  }

  const rawDoc = await extractAndRedactDocument({
    id: docId,
    role: input.role,
    bidderId,
    filename: input.filename,
    mimeType: input.mimeType,
    buffer: input.buffer,
    synthetic: false,
  });

  const hasUnreadable = rawDoc.pages.some((p) => p.readability === "Unreadable");
  const hasLowConf = rawDoc.pages.some((p) => p.readability === "Low confidence");
  const doc = {
    ...rawDoc,
    classification: input.classification,
    processingStatus: hasUnreadable
      ? ("Unreadable" as const)
      : hasLowConf
        ? ("Low confidence" as const)
        : ("Processed" as const),
  };

  const extractedLines = bidderId
    ? extractLineItemsFromPages(doc.pages, bidderId, doc.filename, target.currency)
    : [];
  const mergedLines = [...target.priceLineItems, ...extractedLines];
  const priceEval = evaluatePriceSchedule(mergedLines, nextBidders, target.currency);

  const unreadableCount = doc.pages.filter((p) => p.readability !== "Readable").length;
  const nextLimitations = [...target.limitations];
  if (unreadableCount > 0) {
    nextLimitations.push(
      `${doc.filename}: ${unreadableCount} of ${doc.pages.length} page(s) unreadable or low-confidence; flagged Unclear for human review.`,
    );
  }

  const updated: BidBoxCase = {
    ...target,
    updatedAt: new Date().toISOString(),
    documents: [...target.documents, doc],
    bidders: nextBidders,
    priceLineItems: priceEval.recomputedItems,
    arithmeticFindings: priceEval.findings,
    limitations: Array.from(new Set(nextLimitations)),
  };

  cases[idx] = updated;
  saveStoredCases(cases);

  const log = await loadOrInitAuditLog();
  const nextLog = await appendAuditEntry(log, {
    actor: "Committee Officer",
    action: "upload_document",
    caseId: target.id,
    inputs: {
      filename: doc.filename,
      role: doc.role,
      pages: doc.pages.length,
    },
    outputs: {
      redactedPersonalItems: doc.redactedCount,
      unreadablePages: unreadableCount,
      extractedPriceLines: extractedLines.length,
    },
  });
  saveAuditLog(nextLog);

  return updated;
}

export async function updateCaseRequirements(
  caseId: string,
  requirements: Requirement[],
  actionLabel = "edit_requirements",
): Promise<BidBoxCase> {
  const cases = loadStoredCases();
  const idx = cases.findIndex((c) => c.id === caseId);
  if (idx < 0) throw new Error("Case not found");
  const target = cases[idx]!;
  if (target.requirementsLocked) {
    throw new Error("Requirements are locked via Gate (a). Unlock first to modify.");
  }

  const updated: BidBoxCase = {
    ...target,
    requirements,
    updatedAt: new Date().toISOString(),
  };
  cases[idx] = updated;
  saveStoredCases(cases);

  const log = await loadOrInitAuditLog();
  const nextLog = await appendAuditEntry(log, {
    actor: "Committee Officer",
    action: actionLabel,
    caseId,
    inputs: { requirementCount: requirements.length },
    outputs: { requirementCodes: requirements.map((r) => r.code) },
  });
  saveAuditLog(nextLog);
  return updated;
}

export async function unlockRequirementsGate(
  caseId: string,
  actorName: string,
  reason: string,
): Promise<BidBoxCase> {
  const cases = loadStoredCases();
  const idx = cases.findIndex((c) => c.id === caseId);
  if (idx < 0) throw new Error("Case not found");
  const target = cases[idx]!;
  const nextGates = { ...target.gates };
  delete nextGates.lock_requirements;
  delete nextGates.finalise_report;

  const nextCriteriaVersion = (target.criteriaVersion ?? 1) + 1;
  const updated: BidBoxCase = {
    ...target,
    requirementsLocked: false,
    gates: nextGates,
    complianceCells: [],
    clarifications: [],
    status: "Setup",
    criteriaVersion: nextCriteriaVersion,
    approvalsNeedRefresh: Boolean(target.gates.approve_clarifications || target.gates.finalise_report),
    updatedAt: new Date().toISOString(),
  };
  cases[idx] = updated;
  saveStoredCases(cases);

  const log = await loadOrInitAuditLog();
  const nextLog = await appendAuditEntry(log, {
    actor: actorName.trim() || "Committee Officer",
    action: "unlock_requirements",
    caseId,
    inputs: { reason },
    outputs: { requirementsLocked: false },
  });
  saveAuditLog(nextLog);
  return updated;
}

export async function submitLockRequirementsGate(
  caseId: string,
  input: { name: string; role: string; reason: string },
): Promise<BidBoxCase> {
  if (!canSubmitGate(input.name, input.role)) {
    throw new Error("Officer name and role are required to lock requirements.");
  }
  const cases = loadStoredCases();
  const idx = cases.findIndex((c) => c.id === caseId);
  if (idx < 0) throw new Error("Case not found");
  const target = cases[idx]!;
  if (target.requirements.length === 0) {
    throw new Error("Add or extract at least one requirement before locking.");
  }

  const signOff: GateSignOff = {
    gate: "lock_requirements",
    name: input.name.trim(),
    role: input.role.trim(),
    decision: "Approved",
    reason: input.reason.trim() || "Verified requirements list against tender document.",
    timestamp: new Date().toISOString(),
    criteriaVersion: target.criteriaVersion ?? 1,
    scope: `Locked ${target.requirements.length} evaluation criteria (v${target.criteriaVersion ?? 1})`,
    comments: input.reason.trim() || undefined,
  };

  const updated: BidBoxCase = {
    ...target,
    requirementsLocked: true,
    status: "Requirements locked",
    criteriaVersion: target.criteriaVersion ?? 1,
    gates: { ...target.gates, lock_requirements: signOff },
    updatedAt: signOff.timestamp,
  };
  cases[idx] = updated;
  saveStoredCases(cases);

  const log = await loadOrInitAuditLog();
  const nextLog = await appendAuditEntry(log, {
    actor: `${signOff.name} (${signOff.role})`,
    action: "gate_lock_requirements",
    caseId,
    inputs: {
      requirementCodes: target.requirements.map((r) => r.code),
      reason: signOff.reason,
    },
    outputs: { locked: true, timestamp: signOff.timestamp },
  });
  saveAuditLog(nextLog);
  return updated;
}

export async function runCaseDeterministicEvaluation(caseId: string): Promise<BidBoxCase> {
  const cases = loadStoredCases();
  const idx = cases.findIndex((c) => c.id === caseId);
  if (idx < 0) throw new Error("Case not found");
  const target = cases[idx]!;

  const result = runDeterministicComplianceEvaluation(target);
  const priceEval = evaluatePriceSchedule(
    target.priceLineItems,
    target.bidders,
    target.currency,
  );

  const nextStatus =
    result.clarifications.length > 0 ? "Awaiting approval" : "Evaluating";

  const nextEvalVersion = (target.evaluationVersion ?? 0) + 1;
  const now = new Date().toISOString();
  const prevHistory = target.evaluationHistory ?? [];

  const updated: BidBoxCase = {
    ...target,
    complianceCells: result.cells,
    promptInjections: result.promptInjections,
    clarifications: result.clarifications,
    limitations: Array.from(new Set([...target.limitations, ...result.limitations])),
    priceLineItems: priceEval.recomputedItems,
    arithmeticFindings: priceEval.findings,
    evaluationVersion: nextEvalVersion,
    evaluationHistory: [
      ...prevHistory,
      {
        version: nextEvalVersion,
        at: now,
        reason: `Deterministic evaluation across ${target.bidders.length} bidder(s) and ${target.requirements.length} criteria`,
        actor: "Deterministic Evaluator",
      },
    ],
    approvalsNeedRefresh: Boolean(target.gates.finalise_report),
    status: target.gates.finalise_report ? "Report ready" : nextStatus,
    updatedAt: now,
  };

  cases[idx] = updated;
  saveStoredCases(cases);

  const log = await loadOrInitAuditLog();
  const nextLog = await appendAuditEntry(log, {
    actor: "Deterministic Evaluator",
    action: "run_deterministic_evaluation",
    caseId,
    inputs: {
      requirementsLocked: target.requirementsLocked,
      requirementCount: target.requirements.length,
      bidderCount: target.bidders.length,
    },
    outputs: {
      cellsEvaluated: result.cells.length,
      clarificationsDrafted: result.clarifications.length,
      promptInjectionsDetected: result.promptInjections.length,
      arithmeticFindings: priceEval.findings.length,
    },
  });
  saveAuditLog(nextLog);
  return updated;
}

export async function updateCellHumanOverride(input: {
  caseId: string;
  cellId: string;
  status: ComplianceStatus;
  humanNote: string;
  actor: string;
}): Promise<BidBoxCase> {
  const cases = loadStoredCases();
  const idx = cases.findIndex((c) => c.id === input.caseId);
  if (idx < 0) throw new Error("Case not found");
  const target = cases[idx]!;

  const cleanNote = lintGeneratedText(input.humanNote).sanitized.trim();
  const nextCells: ComplianceCell[] = target.complianceCells.map((cell) => {
    if (cell.id !== input.cellId) return cell;
    return {
      ...cell,
      status: input.status,
      method: "human_review",
      humanNote: cleanNote || `Marked ${input.status} by human committee review.`,
      summary: cleanNote || cell.summary,
    };
  });

  const updated: BidBoxCase = {
    ...target,
    complianceCells: nextCells,
    updatedAt: new Date().toISOString(),
  };
  cases[idx] = updated;
  saveStoredCases(cases);

  const log = await loadOrInitAuditLog();
  const nextLog = await appendAuditEntry(log, {
    actor: input.actor.trim() || "Committee Member",
    action: "human_cell_review",
    caseId: input.caseId,
    inputs: { cellId: input.cellId, status: input.status, note: cleanNote },
    outputs: { updatedStatus: input.status },
  });
  saveAuditLog(nextLog);
  return updated;
}

export async function importReferencePricesCsvToCase(
  caseId: string,
  csvText: string,
): Promise<{ updatedCase: BidBoxCase; importedCount: number; redactedCount: number }> {
  const cases = loadStoredCases();
  const idx = cases.findIndex((c) => c.id === caseId);
  if (idx < 0) throw new Error("Case not found");
  const target = cases[idx]!;

  const parsed = parseReferencePriceCsv(csvText, target.currency);
  const updated: BidBoxCase = {
    ...target,
    referencePrices: [...target.referencePrices, ...parsed.records],
    updatedAt: new Date().toISOString(),
  };
  cases[idx] = updated;
  saveStoredCases(cases);

  const log = await loadOrInitAuditLog();
  const nextLog = await appendAuditEntry(log, {
    actor: "Committee Officer",
    action: "upload_reference_prices_csv",
    caseId,
    inputs: { lines: csvText.split(/\r?\n/).length },
    outputs: { importedRecords: parsed.records.length, redactedPersonal: parsed.redactedCount },
  });
  saveAuditLog(nextLog);

  return {
    updatedCase: updated,
    importedCount: parsed.records.length,
    redactedCount: parsed.redactedCount,
  };
}

export async function importDeliveryCsvToCase(
  caseId: string,
  csvText: string,
): Promise<{ updatedCase: BidBoxCase; importedCount: number; redactedCount: number }> {
  const cases = loadStoredCases();
  const idx = cases.findIndex((c) => c.id === caseId);
  if (idx < 0) throw new Error("Case not found");
  const target = cases[idx]!;

  const parsed = parseDeliveryCsv(csvText);
  const updated: BidBoxCase = {
    ...target,
    deliveryRecords: [...target.deliveryRecords, ...parsed.records],
    updatedAt: new Date().toISOString(),
  };
  cases[idx] = updated;
  saveStoredCases(cases);

  const log = await loadOrInitAuditLog();
  const nextLog = await appendAuditEntry(log, {
    actor: "Committee Officer",
    action: "upload_delivery_csv",
    caseId,
    inputs: { lines: csvText.split(/\r?\n/).length },
    outputs: { importedRecords: parsed.records.length, redactedPersonal: parsed.redactedCount },
  });
  saveAuditLog(nextLog);

  return {
    updatedCase: updated,
    importedCount: parsed.records.length,
    redactedCount: parsed.redactedCount,
  };
}

export async function submitApproveClarificationsGate(
  caseId: string,
  input: { name: string; role: string; decision: "Approved" | "Held"; reason: string },
): Promise<BidBoxCase> {
  if (!canSubmitGate(input.name, input.role)) {
    throw new Error("Officer name and role are required to approve clarifications.");
  }
  const cases = loadStoredCases();
  const idx = cases.findIndex((c) => c.id === caseId);
  if (idx < 0) throw new Error("Case not found");
  const target = cases[idx]!;

  const signOff: GateSignOff = {
    gate: "approve_clarifications",
    name: input.name.trim(),
    role: input.role.trim(),
    decision: input.decision,
    reason:
      input.reason.trim() ||
      (input.decision === "Approved"
        ? "Approved cited clarification wording for export (not sent electronically)."
        : "Held clarifications pending committee discussion."),
    timestamp: new Date().toISOString(),
    evaluationVersion: target.evaluationVersion ?? 1,
    scope: `${target.clarifications.length} clarification draft(s) and review decisions`,
    comments: input.reason.trim() || undefined,
  };

  const nextClarifications = target.clarifications.map((clr) => ({
    ...clr,
    status:
      input.decision === "Approved"
        ? ("Approved (Not sent)" as const)
        : ("Draft" as const),
  }));

  const updated: BidBoxCase = {
    ...target,
    clarifications: nextClarifications,
    gates: { ...target.gates, approve_clarifications: signOff },
    updatedAt: signOff.timestamp,
  };
  cases[idx] = updated;
  saveStoredCases(cases);

  const log = await loadOrInitAuditLog();
  const nextLog = await appendAuditEntry(log, {
    actor: `${signOff.name} (${signOff.role})`,
    action: "gate_approve_clarifications",
    caseId,
    inputs: { decision: signOff.decision, count: nextClarifications.length, reason: signOff.reason },
    outputs: { status: "Not sent (no email integration connected)" },
  });
  saveAuditLog(nextLog);
  return updated;
}

export async function submitFinaliseReportGate(
  caseId: string,
  input: { name: string; role: string; reason: string },
): Promise<BidBoxCase> {
  if (!canSubmitGate(input.name, input.role)) {
    throw new Error("Officer name and role are required to finalise the report.");
  }
  const cases = loadStoredCases();
  const idx = cases.findIndex((c) => c.id === caseId);
  if (idx < 0) throw new Error("Case not found");
  const target = cases[idx]!;

  const signOff: GateSignOff = {
    gate: "finalise_report",
    name: input.name.trim(),
    role: input.role.trim(),
    decision: "Approved",
    reason:
      input.reason.trim() ||
      "Finalised review file for human procurement committee deliberation.",
    timestamp: new Date().toISOString(),
    evaluationVersion: target.evaluationVersion ?? 1,
    criteriaVersion: target.criteriaVersion ?? 1,
    scope: `Evaluation v${target.evaluationVersion ?? 1} · Criteria v${target.criteriaVersion ?? 1}`,
    comments: input.reason.trim() || undefined,
  };

  const updated: BidBoxCase = {
    ...target,
    status: "Report ready",
    reportFinalisedAt: signOff.timestamp,
    approvalsNeedRefresh: false,
    gates: { ...target.gates, finalise_report: signOff },
    updatedAt: signOff.timestamp,
  };
  cases[idx] = updated;
  saveStoredCases(cases);

  const log = await loadOrInitAuditLog();
  const nextLog = await appendAuditEntry(log, {
    actor: `${signOff.name} (${signOff.role})`,
    action: "gate_finalise_report",
    caseId,
    inputs: { reason: signOff.reason },
    outputs: { status: "Report ready", timestamp: signOff.timestamp },
  });
  saveAuditLog(nextLog);
  return updated;
}

export async function executeGeminiAiAssist(input: {
  caseId: string;
  task: "extract_requirements" | "match_compliance" | "draft_clarifications";
  bidderId?: string;
}): Promise<{ updatedCase: BidBoxCase; message: string }> {
  const cases = loadStoredCases();
  const idx = cases.findIndex((c) => c.id === input.caseId);
  if (idx < 0) throw new Error("Case not found");
  const target = cases[idx]!;
  const pricing = loadTokenPricing();

  if (input.task === "extract_requirements") {
    if (target.requirementsLocked) {
      throw new Error("Requirements are locked via Gate (a). Unlock first to re-extract.");
    }
    const tenderDoc =
      target.documents.find((d) => d.role === "tender") ?? target.documents[0];
    if (!tenderDoc) {
      throw new Error("Upload a tender or contract document before extracting rules.");
    }
    const res = await fetch("/api/bidbox/ai", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        task: "extract_requirements",
        documentName: tenderDoc.filename,
        pages: tenderDoc.pages.map((p) => ({
          pageNumber: p.pageNumber,
          text: p.text,
        })),
      }),
    });
    const payload = (await res.json()) as {
      error?: string;
      model?: string;
      inputTokens?: number;
      outputTokens?: number;
      kept?: Array<{
        code: string;
        title: string;
        category: Requirement["category"];
        checkType: Requirement["checkType"];
        keywordHint?: string;
        thresholdValue?: string;
        documentName: string;
        page: number;
        exactQuote: string;
      }>;
      discardedUnverified?: number;
    };
    if (!res.ok) {
      throw new Error(payload.error || `AI service returned HTTP ${res.status}`);
    }

    const extracted: Requirement[] = (payload.kept ?? []).map((item, i) => ({
      id: `req_ai_${Date.now().toString(36)}_${i}`,
      code: item.code || `REQ-${String(i + 1).padStart(2, "0")}`,
      title: lintGeneratedText(item.title).sanitized,
      category: item.category,
      checkType: item.checkType,
      keywordHint: item.keywordHint,
      thresholdValue: item.thresholdValue,
      documentName: item.documentName,
      page: item.page,
      exactQuote: item.exactQuote,
      verifiedQuote: true,
    }));

    const telemetry: AiRunTelemetry = {
      id: `ai_${Date.now().toString(36)}`,
      timestamp: new Date().toISOString(),
      task: "extract_requirements",
      model: payload.model ?? "gemini-4-hydrogen",
      inputTokens: payload.inputTokens ?? 0,
      outputTokens: payload.outputTokens ?? 0,
      estimatedCostUsd: computeAiCostUsd(
        payload.inputTokens ?? 0,
        payload.outputTokens ?? 0,
        pricing,
      ),
      findingsKept: extracted.length,
      findingsDiscardedUnverified: payload.discardedUnverified ?? 0,
      promptInjectionsFlagged: 0,
    };

    const updated: BidBoxCase = {
      ...target,
      requirements: extracted.length > 0 ? extracted : target.requirements,
      aiRuns: [...target.aiRuns, telemetry],
      updatedAt: telemetry.timestamp,
    };
    cases[idx] = updated;
    saveStoredCases(cases);

    const log = await loadOrInitAuditLog();
    const nextLog = await appendAuditEntry(log, {
      actor: `Gemini (${telemetry.model})`,
      action: "ai_extract_requirements",
      caseId: target.id,
      inputs: { documentName: tenderDoc.filename, pages: tenderDoc.pages.length },
      outputs: {
        kept: telemetry.findingsKept,
        discardedUnverified: telemetry.findingsDiscardedUnverified,
        tokens: telemetry.inputTokens + telemetry.outputTokens,
      },
    });
    saveAuditLog(nextLog);

    return {
      updatedCase: updated,
      message: `Extracted ${extracted.length} verified tender requirements (${telemetry.findingsDiscardedUnverified} unverified quotes discarded).`,
    };
  }

  if (input.task === "match_compliance") {
    if (!target.requirementsLocked) {
      throw new Error("Requirements must be locked via Gate (a) before running compliance.");
    }
    const bidder =
      target.bidders.find((b) => b.id === input.bidderId) ?? target.bidders[0];
    if (!bidder) throw new Error("No bidder submission found.");
    const doc = target.documents.find(
      (d) => d.id === bidder.documentId || d.bidderId === bidder.id,
    );
    if (!doc) throw new Error("Bidder document missing.");

    const res = await fetch("/api/bidbox/ai", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        task: "match_compliance",
        documentName: doc.filename,
        requirements: target.requirements.map((r) => ({
          id: r.id,
          code: r.code,
          title: r.title,
        })),
        pages: doc.pages.map((p) => ({
          pageNumber: p.pageNumber,
          text: p.text,
          readability: p.readability,
        })),
      }),
    });
    const payload = (await res.json()) as {
      error?: string;
      model?: string;
      inputTokens?: number;
      outputTokens?: number;
      kept?: Array<{
        requirementId: string;
        status: ComplianceStatus;
        summary: string;
        page: number;
        exactQuote: string;
      }>;
      discardedUnverified?: number;
      promptInjections?: Array<{ page: number; exactQuote: string }>;
    };
    if (!res.ok) {
      throw new Error(payload.error || `AI service returned HTTP ${res.status}`);
    }

    const nextCells = [...target.complianceCells];
    let keptApplied = 0;

    for (const f of payload.kept ?? []) {
      const pageObj = doc.pages.find((p) => p.pageNumber === f.page);
      const doubleCheck = pageObj ? verifyQuoteOnPage(pageObj.text, f.exactQuote) : { verified: false };
      if (!doubleCheck.verified) continue;
      keptApplied += 1;
      const cellId = `cell_${f.requirementId}_${bidder.id}`;
      const existingIdx = nextCells.findIndex((c) => c.id === cellId);
      const updatedCell: ComplianceCell = {
        id: cellId,
        requirementId: f.requirementId,
        bidderId: bidder.id,
        status: f.status,
        method: "ai_verified",
        summary: lintGeneratedText(f.summary).sanitized,
        evidence: {
          documentName: doc.filename,
          page: f.page,
          exactQuote: f.exactQuote,
          verifiedOnPage: true,
        },
      };
      if (existingIdx >= 0) nextCells[existingIdx] = updatedCell;
      else nextCells.push(updatedCell);
    }

    const telemetry: AiRunTelemetry = {
      id: `ai_${Date.now().toString(36)}`,
      timestamp: new Date().toISOString(),
      task: "match_compliance",
      model: payload.model ?? "gemini-4-hydrogen",
      inputTokens: payload.inputTokens ?? 0,
      outputTokens: payload.outputTokens ?? 0,
      estimatedCostUsd: computeAiCostUsd(
        payload.inputTokens ?? 0,
        payload.outputTokens ?? 0,
        pricing,
      ),
      findingsKept: keptApplied,
      findingsDiscardedUnverified: payload.discardedUnverified ?? 0,
      promptInjectionsFlagged: payload.promptInjections?.length ?? 0,
    };

    const updated: BidBoxCase = {
      ...target,
      complianceCells: nextCells,
      aiRuns: [...target.aiRuns, telemetry],
      updatedAt: telemetry.timestamp,
    };
    cases[idx] = updated;
    saveStoredCases(cases);

    const log = await loadOrInitAuditLog();
    const nextLog = await appendAuditEntry(log, {
      actor: `Gemini (${telemetry.model})`,
      action: "ai_match_compliance",
      caseId: target.id,
      inputs: { bidder: bidder.companyName, document: doc.filename },
      outputs: {
        verifiedApplied: keptApplied,
        discardedUnverified: telemetry.findingsDiscardedUnverified,
      },
    });
    saveAuditLog(nextLog);

    return {
      updatedCase: updated,
      message: `Applied ${keptApplied} verified AI quote findings for ${bidder.companyName} (${telemetry.findingsDiscardedUnverified} unverified discarded).`,
    };
  }

  // draft_clarifications
  const res = await fetch("/api/bidbox/ai", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      task: "draft_clarifications",
      gaps: target.complianceCells
        .filter((c) => c.status === "Missing" || c.status === "Unclear" || c.status === "Not met")
        .slice(0, 10)
        .map((c) => {
          const req = target.requirements.find((r) => r.id === c.requirementId);
          const bidder = target.bidders.find((b) => b.id === c.bidderId);
          return {
            companyName: bidder?.companyName ?? c.bidderId,
            requirementCode: req?.code ?? c.requirementId,
            issueSummary: c.summary,
            citedDocument: req?.documentName ?? "tender.pdf",
            citedPage: req?.page ?? 1,
            citedQuote: req?.exactQuote ?? "",
          };
        }),
    }),
  });
  const payload = (await res.json()) as {
    error?: string;
    model?: string;
    inputTokens?: number;
    outputTokens?: number;
    drafts?: Array<{
      companyName: string;
      requirementCode: string;
      question: string;
      citedDocument: string;
      citedPage: number;
    }>;
  };
  if (!res.ok) {
    throw new Error(payload.error || `AI service returned HTTP ${res.status}`);
  }

  const telemetry: AiRunTelemetry = {
    id: `ai_${Date.now().toString(36)}`,
    timestamp: new Date().toISOString(),
    task: "draft_clarifications",
    model: payload.model ?? "gemini-4-hydrogen",
    inputTokens: payload.inputTokens ?? 0,
    outputTokens: payload.outputTokens ?? 0,
    estimatedCostUsd: computeAiCostUsd(
      payload.inputTokens ?? 0,
      payload.outputTokens ?? 0,
      pricing,
    ),
    findingsKept: payload.drafts?.length ?? 0,
    findingsDiscardedUnverified: 0,
    promptInjectionsFlagged: 0,
  };

  const nextDrafts = target.clarifications.map((clr) => {
    const aiMatch = (payload.drafts ?? []).find(
      (d) =>
        d.requirementCode === clr.requirementCode &&
        d.companyName.toLowerCase().includes(clr.companyName.toLowerCase()),
    );
    if (!aiMatch) return clr;
    return {
      ...clr,
      question: lintGeneratedText(aiMatch.question).sanitized,
    };
  });

  const updated: BidBoxCase = {
    ...target,
    clarifications: nextDrafts,
    aiRuns: [...target.aiRuns, telemetry],
    updatedAt: telemetry.timestamp,
  };
  cases[idx] = updated;
  saveStoredCases(cases);

  return {
    updatedCase: updated,
    message: `Refined ${payload.drafts?.length ?? 0} clarification drafts via ${telemetry.model}.`,
  };
}

export async function saveExplainableBriefToCase(
  caseId: string,
  brief: ExplainableBrief,
  telemetry?: AiRunTelemetry,
): Promise<BidBoxCase> {
  const cases = loadStoredCases();
  const idx = cases.findIndex((c) => c.id === caseId);
  if (idx < 0) throw new Error("Case not found");
  const target = cases[idx]!;

  const existing = target.explainableBriefs ?? [];
  const deduped = existing.filter((item) => item.id !== brief.id);
  const updated: BidBoxCase = {
    ...target,
    explainableBriefs: [brief, ...deduped].slice(0, 20),
    aiRuns: telemetry ? [...target.aiRuns, telemetry] : target.aiRuns,
    updatedAt: brief.createdAt,
  };
  cases[idx] = updated;
  saveStoredCases(cases);

  const log = await loadOrInitAuditLog();
  const nextLog = await appendAuditEntry(log, {
    actor:
      brief.provider === "groq"
        ? `Groq (${brief.model})`
        : "Deterministic XAI Rules",
    action: "explainable_ai_brief",
    caseId,
    inputs: { subject: brief.subject, question: brief.question },
    outputs: {
      provider: brief.provider,
      factorCount: brief.factors.length,
      citationsCount: brief.citationsUsed.length,
    },
  });
  saveAuditLog(nextLog);
  return updated;
}

export async function executeGroqExplainability(input: {
  caseId: string;
  subject: string;
  question: string;
  searchResults?: SearxngSearchResult[];
}): Promise<{
  updatedCase: BidBoxCase;
  brief: ExplainableBrief;
  telemetry: AiRunTelemetry;
  rateLimit?: { limit: number; remaining: number };
}> {
  const cases = loadStoredCases();
  const target = cases.find((c) => c.id === input.caseId);
  if (!target) throw new Error("Case not found");

  const pricing = loadTokenPricing();
  const priceEval = evaluatePriceSchedule(
    target.priceLineItems,
    target.bidders,
    target.currency,
  );
  const comparisons = buildPriceComparisonTable({
    items: priceEval.recomputedItems,
    bidders: target.bidders,
    referencePrices: target.referencePrices,
    pastAwards: target.supplierAwards,
    targetCurrency: target.currency,
  });

  const evidenceSnippets: string[] = [
    ...target.requirements
      .slice(0, 8)
      .map(
        (r) =>
          `Rule ${r.code} (${r.title}) [${r.documentName}, p.${r.page}]: "${r.exactQuote}"`,
      ),
    ...target.complianceCells
      .filter((cl) => cl.status !== "Met" || cl.promptInjectionFlag)
      .slice(0, 8)
      .map((cl) => {
        const req = target.requirements.find((r) => r.id === cl.requirementId);
        const bidder = target.bidders.find((b) => b.id === cl.bidderId);
        const cite = cl.evidence
          ? `${cl.evidence.documentName}, p.${cl.evidence.page}: "${cl.evidence.exactQuote}"`
          : "No supporting quote";
        return `Cell ${req?.code ?? cl.requirementId} / #${bidder?.submissionOrder ?? "?"} ${bidder?.companyName ?? cl.bidderId} => ${cl.status}. ${cl.summary} (${cite})`;
      }),
  ];

  const arithmeticSummary = priceEval.findings.map(
    (f) =>
      `#${f.submissionOrder} ${f.companyName} (${f.itemName}): ${f.proposedCorrection} [${f.evidence.documentName}, p.${f.evidence.page}]`,
  );

  const priceOutlierSummary = comparisons.flatMap((row) =>
    row.bidders.map(
      (b) =>
        `${row.itemName} | #${b.submissionOrder} ${b.companyName}: ${formatMoney(b.unitPrice, b.currency)} vs median ${row.median !== null ? formatMoney(row.median, row.currency) : "N/A"} (${b.status} — ${b.note})`,
    ),
  );

  const res = await fetch("/api/bidbox/groq", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      caseReference: target.referenceNumber,
      caseTitle: target.title,
      country: target.country,
      currency: target.currency,
      bidDeadline: target.bidDeadline,
      subject: input.subject,
      question: input.question,
      evidenceSnippets,
      arithmeticSummary,
      priceOutlierSummary,
      searchResults: input.searchResults,
      pricing,
    }),
  });

  const payload = (await res.json().catch(() => ({}))) as {
    error?: string;
    brief?: ExplainableBrief;
    telemetry?: AiRunTelemetry;
    rateLimit?: { limit: number; remaining: number };
  };

  if (!res.ok || !payload.brief || !payload.telemetry) {
    throw new Error(payload.error || `Groq service returned HTTP ${res.status}`);
  }

  const updatedCase = await saveExplainableBriefToCase(
    input.caseId,
    payload.brief,
    payload.telemetry,
  );

  return {
    updatedCase,
    brief: payload.brief,
    telemetry: payload.telemetry,
    rateLimit: payload.rateLimit,
  };
}

export async function pinSearchResultToCase(
  caseId: string,
  query: string,
  result: SearxngSearchResult,
): Promise<BidBoxCase> {
  const safeUrl = sanitizeExternalHttpUrl(result.url);
  if (!safeUrl) {
    throw new Error("Result URL must use http or https.");
  }
  const cases = loadStoredCases();
  const idx = cases.findIndex((c) => c.id === caseId);
  if (idx < 0) throw new Error("Case not found");
  const target = cases[idx]!;

  const existing = target.pinnedSearchFindings ?? [];
  if (existing.some((item) => item.url === safeUrl)) {
    return target;
  }

  const entry = {
    id: `pin_${Date.now().toString(36)}`,
    query: query.trim(),
    title: lintGeneratedText(result.title).sanitized,
    url: safeUrl,
    snippet: lintGeneratedText(result.snippet).sanitized,
    pinnedAt: new Date().toISOString(),
  };

  const updated: BidBoxCase = {
    ...target,
    pinnedSearchFindings: [entry, ...existing].slice(0, 25),
    updatedAt: entry.pinnedAt,
  };
  cases[idx] = updated;
  saveStoredCases(cases);

  const log = await loadOrInitAuditLog();
  const nextLog = await appendAuditEntry(log, {
    actor: "Committee Officer",
    action: "pin_searxng_finding",
    caseId,
    inputs: { query: entry.query, url: entry.url },
    outputs: { title: entry.title },
  });
  saveAuditLog(nextLog);
  return updated;
}

export type OfficerUploadRoleHint =
  | "auto"
  | "tender"
  | "bid"
  | "contract"
  | "reference_prices"
  | "delivery_log";

export interface UploadFileAnalysis {
  filename: string;
  detectedKind:
    | "tender_pdf"
    | "bid_pdf"
    | "contract_pdf"
    | "bid_schedule_csv"
    | "reference_prices_csv"
    | "delivery_log_csv";
  pagesTotal: number;
  readablePages: number;
  unreadablePages: number;
  redactedCount: number;
  priceLinesExtracted: number;
  requirementsExtracted: number;
  referenceRowsImported: number;
  deliveryRowsImported: number;
  promptInjectionsDetected: number;
}

export interface UploadAnalysisResult {
  caseId: string;
  caseReference: string;
  caseTitle: string;
  createdNewCase: boolean;
  filesAnalyzed: UploadFileAnalysis[];
  arithmeticFindings: ArithmeticFinding[];
  outlierAlerts: Array<{
    itemName: string;
    companyName: string;
    submissionOrder: number;
    unitPrice: number;
    median: number | null;
    currency: string;
    status: string;
    note: string;
  }>;
  comparisonRows: PriceComparisonRow[];
  extractedRequirements: Requirement[];
  complianceSummary: {
    totalCells: number;
    met: number;
    notMet: number;
    missing: number;
    unclear: number;
  };
  plainSummary: string;
  nextStep: string;
}

export async function analyzeAndIngestOfficerFiles(input: {
  caseId: string | "NEW";
  files: Array<{
    name: string;
    type: string;
    buffer: ArrayBuffer;
    roleHint?: OfficerUploadRoleHint;
    companyName?: string;
  }>;
  newCaseMeta?: {
    title?: string;
    referenceNumber?: string;
    country?: CountryCode;
    currency?: string;
    bidDeadline?: string;
    mode?: CaseMode;
  };
}): Promise<{ updatedCase: BidBoxCase; summary: UploadAnalysisResult }> {
  if (input.files.length === 0) {
    throw new Error("Select at least one PDF, CSV, DOCX, TXT, or scan file to analyze.");
  }

  let createdNewCase = false;
  let targetCaseId = input.caseId;

  if (targetCaseId === "NEW") {
    const firstFileBase =
      input.files[0]?.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ") ||
      "Uploaded Procurement Files";
    const created = await createNewBidBoxCase({
      referenceNumber:
        input.newCaseMeta?.referenceNumber ||
        `BB-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 899)}`,
      title: input.newCaseMeta?.title || `Officer Upload Review — ${firstFileBase}`,
      mode: input.newCaseMeta?.mode ?? "tender-evaluation",
      country: input.newCaseMeta?.country ?? "ET",
      currency: input.newCaseMeta?.currency,
      bidDeadline:
        input.newCaseMeta?.bidDeadline || new Date().toISOString().slice(0, 10),
      includeSampleRefs: true,
    });
    targetCaseId = created.newCase.id;
    createdNewCase = true;
  }

  const cases = loadStoredCases();
  const idx = cases.findIndex((c) => c.id === targetCaseId);
  if (idx < 0) throw new Error("Case not found");
  let working = cases[idx]!;

  const fileAnalyses: UploadFileAnalysis[] = [];
  const newlyExtractedReqs: Requirement[] = [];

  for (let fIdx = 0; fIdx < input.files.length; fIdx++) {
    const file = input.files[fIdx]!;
    const lowerName = file.name.toLowerCase();
    const isCsv = file.type === "text/csv" || lowerName.endsWith(".csv");
    const roleHint = file.roleHint ?? "auto";

    if (isCsv || roleHint === "reference_prices" || roleHint === "delivery_log") {
      const csvText = new TextDecoder("utf-8", { fatal: false }).decode(
        new Uint8Array(file.buffer),
      );
      const detectedCsv =
        roleHint === "reference_prices"
          ? "reference_prices"
          : roleHint === "delivery_log"
            ? "delivery_log"
            : roleHint === "bid" || roleHint === "contract"
              ? "bid_schedule"
              : classifyCsvKind(csvText);

      if (detectedCsv === "reference_prices") {
        const parsed = parseReferencePriceCsv(csvText, working.currency);
        working = {
          ...working,
          referencePrices: [...working.referencePrices, ...parsed.records],
          updatedAt: new Date().toISOString(),
        };
        fileAnalyses.push({
          filename: file.name,
          detectedKind: "reference_prices_csv",
          pagesTotal: 1,
          readablePages: 1,
          unreadablePages: 0,
          redactedCount: parsed.redactedCount,
          priceLinesExtracted: 0,
          requirementsExtracted: 0,
          referenceRowsImported: parsed.records.length,
          deliveryRowsImported: 0,
          promptInjectionsDetected: 0,
        });
        continue;
      }

      if (detectedCsv === "delivery_log") {
        const parsed = parseDeliveryCsv(csvText);
        working = {
          ...working,
          deliveryRecords: [...working.deliveryRecords, ...parsed.records],
          updatedAt: new Date().toISOString(),
        };
        fileAnalyses.push({
          filename: file.name,
          detectedKind: "delivery_log_csv",
          pagesTotal: 1,
          readablePages: 1,
          unreadablePages: 0,
          redactedCount: parsed.redactedCount,
          priceLinesExtracted: 0,
          requirementsExtracted: 0,
          referenceRowsImported: 0,
          deliveryRowsImported: parsed.records.length,
          promptInjectionsDetected: 0,
        });
        continue;
      }

      // Bid / Contract Price Schedule CSV (or fallback CSV schedule)
      const docId = `doc_${Date.now().toString(36)}_${fIdx}`;
      const bidderId = `bid_${Date.now().toString(36)}_${fIdx}`;
      const nextOrder =
        working.bidders.reduce((max, b) => Math.max(max, b.submissionOrder), 0) + 1;
      const companyName =
        file.companyName?.trim() ||
        file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ");

      const nextBidder = {
        id: bidderId,
        submissionOrder: nextOrder,
        companyName,
        country: COUNTRY_PROFILES[working.country].name,
        submittedAt: new Date().toISOString(),
        documentId: docId,
        synthetic: false,
      };

      const doc = await extractAndRedactDocument({
        id: docId,
        role: roleHint === "contract" ? "contract" : "bid",
        bidderId,
        filename: file.name,
        mimeType: file.type || "text/csv",
        buffer: file.buffer,
        synthetic: false,
      });

      const parsedSchedule = parseBidPriceScheduleCsv(
        csvText,
        bidderId,
        file.name,
        working.currency,
      );
      const mergedBidders = [...working.bidders, nextBidder];
      const mergedLines = [...working.priceLineItems, ...parsedSchedule.items];
      const priceEval = evaluatePriceSchedule(
        mergedLines,
        mergedBidders,
        working.currency,
      );

      working = {
        ...working,
        documents: [...working.documents, doc],
        bidders: mergedBidders,
        priceLineItems: priceEval.recomputedItems,
        arithmeticFindings: priceEval.findings,
        updatedAt: new Date().toISOString(),
      };

      fileAnalyses.push({
        filename: file.name,
        detectedKind: "bid_schedule_csv",
        pagesTotal: doc.pages.length,
        readablePages: doc.pages.filter((p) => p.readability === "Readable").length,
        unreadablePages: doc.pages.filter((p) => p.readability !== "Readable").length,
        redactedCount: Math.max(doc.redactedCount, parsedSchedule.redactedCount),
        priceLinesExtracted: parsedSchedule.items.length,
        requirementsExtracted: 0,
        referenceRowsImported: 0,
        deliveryRowsImported: 0,
        promptInjectionsDetected: 0,
      });
      continue;
    }

    // Document upload (PDF, DOCX, TXT, MD, or scanned image)
    const hasTenderAlready = working.documents.some((d) => d.role === "tender");
    const resolvedDocRole: "tender" | "bid" | "contract" =
      roleHint === "tender" || roleHint === "bid" || roleHint === "contract"
        ? roleHint
        : working.mode === "post-award" && working.documents.length === 0
          ? "contract"
          : /\b(tender|rfp|rfq|ifb|solicitation|specification)\b/i.test(lowerName) ||
              !hasTenderAlready
            ? "tender"
            : "bid";

    const docId = `doc_${Date.now().toString(36)}_${fIdx}`;
    let bidderId: string | undefined;
    const nextBidders = [...working.bidders];

    if (resolvedDocRole === "bid" || resolvedDocRole === "contract") {
      bidderId = `bid_${Date.now().toString(36)}_${fIdx}`;
      const nextOrder =
        nextBidders.reduce((max, b) => Math.max(max, b.submissionOrder), 0) + 1;
      nextBidders.push({
        id: bidderId,
        submissionOrder: nextOrder,
        companyName:
          file.companyName?.trim() ||
          file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " "),
        country: COUNTRY_PROFILES[working.country].name,
        submittedAt: new Date().toISOString(),
        documentId: docId,
        synthetic: false,
      });
    }

    const doc = await extractAndRedactDocument({
      id: docId,
      role: resolvedDocRole,
      bidderId,
      filename: file.name,
      mimeType: file.type || "application/octet-stream",
      buffer: file.buffer,
      synthetic: false,
    });

    const unreadableCount = doc.pages.filter((p) => p.readability !== "Readable").length;
    const readableCount = doc.pages.length - unreadableCount;
    const nextLimitations = [...working.limitations];
    if (unreadableCount > 0) {
      nextLimitations.push(
        `${doc.filename}: ${unreadableCount} of ${doc.pages.length} page(s) unreadable or low-confidence; flagged Unclear for human review.`,
      );
    }

    let extractedReqCount = 0;
    let nextReqs = [...working.requirements];
    if (resolvedDocRole === "tender" && !working.requirementsLocked) {
      const autoReqs = extractDeterministicTenderRequirements(doc);
      for (const req of autoReqs) {
        if (!nextReqs.some((r) => r.title === req.title)) {
          const numbered: Requirement = {
            ...req,
            code: `REQ-${String(nextReqs.length + 1).padStart(2, "0")}`,
          };
          nextReqs.push(numbered);
          newlyExtractedReqs.push(numbered);
          extractedReqCount += 1;
        }
      }
    }

    const extractedLines = bidderId
      ? extractLineItemsFromPages(doc.pages, bidderId, doc.filename, working.currency)
      : [];
    const mergedLines = [...working.priceLineItems, ...extractedLines];
    const priceEval = evaluatePriceSchedule(mergedLines, nextBidders, working.currency);

    let injectionsFound = 0;
    const nextInjections = [...working.promptInjections];
    if (bidderId) {
      const bidderObj = nextBidders.find((b) => b.id === bidderId);
      for (const p of doc.pages) {
        const inj = detectPromptInjection(p.text);
        if (inj.detected && inj.exactQuote) {
          injectionsFound += 1;
          nextInjections.push({
            id: `inj_${bidderId}_p${p.pageNumber}`,
            bidderId,
            companyName: bidderObj?.companyName ?? doc.filename,
            documentName: doc.filename,
            page: p.pageNumber,
            exactQuote: inj.exactQuote,
            label: "Document contains instructions to the evaluator",
          });
        }
      }
    }

    working = {
      ...working,
      documents: [...working.documents, doc],
      bidders: nextBidders,
      requirements: nextReqs,
      priceLineItems: priceEval.recomputedItems,
      arithmeticFindings: priceEval.findings,
      promptInjections: nextInjections,
      limitations: Array.from(new Set(nextLimitations)),
      updatedAt: new Date().toISOString(),
    };

    fileAnalyses.push({
      filename: file.name,
      detectedKind:
        resolvedDocRole === "tender"
          ? "tender_pdf"
          : resolvedDocRole === "contract"
            ? "contract_pdf"
            : "bid_pdf",
      pagesTotal: doc.pages.length,
      readablePages: readableCount,
      unreadablePages: unreadableCount,
      redactedCount: doc.redactedCount,
      priceLinesExtracted: extractedLines.length,
      requirementsExtracted: extractedReqCount,
      referenceRowsImported: 0,
      deliveryRowsImported: 0,
      promptInjectionsDetected: injectionsFound,
    });
  }

  // If requirements are already locked (Gate a), automatically re-run deterministic evaluation!
  if (working.requirementsLocked && working.bidders.length > 0) {
    const evalRes = runDeterministicComplianceEvaluation(working);
    working = {
      ...working,
      complianceCells: evalRes.cells,
      promptInjections: evalRes.promptInjections,
      clarifications: evalRes.clarifications,
      limitations: Array.from(new Set([...working.limitations, ...evalRes.limitations])),
      status: working.gates.finalise_report
        ? "Report ready"
        : evalRes.clarifications.length > 0
          ? "Awaiting approval"
          : "Evaluating",
    };
  }

  const finalPriceEval = evaluatePriceSchedule(
    working.priceLineItems,
    working.bidders,
    working.currency,
  );
  const comparisonRows = buildPriceComparisonTable({
    items: finalPriceEval.recomputedItems,
    bidders: working.bidders,
    referencePrices: working.referencePrices,
    pastAwards: working.supplierAwards,
    targetCurrency: working.currency,
  });

  const outlierAlerts = comparisonRows.flatMap((row) =>
    row.bidders
      .filter((b) => b.status === "Unusually high" || b.status === "Unusually low")
      .map((b) => ({
        itemName: row.itemName,
        companyName: b.companyName,
        submissionOrder: b.submissionOrder,
        unitPrice: b.unitPrice,
        median: row.median,
        currency: b.currency,
        status: b.status,
        note: b.note,
      })),
  );

  // Persist case and log audit trail
  const latestCases = loadStoredCases();
  const latestIdx = latestCases.findIndex((c) => c.id === working.id);
  if (latestIdx >= 0) {
    latestCases[latestIdx] = working;
  } else {
    latestCases.unshift(working);
  }
  saveStoredCases(latestCases);

  const log = await loadOrInitAuditLog();
  const nextLog = await appendAuditEntry(log, {
    actor: "Committee Officer",
    action: "batch_upload_analyze",
    caseId: working.id,
    inputs: {
      files: fileAnalyses.map((fa) => ({
        name: fa.filename,
        kind: fa.detectedKind,
      })),
    },
    outputs: {
      totalRedacted: fileAnalyses.reduce((s, f) => s + f.redactedCount, 0),
      requirementsExtracted: newlyExtractedReqs.length,
      arithmeticFindings: finalPriceEval.findings.length,
      outliersFlagged: outlierAlerts.length,
    },
  });
  saveAuditLog(nextLog);

  const met = working.complianceCells.filter((cl) => cl.status === "Met").length;
  const notMet = working.complianceCells.filter((cl) => cl.status === "Not met").length;
  const missing = working.complianceCells.filter((cl) => cl.status === "Missing").length;
  const unclear = working.complianceCells.filter((cl) => cl.status === "Unclear").length;

  const totalPriceLines = fileAnalyses.reduce((s, f) => s + f.priceLinesExtracted, 0);
  const totalRefRows = fileAnalyses.reduce((s, f) => s + f.referenceRowsImported, 0);
  const totalRedacted = fileAnalyses.reduce((s, f) => s + f.redactedCount, 0);

  const plainSummary = lintGeneratedText(
    `Analyzed ${fileAnalyses.length} file(s) into ${working.referenceNumber}: redacted ${totalRedacted} personal item(s), extracted ${newlyExtractedReqs.length} tender rule(s), checked ${totalPriceLines} price schedule line(s) (${finalPriceEval.findings.length} arithmetic mismatch(es)), imported ${totalRefRows} reference price row(s), and flagged ${outlierAlerts.length} MAD price outlier(s).`,
  ).sanitized;

  const nextStep = !working.requirementsLocked
    ? working.requirements.length > 0
      ? "Review the extracted requirements and lock Gate (a) to evaluate bidder documents against them."
      : "Upload a tender specification PDF/TXT or add rules manually, then lock Gate (a)."
    : working.bidders.length === 0
      ? "Requirements are locked. Upload bidder PDF or CSV files to run the compliance matrix."
      : "Inspect the Price Distribution Chart, review Clarifications (Gate b), and download the structured PDF report.";

  return {
    updatedCase: working,
    summary: {
      caseId: working.id,
      caseReference: working.referenceNumber,
      caseTitle: working.title,
      createdNewCase,
      filesAnalyzed: fileAnalyses,
      arithmeticFindings: finalPriceEval.findings,
      outlierAlerts,
      comparisonRows,
      extractedRequirements: newlyExtractedReqs,
      complianceSummary: {
        totalCells: working.complianceCells.length,
        met,
        notMet,
        missing,
        unclear,
      },
      plainSummary,
      nextStep,
    },
  };
}

export async function verifyStoredAuditLog(): Promise<{
  entries: AuditEntry[];
  result: AuditVerificationResult;
}> {
  const entries = await loadOrInitAuditLog();
  const result = await verifyAuditLog(entries);
  return { entries, result };
}

export async function updateCaseMetadata(
  caseId: string,
  patch: Partial<
    Pick<
      BidBoxCase,
      "title" | "referenceNumber" | "procuringEntity" | "procurementCategory" | "bidDeadline" | "committeeMembers"
    >
  >,
  actor = "Committee Officer",
): Promise<BidBoxCase> {
  const cases = loadStoredCases();
  const idx = cases.findIndex((c) => c.id === caseId);
  if (idx < 0) throw new Error("Case not found");
  const target = cases[idx]!;
  const updated: BidBoxCase = {
    ...target,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  cases[idx] = updated;
  saveStoredCases(cases);

  const log = await loadOrInitAuditLog();
  const nextLog = await appendAuditEntry(log, {
    actor,
    action: "update_case_metadata",
    caseId,
    inputs: { fields: Object.keys(patch) },
    outputs: { referenceNumber: updated.referenceNumber, procuringEntity: updated.procuringEntity },
  });
  saveAuditLog(nextLog);
  return updated;
}

export async function confirmOrAmendRequirement(input: {
  caseId: string;
  requirementId: string;
  confirmationStatus: RequirementConfirmationStatus;
  title?: string;
  structuredInterpretation?: string;
  actor?: string;
}): Promise<BidBoxCase> {
  const cases = loadStoredCases();
  const idx = cases.findIndex((c) => c.id === input.caseId);
  if (idx < 0) throw new Error("Case not found");
  const target = cases[idx]!;
  if (target.requirementsLocked) {
    throw new Error("Criteria are locked via Gate (a). Unlock first to amend.");
  }

  const nextReqs = target.requirements.map((req) => {
    if (req.id !== input.requirementId) return req;
    return {
      ...req,
      confirmationStatus: input.confirmationStatus,
      ...(input.title !== undefined ? { title: input.title.trim() || req.title } : {}),
      ...(input.structuredInterpretation !== undefined
        ? { structuredInterpretation: input.structuredInterpretation.trim() || undefined }
        : {}),
    };
  });

  const updated: BidBoxCase = {
    ...target,
    requirements: nextReqs,
    updatedAt: new Date().toISOString(),
  };
  cases[idx] = updated;
  saveStoredCases(cases);

  const log = await loadOrInitAuditLog();
  const nextLog = await appendAuditEntry(log, {
    actor: input.actor?.trim() || "Committee Officer",
    action: "criterion_review",
    caseId: input.caseId,
    inputs: { requirementId: input.requirementId, status: input.confirmationStatus },
    outputs: { confirmationStatus: input.confirmationStatus },
  });
  saveAuditLog(nextLog);
  return updated;
}

export async function addBidderToCase(input: {
  caseId: string;
  companyName: string;
  country?: string;
}): Promise<BidBoxCase> {
  const cases = loadStoredCases();
  const idx = cases.findIndex((c) => c.id === input.caseId);
  if (idx < 0) throw new Error("Case not found");
  const target = cases[idx]!;
  const cleanName = input.companyName.trim();
  if (!cleanName) throw new Error("Bidder name is required.");

  const nextOrder =
    target.bidders.reduce((max, b) => Math.max(max, b.submissionOrder), 0) + 1;
  const bidderId = `bid_${Date.now().toString(36)}_${nextOrder}`;
  const updated: BidBoxCase = {
    ...target,
    bidders: [
      ...target.bidders,
      {
        id: bidderId,
        submissionOrder: nextOrder,
        companyName: cleanName,
        country: input.country?.trim() || COUNTRY_PROFILES[target.country].name,
        submittedAt: new Date().toISOString(),
        documentId: "",
        synthetic: false,
      },
    ],
    updatedAt: new Date().toISOString(),
  };
  cases[idx] = updated;
  saveStoredCases(cases);

  const log = await loadOrInitAuditLog();
  const nextLog = await appendAuditEntry(log, {
    actor: "Committee Officer",
    action: "add_bidder",
    caseId: input.caseId,
    inputs: { companyName: cleanName, submissionOrder: nextOrder },
    outputs: { bidderId },
  });
  saveAuditLog(nextLog);
  return updated;
}

export async function assignDocumentToBidderAndClassify(input: {
  caseId: string;
  documentId: string;
  bidderId?: string;
  classification?: DocumentClassification;
}): Promise<BidBoxCase> {
  const cases = loadStoredCases();
  const idx = cases.findIndex((c) => c.id === input.caseId);
  if (idx < 0) throw new Error("Case not found");
  const target = cases[idx]!;

  const nextDocs = target.documents.map((d) => {
    if (d.id !== input.documentId) return d;
    return {
      ...d,
      ...(input.bidderId !== undefined ? { bidderId: input.bidderId || undefined } : {}),
      ...(input.classification !== undefined ? { classification: input.classification } : {}),
    };
  });

  const updated: BidBoxCase = {
    ...target,
    documents: nextDocs,
    updatedAt: new Date().toISOString(),
  };
  cases[idx] = updated;
  saveStoredCases(cases);

  const log = await loadOrInitAuditLog();
  const nextLog = await appendAuditEntry(log, {
    actor: "Committee Officer",
    action: "classify_assign_document",
    caseId: input.caseId,
    inputs: {
      documentId: input.documentId,
      bidderId: input.bidderId ?? null,
      classification: input.classification ?? null,
    },
    outputs: { updated: true },
  });
  saveAuditLog(nextLog);
  return updated;
}

export async function updateFindingReview(input: {
  caseId: string;
  cellId: string;
  reviewStatus: ReviewQueueStatus;
  status?: ComplianceStatus;
  assignedTo?: string;
  reviewerComment: string;
  actor: string;
}): Promise<BidBoxCase> {
  const cases = loadStoredCases();
  const idx = cases.findIndex((c) => c.id === input.caseId);
  if (idx < 0) throw new Error("Case not found");
  const target = cases[idx]!;
  const now = new Date().toISOString();
  const cleanComment = lintGeneratedText(input.reviewerComment).sanitized.trim();
  const actorName = input.actor.trim() || "Committee Reviewer";

  let statusChanged = false;
  const nextCells: ComplianceCell[] = target.complianceCells.map((cell) => {
    if (cell.id !== input.cellId) return cell;
    const nextComplianceStatus = input.status ?? cell.status;
    if (nextComplianceStatus !== cell.status) statusChanged = true;
    return {
      ...cell,
      status: nextComplianceStatus,
      method: "human_review",
      reviewStatus: input.reviewStatus,
      assignedTo: input.assignedTo?.trim() || cell.assignedTo,
      reviewerComment: cleanComment || cell.reviewerComment,
      humanNote: cleanComment || cell.humanNote || `Marked ${input.reviewStatus} by ${actorName}.`,
      reviewedAt: now,
      reviewedBy: actorName,
    };
  });

  const updated: BidBoxCase = {
    ...target,
    complianceCells: nextCells,
    approvalsNeedRefresh: target.approvalsNeedRefresh || (Boolean(target.gates.finalise_report) && statusChanged),
    updatedAt: now,
  };
  cases[idx] = updated;
  saveStoredCases(cases);

  const log = await loadOrInitAuditLog();
  const nextLog = await appendAuditEntry(log, {
    actor: actorName,
    action: "finding_review_decision",
    caseId: input.caseId,
    inputs: {
      cellId: input.cellId,
      reviewStatus: input.reviewStatus,
      complianceStatus: input.status ?? null,
      assignedTo: input.assignedTo ?? null,
    },
    outputs: {
      comment: cleanComment,
      approvalsNeedRefresh: Boolean(updated.approvalsNeedRefresh),
    },
  });
  saveAuditLog(nextLog);
  return updated;
}
