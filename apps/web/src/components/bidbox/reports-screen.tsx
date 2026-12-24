"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, Download, FileDown } from "lucide-react";
import { loadStoredCases, verifyStoredAuditLog } from "@/lib/bidbox/client-store";
import { buildEvaluationReportMarkdown } from "@/lib/bidbox/deterministic-evaluator";
import { buildStructuredEvaluationReportPdf } from "@/lib/bidbox/report-pdf";
import type { BidBoxCase } from "@/lib/bidbox/types";
import { computeTenderProgress } from "@/lib/bidbox/workflow";

export function ReportsScreenClient() {
  const [cases, setCases] = useState<BidBoxCase[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setCases(loadStoredCases());
  }, []);

  async function handleDownloadPdf(c: BidBoxCase) {
    if (busyId) return;
    setBusyId(`pdf:${c.id}`);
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
      setBusyId(null);
    }
  }

  async function handleDownloadMarkdown(c: BidBoxCase) {
    if (busyId) return;
    setBusyId(`md:${c.id}`);
    setError(null);
    try {
      const { entries } = await verifyStoredAuditLog();
      const md = await buildEvaluationReportMarkdown(c, entries);
      const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${c.referenceNumber}-evaluation-report.md`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <div className="pa-page-head">
        <div>
          <span className="pa-kicker">Evaluation Packs</span>
          <h1>Reports</h1>
          <p className="pa-page-sub">
            Export audit-ready PDF and Markdown evaluation reports across your tender reviews.
            Reports document evidence, calculations, exceptions, and committee sign-offs without
            ranking bidders.
          </p>
        </div>
        <Link href="/app/cases" className="pa-btn">
          View Tender Reviews
        </Link>
      </div>

      {error ? (
        <div
          className="pa-badge bad"
          style={{ marginBottom: 16, padding: "10px 12px", textTransform: "none", fontSize: 12.5 }}
        >
          {error}
        </div>
      ) : null}

      {cases.length === 0 ? (
        <div className="pa-empty-state">
          <span className="pa-kicker">No reports yet</span>
          <h2 style={{ fontSize: 18, fontWeight: 500 }}>Create a tender review to generate reports.</h2>
          <Link href="/app/cases" className="pa-btn primary">
            Go to Tender Reviews
          </Link>
        </div>
      ) : (
        <div className="pa-table-wrap">
          <table className="pa-table">
            <thead>
              <tr>
                <th>Reference</th>
                <th>Tender Title</th>
                <th>Report Status</th>
                <th>Version</th>
                <th>Final Sign-Off</th>
                <th style={{ textAlign: "right" }}>Exports</th>
              </tr>
            </thead>
            <tbody>
              {cases.map((c) => {
                const progress = computeTenderProgress(c);
                const finalised = Boolean(c.gates.finalise_report) && !c.approvalsNeedRefresh;
                return (
                  <tr key={c.id}>
                    <td className="pa-num" style={{ fontWeight: 500 }}>
                      {c.referenceNumber}
                    </td>
                    <td>
                      <Link
                        href={`/app/cases/${c.id}`}
                        style={{ fontWeight: 500, color: "var(--pa-fg)" }}
                      >
                        {c.title}
                      </Link>
                      <div style={{ fontSize: 12, color: "var(--pa-mute)", marginTop: 2 }}>
                        {progress.completedCount}/{progress.totalCount} stages · {c.bidders.length} bidder
                        {c.bidders.length === 1 ? "" : "s"}
                      </div>
                    </td>
                    <td>
                      {finalised ? (
                        <span className="pa-badge ok">Finalised</span>
                      ) : c.approvalsNeedRefresh ? (
                        <span className="pa-badge warn">Re-approval needed</span>
                      ) : (
                        <span className="pa-badge">Draft</span>
                      )}
                    </td>
                    <td className="pa-num" style={{ fontSize: 12 }}>
                      C v{c.criteriaVersion ?? 1} · E v{c.evaluationVersion ?? 0}
                    </td>
                    <td style={{ fontSize: 12.5, color: "var(--pa-t2)" }}>
                      {c.gates.finalise_report ? (
                        <>
                          {c.gates.finalise_report.name}
                          <div className="pa-num" style={{ fontSize: 11, color: "var(--pa-mute)" }}>
                            {c.gates.finalise_report.timestamp.slice(0, 10)}
                          </div>
                        </>
                      ) : (
                        "Pending"
                      )}
                    </td>
                    <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                      <div style={{ display: "inline-flex", gap: 6 }}>
                        <button
                          type="button"
                          className="pa-btn small"
                          onClick={() => handleDownloadMarkdown(c)}
                          disabled={busyId !== null}
                        >
                          <Download size={13} />
                          .MD
                        </button>
                        <button
                          type="button"
                          className="pa-btn small primary"
                          onClick={() => handleDownloadPdf(c)}
                          disabled={busyId !== null}
                        >
                          <FileDown size={13} />
                          {busyId === `pdf:${c.id}` ? "Building…" : "PDF"}
                        </button>
                        <Link href={`/app/cases/${c.id}`} className="pa-btn small" aria-label={`Open ${c.referenceNumber}`}>
                          <ArrowRight size={13} />
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
