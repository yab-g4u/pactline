export type CaseMode = "tender-evaluation" | "post-award";

export type CountryCode = "ET" | "KE" | "CUSTOM";

export type CaseStatus =
  | "Setup"
  | "Requirements locked"
  | "Evaluating"
  | "Awaiting approval"
  | "Report ready";

export type ComplianceStatus = "Met" | "Not met" | "Missing" | "Unclear";

export type PageReadability = "Readable" | "Low confidence" | "Unreadable";

export type RequirementCategory =
  | "Registration"
  | "Quality / GMP"
  | "Delivery"
  | "Financial / Pricing"
  | "Administrative"
  | "Custom";

export type RequirementCheckType =
  | "document_present"
  | "date_before_deadline"
  | "numeric_min"
  | "text_match";

export interface CountryProfile {
  code: CountryCode;
  name: string;
  currency: string;
  authority: string;
  regulatorAcronym: string;
  notes: string;
}

export interface ExtractedPage {
  pageNumber: number;
  text: string;
  readability: PageReadability;
  charCount: number;
  imageCount?: number;
  note?: string;
}

export type DocumentClassification =
  | "Tender Notice"
  | "Technical Specification"
  | "License / GMP"
  | "Financial Schedule"
  | "Certificate"
  | "Contract"
  | "Other";

export type DocumentProcessingStatus =
  | "Processed"
  | "Needs review"
  | "Low confidence"
  | "Unreadable";

export type ReviewQueueStatus =
  | "Needs review"
  | "Verified"
  | "Disputed"
  | "Clarification required"
  | "Not applicable"
  | "Resolved";

export type RequirementConfirmationStatus =
  | "Pending"
  | "Confirmed"
  | "Amended"
  | "Rejected";

export interface CommitteeMember {
  id: string;
  name: string;
  role: string;
  email?: string;
  gateScope: GateKind[];
}

export interface BidDocument {
  id: string;
  role: "tender" | "bid" | "contract";
  bidderId?: string;
  filename: string;
  mimeType: string;
  uploadedAt: string;
  redactedCount: number;
  redactionSummary: {
    emails: number;
    phones: number;
    ids: number;
    names: number;
  };
  pages: ExtractedPage[];
  synthetic?: boolean;
  classification?: DocumentClassification;
  processingStatus?: DocumentProcessingStatus;
}

export interface BidderSubmission {
  id: string;
  submissionOrder: number;
  companyName: string;
  country: string;
  submittedAt: string;
  documentId: string;
  synthetic?: boolean;
}

export interface Requirement {
  id: string;
  code: string;
  title: string;
  category: RequirementCategory;
  checkType: RequirementCheckType;
  keywordHint?: string;
  thresholdValue?: string;
  documentName: string;
  page: number;
  exactQuote: string;
  verifiedQuote: boolean;
  addedByCommittee?: boolean;
  addedReason?: string;
  confirmationStatus?: RequirementConfirmationStatus;
  confidence?: "High" | "Medium" | "Low";
  structuredInterpretation?: string;
}

export type GateKind =
  | "lock_requirements"
  | "approve_clarifications"
  | "finalise_report";

export interface GateSignOff {
  gate: GateKind;
  name: string;
  role: string;
  decision: "Approved" | "Held";
  reason: string;
  timestamp: string;
  evaluationVersion?: number;
  criteriaVersion?: number;
  scope?: string;
  comments?: string;
}

export interface FindingEvidence {
  documentName: string;
  page: number;
  exactQuote: string;
  verifiedOnPage: boolean;
}

export interface ComplianceCell {
  id: string;
  requirementId: string;
  bidderId: string;
  status: ComplianceStatus;
  method: "deterministic" | "ai_verified" | "human_review";
  summary: string;
  evidence: FindingEvidence | null;
  promptInjectionFlag?: {
    documentName: string;
    page: number;
    exactQuote: string;
    message: string;
  } | null;
  humanNote?: string;
  reviewStatus?: ReviewQueueStatus;
  assignedTo?: string;
  reviewerComment?: string;
  reviewedAt?: string;
  reviewedBy?: string;
}

export interface PriceLineItem {
  id: string;
  bidderId: string;
  itemCode: string;
  itemName: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  statedTotal: number;
  currency: string;
  computedTotal: number;
  mismatchAmount: number;
  hasMismatch: boolean;
  documentName: string;
  page: number;
  exactQuote: string;
}

export interface ReferencePriceRecord {
  id: string;
  itemCode: string;
  itemName: string;
  unit: string;
  unitPrice: number;
  currency: string;
  source: string;
  date: string;
  synthetic?: boolean;
}

export interface BidderPriceComparisonCell {
  bidderId: string;
  submissionOrder: number;
  companyName: string;
  unitPrice: number;
  currency: string;
  status: "Normal" | "Unusually high" | "Unusually low" | "Not enough comparisons";
  note: string;
}

