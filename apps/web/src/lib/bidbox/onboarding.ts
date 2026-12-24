import type { BidBoxCase } from "./types";
import type { WorkspaceTabId } from "./workflow";

export const ONBOARDING_STORAGE_KEY = "bidbox_onboarding_v1";
export const ONBOARDING_EVENT = "bidbox:onboarding-change";
export const TOUR_TAB_EVENT = "bidbox:tour-navigate-tab";

export const SAMPLE_CASE_ID = "case-et-med-2026-041";

export interface OnboardingState {
  hasSeenWelcome: boolean;
  welcomeSkipped: boolean;
  tourActive: boolean;
  tourPaused: boolean;
  tourStepIndex: number;
  completedTourSteps: string[];
  tourCompleted: boolean;
  guideOpen: boolean;
  completedWalkthroughIds: string[];
}

export const DEFAULT_ONBOARDING_STATE: OnboardingState = {
  hasSeenWelcome: false,
  welcomeSkipped: false,
  tourActive: false,
  tourPaused: false,
  tourStepIndex: 0,
  completedTourSteps: [],
  tourCompleted: false,
  guideOpen: false,
  completedWalkthroughIds: [],
};

export interface TourStep {
  id: string;
  title: string;
  description: string;
  actionTip: string;
  route: string;
  tab?: WorkspaceTabId;
  selector: string;
  preferredPlacement?: "bottom" | "top" | "left" | "right";
}

export const TOUR_STEPS: TourStep[] = [
  {
    id: "main-nav",
    title: "Main navigation",
    description:
      "BidBox stays organized into four sections: Tender Reviews (your main work), Reports (exports), Committee & Access (roles and sign-offs), and Settings.",
    actionTip: "Use Help on the right anytime to reopen this guide or check status definitions.",
    route: "/app/cases",
    selector: '[data-tour="main-nav"]',
    preferredPlacement: "bottom",
  },
  {
    id: "new-tender",
    title: "Start a new tender review",
    description:
      "Create a review file with the tender title, reference number, procuring entity, currency, deadline, and optional tender document upload.",
    actionTip: "You can also explore the pre-loaded synthetic sample tender before uploading real files.",
    route: "/app/cases",
    selector: '[data-tour="new-tender-btn"]',
    preferredPlacement: "bottom",
  },
  {
    id: "tender-list",
    title: "Track tender reviews and pending items",
    description:
      "Filter between all reviews, items awaiting your attention, and tenders awaiting committee approval. Each row shows the current stage and deadline.",
    actionTip: "Click Open on any tender to enter its 7-tab evaluation workspace.",
    route: "/app/cases",
    selector: '[data-tour="tender-list"]',
    preferredPlacement: "top",
  },
  {
    id: "ws-tabs",
    title: "Seven-step tender workspace",
    description:
      "Every tender follows the same calm sequence from left to right: Overview, Tender Criteria, Bidders, Evaluation, Review Queue, Approvals, and Final Report.",
    actionTip: "Number badges highlight open review items or approvals that need attention.",
    route: `/app/cases/${SAMPLE_CASE_ID}`,
    tab: "overview",
    selector: '[data-tour="ws-tabs"]',
    preferredPlacement: "bottom",
  },
  {
    id: "ws-overview",
    title: "Overview & Next Action",
    description:
      "This banner always tells your committee the single next step required, paired with a 10-stage progress tracker and any active blockers.",
    actionTip: "Click any stage tile below to jump straight to that section.",
    route: `/app/cases/${SAMPLE_CASE_ID}`,
    tab: "overview",
    selector: '[data-tour="ws-next-action"]',
    preferredPlacement: "bottom",
  },
  {
    id: "ws-criteria",
    title: "Upload tender documents & lock criteria",
    description:
      "Upload the official tender notice or technical specification. Check every extracted requirement against its page quote, confirm or edit wording, and lock the baseline (Gate a).",
    actionTip: "Evaluation stays locked until a named officer confirms and locks the criteria.",
    route: `/app/cases/${SAMPLE_CASE_ID}`,
    tab: "criteria",
    selector: '[data-tour="ws-criteria-upload"]',
    preferredPlacement: "bottom",
  },
  {
    id: "ws-bidders",
    title: "Manage bidders & submission files",
    description:
      "Add participating suppliers and upload their PDF, DOCX, TXT, or CSV files. Classify each file and verify readability and PII redaction.",
    actionTip: "Document completeness is tracked separately from compliance — missing files are never auto-rejected.",
    route: `/app/cases/${SAMPLE_CASE_ID}`,
    tab: "bidders",
    selector: '[data-tour="ws-bidders"]',
    preferredPlacement: "top",
  },
  {
    id: "ws-evaluation",
    title: "Deterministic evaluation results",
    description:
      "Run checks grouped by Eligibility, Pharma & Technical, Financial Verification, Certificates & Dates, and Pricing Anomalies. All arithmetic and date checks run in deterministic code.",
    actionTip: "Click any result cell to open the side-by-side evidence viewer. AI never decides compliance alone.",
    route: `/app/cases/${SAMPLE_CASE_ID}`,
    tab: "evaluation",
    selector: '[data-tour="ws-evaluation"]',
    preferredPlacement: "top",
  },
  {
    id: "ws-review",
    title: "Human evidence review queue",
    description:
      "Ambiguous, missing, or disputed findings collect here. Click Inspect on any row to compare the official tender clause and highlighted bidder excerpt side by side.",
    actionTip: "Draft clarification requests here (export only — BidBox does not send emails automatically).",
    route: `/app/cases/${SAMPLE_CASE_ID}`,
    tab: "review",
    selector: '[data-tour="ws-review"]',
    preferredPlacement: "top",
  },
  {
    id: "ws-approvals",
    title: "Named-person committee approvals",
    description:
      "Three governance gates record who approved criteria, clarification drafts, and the final report — with timestamps, roles, comments, and exact version references.",
    actionTip: "Material edits after sign-off trigger a re-approval warning automatically.",
    route: `/app/cases/${SAMPLE_CASE_ID}`,
    tab: "approvals",
    selector: '[data-tour="ws-approvals"]',
    preferredPlacement: "top",
  },
  {
    id: "ws-report",
    title: "Audit-ready final report",
    description:
      "Print or export a neutral PDF and Markdown report summarizing criteria, bidder findings, financial checks, reviewer explanations, approvals, and the SHA-256 audit chain digest.",
    actionTip: "BidBox supports human decision-making and never ranks bidders or recommends a winner.",
    route: `/app/cases/${SAMPLE_CASE_ID}`,
    tab: "report",
    selector: '[data-tour="ws-report"]',
    preferredPlacement: "bottom",
  },
];

