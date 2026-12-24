import type {
  BidBoxCase,
  BidDocument,
  CommitteeMember,
  ComplianceCell,
  DocumentClassification,
  DocumentProcessingStatus,
  Requirement,
  ReviewQueueStatus,
} from "./types";

export type WorkspaceTabId =
  | "overview"
  | "criteria"
  | "bidders"
  | "evaluation"
  | "review"
  | "approvals"
  | "report";

export type EvaluationGroupId =
  | "eligibility"
  | "pharma_tech"
  | "financial"
  | "dates"
  | "anomalies";

export interface WorkflowStageState {
  id:
    | "create"
    | "upload_tender"
    | "extract"
    | "confirm_criteria"
    | "add_bidders"
    | "upload_submissions"
    | "evaluate"
    | "review_findings"
    | "approvals"
    | "report";
  label: string;
  status: "done" | "active" | "pending";
  targetTab: WorkspaceTabId;
}

export interface NextActionGuide {
  title: string;
  description: string;
  buttonLabel: string;
  targetTab: WorkspaceTabId;
  tone: "primary" | "warn" | "ok";
}

export const DEFAULT_COMMITTEE_ROLES = [
  "Committee Chair",
  "Procurement Officer",
  "Pharmacist / Technical Reviewer",
  "Finance Officer",
  "Internal Auditor",
  "Committee Secretary",
] as const;

export const DEFAULT_COMMITTEE_MEMBERS: CommitteeMember[] = [
  {
    id: "cm_chair",
    name: "Dr. Selamawit Bekele",
    role: "Committee Chair",
    email: "chair@procurement.local",
    gateScope: ["lock_requirements", "approve_clarifications", "finalise_report"],
  },
  {
    id: "cm_pharm",
    name: "Daniel Tesfaye, RPh",
    role: "Pharmacist / Technical Reviewer",
    email: "technical@procurement.local",
    gateScope: ["lock_requirements", "approve_clarifications"],
  },
  {
    id: "cm_fin",
    name: "Meron Alemayehu",
    role: "Finance Officer",
    email: "finance@procurement.local",
    gateScope: ["finalise_report"],
  },
  {
    id: "cm_sec",
    name: "Samuel Girma",
    role: "Committee Secretary",
    email: "secretary@procurement.local",
    gateScope: ["approve_clarifications", "finalise_report"],
  },
];

export const DOCUMENT_CLASSIFICATIONS: DocumentClassification[] = [
  "Tender Notice",
  "Technical Specification",
  "License / GMP",
  "Financial Schedule",
  "Certificate",
  "Contract",
  "Other",
];

export const REVIEW_QUEUE_STATUSES: ReviewQueueStatus[] = [
  "Needs review",
  "Verified",
  "Disputed",
  "Clarification required",
  "Not applicable",
  "Resolved",
];

export function inferDocumentClassification(doc: BidDocument): DocumentClassification {
  if (doc.classification) return doc.classification;
  const lower = doc.filename.toLowerCase();
  if (doc.role === "tender") {
    return /spec|technical/.test(lower) ? "Technical Specification" : "Tender Notice";
  }
  if (doc.role === "contract") return "Contract";
  if (/gmp|license|licence|reg|permit|who/.test(lower)) return "License / GMP";
  if (/price|schedule|quote|boq|financial|csv/.test(lower)) return "Financial Schedule";
  if (/cert|coa|iso|expiry/.test(lower)) return "Certificate";
  return "Technical Specification";
}

export function deriveDocumentProcessingStatus(doc: BidDocument): DocumentProcessingStatus {
  if (doc.processingStatus) return doc.processingStatus;
  if (doc.pages.length === 0) return "Needs review";
  const unreadable = doc.pages.filter((p) => p.readability === "Unreadable").length;
  const lowConf = doc.pages.filter((p) => p.readability === "Low confidence").length;
  if (unreadable > 0) return "Unreadable";
  if (lowConf > 0) return "Low confidence";
  return "Processed";
}

export function getDisplayReviewStatus(cell: ComplianceCell): ReviewQueueStatus {
  if (cell.reviewStatus) return cell.reviewStatus;
  if (cell.method === "human_review") return "Verified";
  if (cell.status === "Unclear" || cell.status === "Missing" || cell.promptInjectionFlag) {
    return "Needs review";
  }
  if (cell.status === "Not met") return "Clarification required";
  return "Verified";
}

export function isCellOpenForReview(cell: ComplianceCell): boolean {
  const st = getDisplayReviewStatus(cell);
  return st === "Needs review" || st === "Disputed" || st === "Clarification required";
}

export function countReviewQueueItems(c: BidBoxCase): {
  openCells: number;
  needsReview: number;
  clarificationsNeeded: number;
  arithmeticItems: number;
  promptInjections: number;
  totalAttention: number;
} {
  let needsReview = 0;
  let clarificationsNeeded = 0;
  for (const cell of c.complianceCells) {
    const st = getDisplayReviewStatus(cell);
    if (st === "Needs review" || st === "Disputed") needsReview += 1;
    if (st === "Clarification required") clarificationsNeeded += 1;
  }
  const openCells = needsReview + clarificationsNeeded;
  const arithmeticItems = c.arithmeticFindings.length;
  const promptInjections = c.promptInjections.length;
  return {
    openCells,
    needsReview,
    clarificationsNeeded,
    arithmeticItems,
    promptInjections,
    totalAttention: openCells + arithmeticItems + promptInjections,
  };
}

