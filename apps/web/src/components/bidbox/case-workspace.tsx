"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  FileBarChart2,
  FileCheck2,
  LayoutList,
  MessageSquareWarning,
  ShieldCheck,
  Users,
} from "lucide-react";
import { loadStoredCases, verifyStoredAuditLog } from "@/lib/bidbox/client-store";
import { COUNTRY_PROFILES } from "@/lib/bidbox/seed-data";
import type { AuditEntry, BidBoxCase, ComplianceCell } from "@/lib/bidbox/types";
import {
  computeTenderProgress,
  countReviewQueueItems,
  type WorkspaceTabId,
} from "@/lib/bidbox/workflow";
import { TOUR_TAB_EVENT } from "@/lib/bidbox/onboarding";
import { CaseApprovalsTab } from "./case-tab-approvals";
import { CaseBiddersTab } from "./case-tab-bidders";
import { CaseCriteriaTab } from "./case-tab-criteria";
import { CaseEvaluationTab } from "./case-tab-evaluation";
import { CaseOverviewTab } from "./case-tab-overview";
import { CaseReportTab } from "./case-tab-report";
import { CaseReviewQueueTab } from "./case-tab-review-queue";
import { EvidenceDrawer } from "./evidence-drawer";

const WORKSPACE_TABS: Array<{
  id: WorkspaceTabId;
  label: string;
  icon: React.ReactNode;
}> = [
  { id: "overview", label: "Overview", icon: <LayoutList size={14} /> },
  { id: "criteria", label: "Tender Criteria", icon: <FileCheck2 size={14} /> },
  { id: "bidders", label: "Bidders", icon: <Users size={14} /> },
  { id: "evaluation", label: "Evaluation", icon: <ClipboardCheck size={14} /> },
  { id: "review", label: "Review Queue", icon: <MessageSquareWarning size={14} /> },
  { id: "approvals", label: "Approvals", icon: <ShieldCheck size={14} /> },
  { id: "report", label: "Final Report", icon: <FileBarChart2 size={14} /> },
];

