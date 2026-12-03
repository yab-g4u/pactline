"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Calculator,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  FileUp,
  History,
  Lock,
  MessageSquare,
  Search,
  ShieldCheck,
} from "lucide-react";
import { loadStoredCases, verifyStoredAuditLog } from "@/lib/bidbox/client-store";
import { COUNTRY_PROFILES } from "@/lib/bidbox/seed-data";
import type { AuditEntry, BidBoxCase } from "@/lib/bidbox/types";
import {
  CaseComplianceMatrixTab,
  CaseRequirementsTab,
  CaseUploadAndPagesTab,
} from "./case-tabs-evidence";
import { CaseClarificationsTab, CaseReportTab } from "./case-tabs-gates";
import { CaseArithmeticAndPricesTab, CaseSupplierHistoryTab } from "./case-tabs-math";
import { CaseResearchAndExplainTab } from "./case-tabs-research";

type CaseTabId =
  | "upload"
  | "requirements"
  | "matrix"
  | "math"
  | "history"
  | "research"
  | "clarifications"
  | "report"
  | "audit";

const CASE_TABS: Array<{ id: CaseTabId; label: string; icon: React.ReactNode }> = [
  { id: "upload", label: "Upload & Pages", icon: <FileUp size={13} /> },
  { id: "requirements", label: "Requirements (Gate a)", icon: <Lock size={13} /> },
  { id: "matrix", label: "Compliance Matrix", icon: <ClipboardCheck size={13} /> },
  { id: "math", label: "Arithmetic & Prices", icon: <Calculator size={13} /> },
  { id: "history", label: "Supplier History", icon: <History size={13} /> },
  { id: "research", label: "Search & Explain AI", icon: <Search size={13} /> },
  { id: "clarifications", label: "Clarifications (Gate b)", icon: <MessageSquare size={13} /> },
  { id: "report", label: "Report (Gate c)", icon: <FileText size={13} /> },
  { id: "audit", label: "Case Audit", icon: <ShieldCheck size={13} /> },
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
  const [activeTab, setActiveTab] = useState<CaseTabId>("requirements");
  const [notice, setNotice] = useState<string | null>(null);
  const [caseAudit, setCaseAudit] = useState<AuditEntry[]>([]);
  const [auditStatus, setAuditStatus] = useState<string>("Verified");

  useEffect(() => {
    const all = loadStoredCases();
    const found = all.find((item) => item.id === caseId) ?? null;
    setC(found);
    if (found?.mode === "post-award") {
      setActiveTab("math");
    }
    setLoaded(true);
  }, [caseId]);

  useEffect(() => {
    verifyStoredAuditLog().then(({ entries, result }) => {
      setCaseAudit(entries.filter((e) => !e.caseId || e.caseId === caseId));
      setAuditStatus(result.statusLabel);
    });
  }, [caseId, c?.updatedAt]);

  function handleCaseUpdated(next: BidBoxCase, msg?: string) {
    setC(next);
    if (msg) setNotice(msg);
  }

  if (!loaded) {
    return (
      <div style={{ padding: "32px 0", color: "var(--pa-mute)", fontFamily: "var(--pa-mono)" }}>
        Loading procurement review file…
      </div>
    );
  }

  if (!c) {
    return (
      <div className="pa-empty-state">
        <span className="pa-kicker">Case Not Found</span>
        <h1 style={{ fontSize: 24, fontWeight: 500 }}>Review case {caseId} was not found.</h1>
        <Link href="/app/cases" className="pa-btn primary">
          Return to Cases
        </Link>
      </div>
    );
  }

  const profile = COUNTRY_PROFILES[c.country];
  const totalInTokens = c.aiRuns.reduce((s, r) => s + r.inputTokens, 0);
  const totalOutTokens = c.aiRuns.reduce((s, r) => s + r.outputTokens, 0);
  const totalCostUsd = c.aiRuns.reduce((s, r) => s + r.estimatedCostUsd, 0);
  const lastModel = c.aiRuns[c.aiRuns.length - 1]?.model ?? "Deterministic code";

  return (
    <div>
      <div style={{ marginBottom: 12 }}>
        <Link
          href="/app/cases"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            fontSize: 12,
            fontFamily: "var(--pa-mono)",
            color: "var(--pa-t2)",
          }}
        >
          <ArrowLeft size={13} />
          All Cases
        </Link>
      </div>

      <div className="pa-page-head">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span className="pa-kicker">{c.referenceNumber}</span>
            <span className={backendConfigured ? "pa-badge ok" : "pa-badge warn"}>
              {backendConfigured ? "Connected API" : "Sandbox"}
            </span>
            {c.synthetic ? <span className="pa-badge warn">Synthetic</span> : null}
            <span className="pa-badge">{profile.name} ({c.currency})</span>
            <span className="pa-badge">Deadline: {c.bidDeadline}</span>
            <span className="pa-badge accent">{c.status}</span>
          </div>
          <h1>{c.title}</h1>
          <p className="pa-page-sub">
            Review pack for committee deliberation. All findings require exact verbatim page quotes;
            no award recommendation is made or implied.
          </p>
        </div>

        <div
          className="pa-card"
          style={{ padding: "10px 14px", gap: 4, minWidth: 220, fontSize: 12 }}
        >
          <span className="pa-kicker">Model &amp; Token Telemetry</span>
          <div className="pa-num" style={{ fontWeight: 500 }}>{lastModel}</div>
          <div className="pa-num" style={{ color: "var(--pa-mute)", fontSize: 11 }}>
            {totalInTokens + totalOutTokens} tokens · est. ${totalCostUsd.toFixed(5)}
          </div>
        </div>
      </div>

      {notice ? (
        <div
          className="pa-card"
          style={{
            marginBottom: 16,
            borderColor: "rgba(18, 128, 74, 0.35)",
            background: "var(--pa-ok-soft)",
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
            <CheckCircle2 size={15} style={{ color: "var(--pa-ok)", flexShrink: 0 }} />
            <span>{notice}</span>
          </div>
          <button
            type="button"
            className="pa-btn small"
            onClick={() => setNotice(null)}
          >
            Dismiss
          </button>
        </div>
      ) : null}

      <nav className="pa-subnav" aria-label="Case review sections">
        {CASE_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`pa-subnav-link${activeTab === tab.id ? " active" : ""}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </nav>

      {activeTab === "upload" ? (
        <CaseUploadAndPagesTab
          c={c}
          onCaseUpdated={handleCaseUpdated}
          onNavigateTab={(tab) => setActiveTab(tab)}
        />
      ) : null}

      {activeTab === "requirements" ? (
        <CaseRequirementsTab
          c={c}
          geminiConfigured={geminiConfigured}
          onCaseUpdated={handleCaseUpdated}
        />
      ) : null}

      {activeTab === "matrix" ? (
        <CaseComplianceMatrixTab
          c={c}
          geminiConfigured={geminiConfigured}
          groqConfigured={groqConfigured}
          onCaseUpdated={handleCaseUpdated}
          onGoToGateA={() => setActiveTab("requirements")}
        />
      ) : null}

      {activeTab === "math" ? (
        <CaseArithmeticAndPricesTab c={c} onCaseUpdated={handleCaseUpdated} />
      ) : null}

      {activeTab === "history" ? (
        <CaseSupplierHistoryTab c={c} onCaseUpdated={handleCaseUpdated} />
      ) : null}

      {activeTab === "research" ? (
        <CaseResearchAndExplainTab
          c={c}
          groqConfigured={groqConfigured}
          searxngConfigured={searxngConfigured}
          onCaseUpdated={handleCaseUpdated}
        />
      ) : null}

      {activeTab === "clarifications" ? (
        <CaseClarificationsTab
          c={c}
          geminiConfigured={geminiConfigured}
          onCaseUpdated={handleCaseUpdated}
        />
      ) : null}

      {activeTab === "report" ? (
        <CaseReportTab c={c} onCaseUpdated={handleCaseUpdated} />
      ) : null}

      {activeTab === "audit" ? (
        <div className="pa-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
            <div>
              <span className="pa-kicker">Case Audit Chain</span>
              <h2 style={{ fontSize: 18, fontWeight: 500, marginTop: 4 }}>
                SHA-256 Events ({caseAudit.length})
              </h2>
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <span className={auditStatus === "Verified" ? "pa-badge ok" : "pa-badge bad"}>
                {auditStatus}
              </span>
              <Link href="/app/audit" className="pa-btn small">
                Open Full Audit Console
              </Link>
            </div>
          </div>

          <div className="pa-table-wrap">
            <table className="pa-table">
              <thead>
                <tr>
                  <th>Seq</th>
                  <th>Timestamp</th>
                  <th>Actor</th>
                  <th>Action</th>
                  <th>SHA-256 Digest</th>
                </tr>
              </thead>
              <tbody>
                {caseAudit.map((entry) => (
                  <tr key={entry.seq}>
                    <td className="pa-num">#{entry.seq}</td>
                    <td className="pa-num">{entry.timestamp.slice(0, 19).replace("T", " ")}</td>
                    <td>{entry.actor}</td>
                    <td className="pa-num">{entry.action}</td>
                    <td className="pa-num" style={{ fontSize: 11 }}>
                      {entry.hash.slice(0, 18)}…
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}