export interface PriceComparisonRow {
  itemCode: string;
  itemName: string;
  unit: string;
  currency: string;
  median: number | null;
  mad: number | null;
  comparisonCount: number;
  comparisonNote: string;
  bidders: BidderPriceComparisonCell[];
}

export interface ArithmeticFinding {
  id: string;
  bidderId: string;
  companyName: string;
  submissionOrder: number;
  kind: "line_mismatch" | "mixed_currency" | "total_mismatch";
  itemName: string;
  statedAmount: number;
  computedAmount: number;
  currency: string;
  proposedCorrection: string;
  evidence: FindingEvidence;
}

export interface SupplierAwardRecord {
  id: string;
  companyName: string;
  contractRef: string;
  country: CountryCode;
  itemName: string;
  unit: string;
  unitPrice: number;
  currency: string;
  awardedDate: string;
  synthetic?: boolean;
}

export interface DeliveryRecord {
  id: string;
  companyName: string;
  contractRef: string;
  itemName: string;
  expectedDate: string;
  deliveredDate: string;
  qtyOrdered: number;
  qtyDelivered: number;
  note: string;
  synthetic?: boolean;
}

export interface ClarificationDraft {
  id: string;
  bidderId: string;
  companyName: string;
  submissionOrder: number;
  requirementCode: string;
  question: string;
  citedDocument: string;
  citedPage: number;
  citedQuote: string;
  verifiedQuote: boolean;
  status: "Draft" | "Approved (Not sent)" | "Exported";
}

export interface AuditEntry {
  seq: number;
  timestamp: string;
  actor: string;
  action: string;
  caseId?: string;
  inputs: unknown;
  outputs: unknown;
  prevHash: string;
  hash: string;
}

export interface AuditVerificationResult {
  valid: boolean;
  statusLabel: "Verified" | string;
  entryCount: number;
  tamperedSeq?: number;
  reason?: string;
  rootHash: string;
}

export interface AiRunTelemetry {
  id: string;
  timestamp: string;
  task:
    | "extract_requirements"
    | "classify_document"
    | "match_compliance"
    | "draft_clarifications"
    | "explain_finding"
    | "procurement_search_brief";
  model: string;
  provider?: "gemini" | "groq";
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
  findingsKept: number;
  findingsDiscardedUnverified: number;
  promptInjectionsFlagged: number;
}

export interface ExplainableFactor {
  label: string;
  observation: string;
  citation?: string;
}

export interface ExplainableBrief {
  id: string;
  createdAt: string;
  provider: "groq" | "deterministic";
  model: string;
  subject: string;
  question: string;
  plainSummary: string;
  factors: ExplainableFactor[];
  committeeNextStep: string;
  citationsUsed: string[];
}

export interface SearxngSearchResult {
  title: string;
  url: string;
  snippet: string;
  engine: string;
  publishedDate?: string;
}

export interface PromptInjectionAlert {
  id: string;
  bidderId: string;
  companyName: string;
  documentName: string;
  page: number;
  exactQuote: string;
  label: "Document contains instructions to the evaluator";
}

export interface TokenPricingConfig {
  inputUsdPerMillion: number;
  outputUsdPerMillion: number;
}

export interface BidBoxCase {
  id: string;
  referenceNumber: string;
  title: string;
  mode: CaseMode;
  country: CountryCode;
  currency: string;
  bidDeadline: string; // YYYY-MM-DD
  status: CaseStatus;
  synthetic: boolean;
  createdAt: string;
  updatedAt: string;
  documents: BidDocument[];
  bidders: BidderSubmission[];
  requirements: Requirement[];
  requirementsLocked: boolean;
  gates: Partial<Record<GateKind, GateSignOff>>;
  complianceCells: ComplianceCell[];
  priceLineItems: PriceLineItem[];
  arithmeticFindings: ArithmeticFinding[];
  referencePrices: ReferencePriceRecord[];
  supplierAwards: SupplierAwardRecord[];
  deliveryRecords: DeliveryRecord[];
  clarifications: ClarificationDraft[];
  promptInjections: PromptInjectionAlert[];
  aiRuns: AiRunTelemetry[];
  explainableBriefs?: ExplainableBrief[];
  pinnedSearchFindings?: Array<{
    id: string;
    query: string;
    title: string;
    url: string;
    snippet: string;
    pinnedAt: string;
  }>;
  limitations: string[];
  reportFinalisedAt?: string;
  procuringEntity?: string;
  procurementCategory?: string;
  committeeMembers?: CommitteeMember[];
  criteriaVersion?: number;
  evaluationVersion?: number;
  evaluationHistory?: Array<{
    version: number;
    at: string;
    reason: string;
    actor: string;
  }>;
  approvalsNeedRefresh?: boolean;
  contractSummary?: {
    contractorName: string;
    contractRef: string;
    awardedDate: string;
    contractValue: number;
    currency: string;
    notes: string;
  };
}
