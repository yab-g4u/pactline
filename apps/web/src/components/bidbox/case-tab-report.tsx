"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Download, FileDown, Printer } from "lucide-react";
import { verifyStoredAuditLog } from "@/lib/bidbox/client-store";
import { buildEvaluationReportMarkdown } from "@/lib/bidbox/deterministic-evaluator";
import { buildStructuredEvaluationReportPdf } from "@/lib/bidbox/report-pdf";
import { COUNTRY_PROFILES } from "@/lib/bidbox/seed-data";
import type { AuditEntry, BidBoxCase } from "@/lib/bidbox/types";
import { countReviewQueueItems, getDisplayReviewStatus } from "@/lib/bidbox/workflow";
import { HelpTip } from "./help-tip";

export function CaseReportTab({
  c,
}: {
  c: BidBoxCase;
  onCaseUpdated?: (next: BidBoxCase, notice?: string) => void;
}) {
  const [markdown, setMarkdown] = useState("Generating evaluation report preview…");
  const [auditEntries, setAuditEntries] = useState<AuditEntry[]>([]);
  const [rootHash, setRootHash] = useState("");
  const [pdfBusy, setPdfBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    verifyStoredAuditLog().then(async ({ entries, result }) => {
      if (!active) return;
      setAuditEntries(entries);
      setRootHash(result.rootHash);
      const md = await buildEvaluationReportMarkdown(c, entries);
      if (active) setMarkdown(md);
    });
    return () => {
      active = false;
    };
  }, [c]);

  function handleExportMarkdown() {
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${c.referenceNumber}-evaluation-report.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleExportPdf() {
    if (pdfBusy) return;
    setPdfBusy(true);
    setError(null);
    try {
      const { entries } = await verifyStoredAuditLog();
      const bytes = await buildStructuredEvaluationReportPdf(c, entries);
      const blob = new Blob([bytes.buffer as ArrayBuffer], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${c.referenceNumber}-evaluation-report.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setPdfBusy(false);
    }
  }

  const profile = COUNTRY_PROFILES[c.country];
  const queue = countReviewQueueItems(c);
  const sortedBidders = [...c.bidders].sort((a, b) => a.submissionOrder - b.submissionOrder);
  const reviewedCells = c.complianceCells.filter((cl) => Boolean(cl.reviewerComment));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <section className="pa-section-panel pa-no-print" data-tour="ws-report">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 12,
          }}
        >
          <div>
            <span className="pa-kicker" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              Audit-Ready Evaluation Pack
              <HelpTip
                label="About the final report"
                text="Includes tender details, approved criteria, bidder findings in submission order, financial checks, reviewer notes, approvals, and audit digest. Never recommends a winning bidder."
              />
            </span>
            <h2 style={{ fontSize: 18, fontWeight: 500, marginTop: 2 }}>
              Final Report
            </h2>
            <p style={{ fontSize: 13, color: "var(--pa-t2)", marginTop: 2 }}>
              Structured summary for committee decision-making. Never ranks bidders or recommends a
              winning supplier.
            </p>
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="pa-btn small" onClick={() => window.print()}>
              <Printer size={13.5} />
              Print View
            </button>
            <button type="button" className="pa-btn small" onClick={handleExportMarkdown}>
              <Download size={13.5} />
              Export .MD
            </button>
            <button
              type="button"
              className="pa-btn primary small"
              onClick={handleExportPdf}
              disabled={pdfBusy}
            >
              <FileDown size={13.5} />
              {pdfBusy ? "Building PDF…" : "Download PDF"}
            </button>
          </div>
        </div>

        {error ? (
          <div className="pa-badge bad" style={{ padding: "8px 10px", textTransform: "none", fontSize: 12 }}>
            {error}
          </div>
        ) : null}

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {c.gates.finalise_report && !c.approvalsNeedRefresh ? (
            <span className="pa-badge ok">
              <CheckCircle2 size={12} /> Finalised by {c.gates.finalise_report.name}
            </span>
          ) : (
            <span className="pa-badge warn">
              {c.approvalsNeedRefresh
                ? "Draft — re-approval required"
                : "Draft — awaiting Gate (c) sign-off"}
            </span>
          )}
          <span className="pa-badge">Criteria v{c.criteriaVersion ?? 1}</span>
          <span className="pa-badge">Evaluation v{c.evaluationVersion ?? 0}</span>
          <span className="pa-badge">{auditEntries.length} audit events referenced</span>
        </div>
      </section>

      {/* Print-Friendly Structured Summary */}
      <section className="pa-section-panel">
        <div style={{ borderBottom: "1px solid var(--pa-line)", paddingBottom: 12 }}>
          <span className="pa-kicker">Official Evaluation Summary</span>
          <h2 style={{ fontSize: 22, fontWeight: 500, marginTop: 4 }}>{c.title}</h2>
          <p style={{ fontSize: 13, color: "var(--pa-t2)", marginTop: 4 }}>
            {c.referenceNumber} · {c.procuringEntity || profile.authority} · {profile.name} (
            {c.currency}) · Deadline {c.bidDeadline}
          </p>
        </div>

        <div className="pa-grid-3" style={{ fontSize: 13 }}>
          <div>
            <div className="pa-kicker">Criteria Approved</div>
            <div style={{ marginTop: 4, fontWeight: 500 }}>
              {c.requirements.length} criterion{c.requirements.length === 1 ? "" : "a"} (
              {c.requirementsLocked ? "Locked" : "Draft"})
            </div>
          </div>
          <div>
            <div className="pa-kicker">Participating Bidders</div>
            <div style={{ marginTop: 4, fontWeight: 500 }}>
              {sortedBidders.length} supplier{sortedBidders.length === 1 ? "" : "s"} (submission order)
            </div>
          </div>
          <div>
            <div className="pa-kicker">Open Exceptions</div>
            <div style={{ marginTop: 4, fontWeight: 500 }}>
              {queue.openCells} review · {queue.arithmeticItems} arithmetic · {queue.promptInjections} alert
            </div>
          </div>
        </div>

        {sortedBidders.length > 0 ? (
          <div className="pa-table-wrap">
            <table className="pa-table">
              <thead>
                <tr>
                  <th>Submission Order</th>
                  <th>Bidder</th>
                  <th>Met</th>
                  <th>Not Met</th>
                  <th>Missing / Unclear</th>
                </tr>
              </thead>
              <tbody>
                {sortedBidders.map((b) => {
                  const cells = c.complianceCells.filter((cl) => cl.bidderId === b.id);
                  const met = cells.filter((cl) => cl.status === "Met").length;
                  const notMet = cells.filter((cl) => cl.status === "Not met").length;
                  const other = cells.filter(
                    (cl) => cl.status === "Missing" || cl.status === "Unclear",
                  ).length;
                  return (
                    <tr key={b.id}>
                      <td className="pa-num">#{b.submissionOrder}</td>
                      <td style={{ fontWeight: 500 }}>{b.companyName}</td>
                      <td className="pa-num">{met}</td>
                      <td className="pa-num">{notMet}</td>
                      <td className="pa-num">{other}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : null}

        {reviewedCells.length > 0 ? (
          <div>
            <span className="pa-kicker">Recorded Reviewer Explanations</span>
            <div style={{ display: "flex", flexDirection: "column", marginTop: 8 }}>
              {reviewedCells.map((cl, idx) => {
                const req = c.requirements.find((r) => r.id === cl.requirementId);
                const bidder = c.bidders.find((b) => b.id === cl.bidderId);
                return (
                  <div
                    key={cl.id}
                    style={{
                      padding: "8px 0",
                      borderTop: idx === 0 ? "none" : "1px solid var(--pa-line)",
                      fontSize: 12.5,
                    }}
                  >
                    <strong>
                      {req?.code} · #{bidder?.submissionOrder} {bidder?.companyName}
                    </strong>{" "}
                    — <span className="pa-badge">{getDisplayReviewStatus(cl)}</span>:{" "}
                    {cl.reviewerComment}
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        <div>
          <span className="pa-kicker">Committee Approvals &amp; Audit Chain</span>
          <div style={{ fontSize: 12.5, color: "var(--pa-t2)", marginTop: 6, lineHeight: 1.65 }}>
            <div>
              Criteria Lock: {c.gates.lock_requirements ? `${c.gates.lock_requirements.name} (${c.gates.lock_requirements.role})` : "Pending"}
            </div>
            <div>
              Clarifications: {c.gates.approve_clarifications ? `${c.gates.approve_clarifications.decision} by ${c.gates.approve_clarifications.name}` : "Pending"}
            </div>
            <div>
              Final Report: {c.gates.finalise_report ? `${c.gates.finalise_report.name} (${c.gates.finalise_report.role})` : "Pending"}
            </div>
            <div className="pa-num" style={{ marginTop: 4, color: "var(--pa-mute)", fontSize: 11 }}>
              Audit chain root digest: {rootHash ? `${rootHash.slice(0, 32)}…` : "Pending verification"}
            </div>
          </div>
        </div>

        <p
          style={{
            fontSize: 12,
            color: "var(--pa-mute)",
            borderTop: "1px solid var(--pa-line)",
            paddingTop: 10,
          }}
        >
          Prepared to support human procurement committee deliberation. BidBox does not rank
          bidders, assign winner scores, or recommend an award decision.
        </p>
      </section>

      {/* Full Markdown Preview */}
      <section className="pa-section-panel pa-no-print">
        <div>
          <span className="pa-kicker">Complete Markdown Export Preview</span>
          <h3 style={{ fontSize: 15.5, fontWeight: 500, marginTop: 2 }}>
            Detailed cited record
          </h3>
        </div>
        <pre
          style={{
            padding: 14,
            borderRadius: 6,
            border: "1px solid var(--pa-line)",
            background: "var(--pa-bg)",
            fontFamily: "var(--pa-mono)",
            fontSize: 11.5,
            lineHeight: 1.6,
            whiteSpace: "pre-wrap",
            overflowX: "auto",
            maxHeight: 440,
            overflowY: "auto",
          }}
        >
          {markdown}
        </pre>
      </section>
    </div>
  );
}