export interface WalkthroughStep {
  id: string;
  title: string;
  summary: string;
  whatToDo: string;
  targetRoute: string;
  tab?: WorkspaceTabId;
}

export const WORKFLOW_SUMMARY_STEPS = [
  "Create Tender Review",
  "Upload Documents",
  "Confirm Criteria",
  "Add Bidders",
  "Evaluate",
  "Review Findings",
  "Approvals",
  "Generate Report",
] as const;

export const FIRST_TENDER_WALKTHROUGH: WalkthroughStep[] = [
  {
    id: "create-tender",
    title: "1. Create your first tender review",
    summary: "Set up the basic record for the tender or post-award contract.",
    whatToDo:
      "Click New Tender Review on Tender Reviews. Enter the title, reference number, procuring entity, country currency, and submission deadline.",
    targetRoute: "/app/cases",
  },
  {
    id: "upload-tender",
    title: "2. Upload official tender documents",
    summary: "Provide the authoritative source rules before looking at any bids.",
    whatToDo:
      "Open Tender Criteria and upload the official tender notice or technical specification (PDF, DOCX, or TXT). BidBox redacts personal contact details automatically.",
    targetRoute: `/app/cases/${SAMPLE_CASE_ID}`,
    tab: "criteria",
  },
  {
    id: "confirm-criteria",
    title: "3. Check, confirm & lock criteria",
    summary: "Ensure every rule matches the published tender verbatim.",
    whatToDo:
      "Review each extracted requirement against its page quote. Confirm or edit interpretations, add any missing committee criteria with a recorded reason, then lock Gate (a).",
    targetRoute: `/app/cases/${SAMPLE_CASE_ID}`,
    tab: "criteria",
  },
  {
    id: "add-bidders",
    title: "4. Add bidders & upload submissions",
    summary: "Organize participating suppliers and classify every document.",
    whatToDo:
      "Open Bidders to add suppliers and upload their technical, licensing/GMP, certificate, and financial CSV/PDF files. Completeness flags help spot missing files early.",
    targetRoute: `/app/cases/${SAMPLE_CASE_ID}`,
    tab: "bidders",
  },
  {
    id: "run-evaluation",
    title: "5. Run evaluation checks",
    summary: "Verify documents, dates, arithmetic, and unit price outliers.",
    whatToDo:
      "Open Evaluation and click Run Evaluation. Arithmetic and date checks run in deterministic code. Any optional AI-assisted readings still require human verification.",
    targetRoute: `/app/cases/${SAMPLE_CASE_ID}`,
    tab: "evaluation",
  },
  {
    id: "review-findings",
    title: "6. Review findings & verify evidence",
    summary: "Make human decisions using exact verbatim document quotes.",
    whatToDo:
      "Open Review Queue, click Inspect on flagged rows, compare the tender clause and bidder excerpt side by side, assign a reviewer, and record a status and comment.",
    targetRoute: `/app/cases/${SAMPLE_CASE_ID}`,
    tab: "review",
  },
  {
    id: "committee-approvals",
    title: "7. Record committee approvals",
    summary: "Capture named-person accountability across three gates.",
    whatToDo:
      "Open Approvals to sign off on locked criteria, clarification drafts (export-only, not emailed), and final report readiness with your name and committee role.",
    targetRoute: `/app/cases/${SAMPLE_CASE_ID}`,
    tab: "approvals",
  },
  {
    id: "generate-report",
    title: "8. Generate the final report",
    summary: "Export a neutral, audit-ready evaluation pack for the committee.",
    whatToDo:
      "Open Final Report (or Reports in the top nav) to print or download PDF and Markdown copies. BidBox never ranks bidders or recommends a winning award.",
    targetRoute: `/app/cases/${SAMPLE_CASE_ID}`,
    tab: "report",
  },
];