export function CaseWorkspaceClient({
  caseId,
  geminiConfigured,
  groqConfigured,
  searxngConfigured,
  backendConfigured,
}: {
  caseId: string;
  geminiConfigured: boolean;
  groqConfigured: boolean;
  searxngConfigured: boolean;
  backendConfigured: boolean;
}) {
  const [c, setC] = useState<BidBoxCase | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [activeTab, setActiveTab] = useState<WorkspaceTabId>("overview");
  const [activeEvidenceCellId, setActiveEvidenceCellId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [caseAudit, setCaseAudit] = useState<AuditEntry[]>([]);

  useEffect(() => {
    const all = loadStoredCases();
    const found = all.find((item) => item.id === caseId) ?? null;
    setC(found);
    setLoaded(true);
  }, [caseId]);

  useEffect(() => {
    verifyStoredAuditLog().then(({ entries }) => {
      setCaseAudit(entries.filter((e) => !e.caseId || e.caseId === caseId));
    });
  }, [caseId, c?.updatedAt]);

  useEffect(() => {
    const onTourTab = (e: Event) => {
      const tab = (e as CustomEvent<{ tab?: WorkspaceTabId }>).detail?.tab;
      if (tab && WORKSPACE_TABS.some((t) => t.id === tab)) {
        setActiveTab(tab);
      }
    };
    window.addEventListener(TOUR_TAB_EVENT, onTourTab);
    return () => window.removeEventListener(TOUR_TAB_EVENT, onTourTab);
  }, []);

  function handleCaseUpdated(next: BidBoxCase, msg?: string) {
    setC(next);
    if (msg) setNotice(msg);
  }

  function handleOpenEvidence(cell: ComplianceCell) {
    setActiveEvidenceCellId(cell.id);
  }

  if (!loaded) {
    return (
      <div style={{ padding: "32px 0", color: "var(--pa-mute)", fontFamily: "var(--pa-mono)", fontSize: 12.5 }}>
        Loading tender review workspace…
      </div>
    );
  }

  if (!c) {
    return (
      <div className="pa-empty-state">
        <span className="pa-kicker">Not Found</span>
        <h1 style={{ fontSize: 22, fontWeight: 500 }}>Tender review {caseId} was not found.</h1>
        <Link href="/app/cases" className="pa-btn primary">
          Back to Tender Reviews
        </Link>
      </div>
    );
  }

  const profile = COUNTRY_PROFILES[c.country];
  const progress = computeTenderProgress(c);
  const queue = countReviewQueueItems(c);
  const activeEvidenceCell = activeEvidenceCellId
    ? c.complianceCells.find((cl) => cl.id === activeEvidenceCellId) ?? null
    : null;

  return (
    <div>
      <div className="pa-no-print" style={{ marginBottom: 10 }}>
        <Link
          href="/app/cases"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            fontSize: 12,
            color: "var(--pa-t2)",
          }}
        >
          <ArrowLeft size={13} />
          Tender Reviews
        </Link>
      </div>

      <div className="pa-page-head" style={{ borderBottom: "none", marginBottom: 10, paddingBottom: 10 }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <span className="pa-kicker">{c.referenceNumber}</span>
            {c.synthetic ? <span className="pa-badge warn">Synthetic</span> : null}
            <span className="pa-badge">{profile.name} · {c.currency}</span>
            <span className="pa-badge">Deadline {c.bidDeadline}</span>
            <span className={backendConfigured ? "pa-badge ok" : "pa-badge"}>
              {backendConfigured ? "Connected API" : "Sandbox"}
            </span>
          </div>
          <h1>{c.title}</h1>
          <p className="pa-page-sub">
            {c.procuringEntity || profile.authority} · {progress.currentStageLabel} (
            {progress.completedCount}/{progress.totalCount} stages complete)
          </p>
        </div>

        <button
          type="button"
          className="pa-btn small pa-no-print"
          onClick={() => setActiveTab("report")}
        >
          <FileBarChart2 size={13.5} />
          Export Report
        </button>
      </div>

      {notice ? (
        <div
          className="pa-card pa-no-print"
          style={{
            marginBottom: 14,
            borderColor: "rgba(18, 128, 74, 0.35)",
            background: "var(--pa-ok-soft)",
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
            padding: "10px 14px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
            <CheckCircle2 size={15} style={{ color: "var(--pa-ok)", flexShrink: 0 }} />
            <span>{notice}</span>
          </div>
          <button type="button" className="pa-btn small" onClick={() => setNotice(null)}>
            Dismiss
          </button>
        </div>
      ) : null}

      <nav className="pa-ws-tabs" aria-label="Tender workspace sections" data-tour="ws-tabs">
        {WORKSPACE_TABS.map((tab) => {
          const active = activeTab === tab.id;
          let badge: number | null = null;
          let isWarn = false;
          if (tab.id === "criteria" && c.requirements.length > 0) badge = c.requirements.length;
          if (tab.id === "bidders" && c.bidders.length > 0) badge = c.bidders.length;
          if (tab.id === "review" && queue.openCells > 0) {
            badge = queue.openCells;
            isWarn = true;
          }
          if (tab.id === "approvals" && c.approvalsNeedRefresh) {
            badge = 1;
            isWarn = true;
          }
          return (
            <button
              key={tab.id}
              type="button"
              className={`pa-ws-tab${active ? " is-active" : ""}`}
              onClick={() => setActiveTab(tab.id)}
              aria-current={active ? "page" : undefined}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {badge !== null ? (
                <span className={`pa-ws-count${isWarn ? " is-warn" : ""}`}>{badge}</span>
              ) : null}
            </button>
          );
        })}
      </nav>

      {activeTab === "overview" ? (
        <CaseOverviewTab
          c={c}
          caseAudit={caseAudit}
          onNavigateTab={(tab) => setActiveTab(tab)}
        />
      ) : null}

      {activeTab === "criteria" ? (
        <CaseCriteriaTab
          c={c}
          geminiConfigured={geminiConfigured}
          onCaseUpdated={handleCaseUpdated}
        />
      ) : null}

      {activeTab === "bidders" ? (
        <CaseBiddersTab
          c={c}
          onCaseUpdated={handleCaseUpdated}
          onNavigateTab={(tab) => setActiveTab(tab)}
        />
      ) : null}

      {activeTab === "evaluation" ? (
        <CaseEvaluationTab
          c={c}
          geminiConfigured={geminiConfigured}
          groqConfigured={groqConfigured}
          searxngConfigured={searxngConfigured}
          onCaseUpdated={handleCaseUpdated}
          onOpenEvidence={handleOpenEvidence}
          onNavigateTab={(tab) => setActiveTab(tab)}
        />
      ) : null}

      {activeTab === "review" ? (
        <CaseReviewQueueTab c={c} onOpenEvidence={handleOpenEvidence} />
      ) : null}

      {activeTab === "approvals" ? (
        <CaseApprovalsTab c={c} onCaseUpdated={handleCaseUpdated} />
      ) : null}

      {activeTab === "report" ? <CaseReportTab c={c} onCaseUpdated={handleCaseUpdated} /> : null}

      {activeEvidenceCell ? (
        <EvidenceDrawer
          c={c}
          cell={activeEvidenceCell}
          groqConfigured={groqConfigured}
          onClose={() => setActiveEvidenceCellId(null)}
          onCaseUpdated={handleCaseUpdated}
        />
      ) : null}
    </div>
  );
}