export function computeTenderProgress(c: BidBoxCase): {
  stages: WorkflowStageState[];
  completedCount: number;
  totalCount: number;
  percent: number;
  currentStageLabel: string;
} {
  const hasTenderDoc = c.documents.some((d) => d.role === "tender" || d.role === "contract");
  const hasReqs = c.requirements.length > 0;
  const criteriaLocked = c.requirementsLocked;
  const hasBidders = c.bidders.length > 0;
  const hasBidderDocs = c.documents.some((d) => d.role === "bid" || d.role === "contract");
  const hasEvaluated =
    c.complianceCells.length > 0 || (c.mode === "post-award" && c.priceLineItems.length > 0);
  const reviewCounts = countReviewQueueItems(c);
  const findingsReviewed = hasEvaluated && reviewCounts.openCells === 0;
  const approvalsDone =
    Boolean(c.gates.lock_requirements) &&
    Boolean(c.gates.finalise_report) &&
    !c.approvalsNeedRefresh;
  const reportReady = Boolean(c.gates.finalise_report) && !c.approvalsNeedRefresh;

  const raw: Array<Omit<WorkflowStageState, "status"> & { done: boolean }> = [
    { id: "create", label: "Create", targetTab: "overview", done: true },
    { id: "upload_tender", label: "Upload tender", targetTab: "criteria", done: hasTenderDoc },
    { id: "extract", label: "Extract criteria", targetTab: "criteria", done: hasReqs },
    { id: "confirm_criteria", label: "Confirm & lock", targetTab: "criteria", done: criteriaLocked },
    { id: "add_bidders", label: "Add bidders", targetTab: "bidders", done: hasBidders },
    {
      id: "upload_submissions",
      label: "Upload files",
      targetTab: "bidders",
      done: hasBidders && hasBidderDocs,
    },
    { id: "evaluate", label: "Evaluate", targetTab: "evaluation", done: hasEvaluated },
    { id: "review_findings", label: "Review findings", targetTab: "review", done: findingsReviewed },
    { id: "approvals", label: "Approvals", targetTab: "approvals", done: approvalsDone },
    { id: "report", label: "Final report", targetTab: "report", done: reportReady },
  ];

  let foundFirstPending = false;
  const stages: WorkflowStageState[] = raw.map((item) => {
    if (item.done) {
      return { id: item.id, label: item.label, targetTab: item.targetTab, status: "done" };
    }
    if (!foundFirstPending) {
      foundFirstPending = true;
      return { id: item.id, label: item.label, targetTab: item.targetTab, status: "active" };
    }
    return { id: item.id, label: item.label, targetTab: item.targetTab, status: "pending" };
  });

  const completedCount = stages.filter((s) => s.status === "done").length;
  const activeStage = stages.find((s) => s.status === "active") ?? stages[stages.length - 1]!;
  return {
    stages,
    completedCount,
    totalCount: stages.length,
    percent: Math.round((completedCount / stages.length) * 100),
    currentStageLabel: completedCount === stages.length ? "Report ready" : activeStage.label,
  };
}