export const STATUS_EXPLANATIONS: Record<string, string> = {
  "Needs review":
    "An automated check was ambiguous, unreadable, or flagged. A committee member must inspect the original document before deciding.",
  Verified:
    "The finding and its supporting document quote have been checked and confirmed by a reviewer or clear verbatim match.",
  Disputed:
    "A reviewer disagreed with an automated check or flagged conflicting evidence requiring committee discussion.",
  "Clarification required":
    "Information appears missing, expired, or inconsistent. Draft a written question for the bidder instead of auto-rejecting.",
  "Not applicable":
    "This criterion does not apply to this specific bidder submission or contract lot.",
  Resolved:
    "The issue or question has been addressed with a recorded explanation and no longer blocks approval.",
  Met: "Supporting verbatim evidence matching the locked tender requirement was found.",
  "Not met": "Evidence shows the submission did not satisfy the stated tender threshold or deadline.",
  Missing: "No matching document or clause was detected. Never auto-reject — review manually or request clarification.",
  Unclear: "Page text was low-confidence, scanned, or ambiguous and needs human inspection.",
  Complete: "Expected submission files were uploaded and parsed cleanly. Separate from whether the bid passes compliance.",
  Partial: "Some files are missing, unreadable, or lack structured price schedule lines. Separate from compliance.",
  "No files": "The bidder is registered, but no submission files have been uploaded yet.",
  "Lock criteria": "Gate (a): A named officer confirms the tender criteria baseline before any bidder is evaluated.",
  "Re-approval required": "Criteria or evaluation findings changed after an earlier sign-off. Fresh committee approval is needed.",
};

export function loadOnboardingState(): OnboardingState {
  if (typeof window === "undefined") return DEFAULT_ONBOARDING_STATE;
  try {
    const raw = localStorage.getItem(ONBOARDING_STORAGE_KEY);
    if (!raw) return DEFAULT_ONBOARDING_STATE;
    const parsed = JSON.parse(raw) as Partial<OnboardingState>;
    return {
      hasSeenWelcome: Boolean(parsed.hasSeenWelcome),
      welcomeSkipped: Boolean(parsed.welcomeSkipped),
      tourActive: Boolean(parsed.tourActive),
      tourPaused: Boolean(parsed.tourPaused),
      tourStepIndex:
        typeof parsed.tourStepIndex === "number" && parsed.tourStepIndex >= 0
          ? Math.min(parsed.tourStepIndex, TOUR_STEPS.length - 1)
          : 0,
      completedTourSteps: Array.isArray(parsed.completedTourSteps)
        ? parsed.completedTourSteps
        : [],
      tourCompleted: Boolean(parsed.tourCompleted),
      guideOpen: Boolean(parsed.guideOpen),
      completedWalkthroughIds: Array.isArray(parsed.completedWalkthroughIds)
        ? parsed.completedWalkthroughIds
        : [],
    };
  } catch {
    return DEFAULT_ONBOARDING_STATE;
  }
}

export function saveOnboardingState(next: OnboardingState): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(ONBOARDING_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(ONBOARDING_EVENT, { detail: next }));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Computes which walkthrough steps appear completed based on real stored tenders
 * (merged gently with steps the user checked off manually).
 */
export function inferWalkthroughCompletion(cases: BidBoxCase[]): Set<string> {
  const done = new Set<string>();
  const nonSynthetic = cases.filter((c) => !c.synthetic);
  if (nonSynthetic.length === 0) return done;
  done.add("create-tender");

  if (nonSynthetic.some((c) => c.documents.some((d) => d.role === "tender" || d.role === "contract"))) {
    done.add("upload-tender");
  }
  if (nonSynthetic.some((c) => c.requirementsLocked)) {
    done.add("confirm-criteria");
  }
  if (nonSynthetic.some((c) => c.bidders.length > 0 && c.documents.some((d) => d.role === "bid" || d.role === "contract"))) {
    done.add("add-bidders");
  }
  if (nonSynthetic.some((c) => c.complianceCells.length > 0)) {
    done.add("run-evaluation");
  }
  if (nonSynthetic.some((c) => c.complianceCells.some((cl) => Boolean(cl.reviewedAt || cl.reviewerComment)))) {
    done.add("review-findings");
  }
  if (nonSynthetic.some((c) => Boolean(c.gates.lock_requirements && c.gates.finalise_report))) {
    done.add("committee-approvals");
  }
  if (nonSynthetic.some((c) => Boolean(c.gates.finalise_report) && !c.approvalsNeedRefresh)) {
    done.add("generate-report");
  }
  return done;
}