export function getNextRequiredAction(c: BidBoxCase): NextActionGuide {
  const hasTenderDoc = c.documents.some((d) => d.role === "tender" || d.role === "contract");
  const reviewCounts = countReviewQueueItems(c);

  if (c.approvalsNeedRefresh) {
    return {
      title: "Re-approval required after material changes",
      description:
        "Criteria or findings changed after a previous sign-off. Review affected decisions and record fresh committee approvals.",
      buttonLabel: "Open Approvals",
      targetTab: "approvals",
      tone: "warn",
    };
  }
  if (!hasTenderDoc) {
    return {
      title: "Upload the official tender document",
      description:
        "Start by uploading the tender notice or technical specification (PDF, DOCX, or TXT) so criteria can be extracted with page references.",
      buttonLabel: "Upload Tender Document",
      targetTab: "criteria",
      tone: "primary",
    };
  }
  if (c.requirements.length === 0) {
    return {
      title: "Extract evaluation criteria from the tender",
      description:
        "Pull verbatim requirements from the official tender document or add committee criteria with a recorded reason.",
      buttonLabel: "Go to Tender Criteria",
      targetTab: "criteria",
      tone: "primary",
    };
  }
  if (!c.requirementsLocked) {
    return {
      title: "Confirm and lock evaluation criteria",
      description:
        "Verify each extracted requirement against its tender page reference, then record Gate (a) lock before evaluating bidders.",
      buttonLabel: "Review & Lock Criteria",
      targetTab: "criteria",
      tone: "warn",
    };
  }
  if (c.bidders.length === 0) {
    return {
      title: "Add bidders and upload submissions",
      description:
        "Criteria are locked. Add each participating supplier and attach their technical, licensing, and financial documents.",
      buttonLabel: "Go to Bidders",
      targetTab: "bidders",
      tone: "primary",
    };
  }
  if (c.complianceCells.length === 0 && c.mode !== "post-award") {
    return {
      title: "Run deterministic evaluation checks",
      description:
        "Check all bidder documents against the locked criteria, verify dates and arithmetic, and extract page-cited evidence.",
      buttonLabel: "Open Evaluation",
      targetTab: "evaluation",
      tone: "primary",
    };
  }
  if (reviewCounts.openCells > 0) {
    return {
      title: `Review ${reviewCounts.openCells} finding${reviewCounts.openCells === 1 ? "" : "s"} requiring human judgment`,
      description:
        "Confirm, dispute, or request clarification for ambiguous, missing, or flagged items with verbatim evidence side by side.",
      buttonLabel: "Open Review Queue",
      targetTab: "review",
      tone: "warn",
    };
  }
  if (!c.gates.finalise_report) {
    return {
      title: "Complete committee sign-off gates",
      description:
        "Record named-person approvals for clarifications and final report sign-off before exporting the audit-ready pack.",
      buttonLabel: "Open Approvals",
      targetTab: "approvals",
      tone: "primary",
    };
  }
  return {
    title: "Evaluation pack ready for export",
    description:
      "All workflow stages and committee sign-offs are recorded. Download the print-ready PDF or Markdown report.",
    buttonLabel: "Open Final Report",
    targetTab: "report",
    tone: "ok",
  };
}

export function checkBidderCompleteness(
  c: BidBoxCase,
  bidderId: string,
): {
  docs: BidDocument[];
  docCount: number;
  readablePages: number;
  unreadablePages: number;
  lowConfidencePages: number;
  hasPriceLines: boolean;
  hasLicenseDoc: boolean;
  completenessLabel: "Complete" | "Partial" | "No files";
  missingNotes: string[];
} {
  const docs = c.documents.filter((d) => d.bidderId === bidderId);
  const allPages = docs.flatMap((d) => d.pages);
  const readablePages = allPages.filter((p) => p.readability === "Readable").length;
  const unreadablePages = allPages.filter((p) => p.readability === "Unreadable").length;
  const lowConfidencePages = allPages.filter((p) => p.readability === "Low confidence").length;
  const hasPriceLines = c.priceLineItems.some((item) => item.bidderId === bidderId);
  const hasLicenseDoc = docs.some((d) => {
    const cls = inferDocumentClassification(d);
    return cls === "License / GMP" || cls === "Certificate";
  });

  const missingNotes: string[] = [];
  if (docs.length === 0) missingNotes.push("No submission files uploaded");
  if (docs.length > 0 && !hasPriceLines && c.mode === "tender-evaluation") {
    missingNotes.push("No structured price schedule lines detected");
  }
  if (unreadablePages > 0) {
    missingNotes.push(`${unreadablePages} unreadable page(s) require manual check`);
  }
  if (lowConfidencePages > 0) {
    missingNotes.push(`${lowConfidencePages} low-confidence page(s)`);
  }

  let completenessLabel: "Complete" | "Partial" | "No files" = "Complete";
  if (docs.length === 0) {
    completenessLabel = "No files";
  } else if (unreadablePages > 0 || (!hasPriceLines && c.mode === "tender-evaluation")) {
    completenessLabel = "Partial";
  }

  return {
    docs,
    docCount: docs.length,
    readablePages,
    unreadablePages,
    lowConfidencePages,
    hasPriceLines,
    hasLicenseDoc,
    completenessLabel,
    missingNotes,
  };
}

export function groupRequirementToEvaluationTab(req: Requirement): EvaluationGroupId {
  if (req.checkType === "date_before_deadline") return "dates";
  if (req.category === "Financial / Pricing") return "financial";
  if (req.category === "Registration" || req.category === "Administrative") {
    return "eligibility";
  }
  return "pharma_tech";
}

export function caseAwaitingApproval(c: BidBoxCase): boolean {
  if (c.approvalsNeedRefresh) return true;
  if (c.requirements.length > 0 && !c.requirementsLocked) return true;
  if (c.clarifications.length > 0 && !c.gates.approve_clarifications) return true;
  if (c.complianceCells.length > 0 && !c.gates.finalise_report) return true;
  return false;
}

export function caseNeedsAttention(c: BidBoxCase): boolean {
  if (c.approvalsNeedRefresh) return true;
  const counts = countReviewQueueItems(c);
  return counts.totalAttention > 0 || !c.requirementsLocked;
}

export function getRequirementConfidence(req: Requirement): "High" | "Medium" | "Low" {
  if (req.confidence) return req.confidence;
  if (req.addedByCommittee) return "High";
  if (req.verifiedQuote && req.exactQuote.length >= 24) return "High";
  if (req.verifiedQuote) return "Medium";
  return "Low";
}
