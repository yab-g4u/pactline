"use client";

import { useEffect, useState, type FormEvent } from "react";
import { AlertTriangle, CheckCircle2, ShieldAlert, Sparkles, X } from "lucide-react";
import {
  executeGroqExplainability,
  updateFindingReview,
} from "@/lib/bidbox/client-store";
import { buildDeterministicCellExplanation } from "@/lib/bidbox/explainable-ai";
import type {
  BidBoxCase,
  ComplianceCell,
  ComplianceStatus,
  ReviewQueueStatus,
} from "@/lib/bidbox/types";
import {
  getDisplayReviewStatus,
  REVIEW_QUEUE_STATUSES,
} from "@/lib/bidbox/workflow";
import { HelpTip } from "./help-tip";

const COMPLIANCE_BADGE: Record<ComplianceStatus, string> = {
  Met: "pa-badge ok",
  "Not met": "pa-badge bad",
  Missing: "pa-badge warn",
  Unclear: "pa-badge warn",
};

function HighlightedExcerpt({ text, quote }: { text: string; quote: string }) {
  if (!text.trim()) {
    return (
      <span style={{ color: "var(--pa-mute)" }}>
        No readable text extracted from this page. Review the original uploaded file manually.
      </span>
    );
  }
  const cleanQuote = quote.trim();
  if (!cleanQuote) return <>{text}</>;
  const idx = text.toLowerCase().indexOf(cleanQuote.toLowerCase());
  if (idx < 0) return <>{text}</>;
  const before = text.slice(0, idx);
  const match = text.slice(idx, idx + cleanQuote.length);
  const after = text.slice(idx + cleanQuote.length);
  return (
    <>
      {before}
      <mark
        style={{
          background: "var(--pa-ac-soft)",
          color: "var(--pa-fg)",
          borderBottom: "2px solid var(--pa-ac)",
          padding: "0 2px",
        }}
      >
        {match}
      </mark>
      {after}
    </>
  );
}

export function EvidenceDrawer({
  c,
  cell,
  groqConfigured,
  onClose,
  onCaseUpdated,
}: {
  c: BidBoxCase;
  cell: ComplianceCell;
  groqConfigured: boolean;
  onClose: () => void;
  onCaseUpdated: (next: BidBoxCase, notice?: string) => void;
}) {
  const [reviewStatus, setReviewStatus] = useState<ReviewQueueStatus>(
    getDisplayReviewStatus(cell),
  );
  const [complianceStatus, setComplianceStatus] = useState<ComplianceStatus>(cell.status);
  const [assignedTo, setAssignedTo] = useState(cell.assignedTo ?? "");
  const [reviewerName, setReviewerName] = useState(cell.reviewedBy ?? "");
  const [comment, setComment] = useState(cell.reviewerComment ?? "");
  const [busy, setBusy] = useState(false);
  const [explainBusy, setExplainBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setReviewStatus(getDisplayReviewStatus(cell));
    setComplianceStatus(cell.status);
    setAssignedTo(cell.assignedTo ?? "");
    setReviewerName(cell.reviewedBy ?? "");
    setComment(cell.reviewerComment ?? "");
    setError(null);
  }, [cell]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const req = c.requirements.find((r) => r.id === cell.requirementId);
  const bidder = c.bidders.find((b) => b.id === cell.bidderId);
  const bidderDoc = c.documents.find(
    (d) => d.filename === cell.evidence?.documentName || d.bidderId === cell.bidderId,
  );
  const bidderPage = bidderDoc?.pages.find(
    (p) => p.pageNumber === (cell.evidence?.page ?? 1),
  );
  const tenderDoc = req
    ? c.documents.find((d) => d.filename === req.documentName || d.role === "tender")
    : undefined;
  const tenderPage = tenderDoc?.pages.find((p) => p.pageNumber === (req?.page ?? 1));
  const detXai = buildDeterministicCellExplanation(c, cell);
  const committee = c.committeeMembers ?? [];

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const updated = await updateFindingReview({
        caseId: c.id,
        cellId: cell.id,
        reviewStatus,
        status: complianceStatus,
        assignedTo,
        reviewerComment: comment,
        actor: reviewerName || "Committee Reviewer",
      });
      onCaseUpdated(
        updated,
        `Saved review decision (${reviewStatus}) for ${req?.code ?? "finding"} — ${bidder?.companyName ?? "bidder"}.`,
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  async function handleExplain() {
    if (explainBusy) return;
    setExplainBusy(true);
    setError(null);
    try {
      const res = await executeGroqExplainability({
        caseId: c.id,
        subject: `${req?.code ?? cell.requirementId} — #${bidder?.submissionOrder ?? "?"} ${bidder?.companyName ?? cell.bidderId}`,
        question: `Explain in plain committee language why submission #${bidder?.submissionOrder ?? "?"} (${bidder?.companyName ?? cell.bidderId}) is marked "${cell.status}" on ${req?.code ?? cell.requirementId} (${req?.title ?? ""}).`,
      });
      onCaseUpdated(
        res.updatedCase,
        `Generated plain-language explanation brief for ${req?.code ?? "finding"}.`,
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setExplainBusy(false);
    }
  }

  return (
    <div
      className="pa-drawer-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Evidence Review Drawer"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="pa-drawer-panel">
        <div className="pa-drawer-head">
          <div style={{ minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
              <span className="pa-kicker">Evidence-First Review</span>
              <span className={COMPLIANCE_BADGE[cell.status]}>{cell.status}</span>
              <span className="pa-badge">{getDisplayReviewStatus(cell)}</span>
              <span className="pa-badge">
                {cell.method === "deterministic"
                  ? "Deterministic check"
                  : cell.method === "ai_verified"
                    ? "AI reading (quote verified)"
                    : "Human decision"}
              </span>
            </div>
            <h2 style={{ fontSize: 19, fontWeight: 500, marginTop: 6 }}>
              {req?.code ?? "Criterion"}: {req?.title ?? "Requirement"}
            </h2>
            <p style={{ fontSize: 13, color: "var(--pa-t2)", marginTop: 2 }}>
              Bidder #{bidder?.submissionOrder ?? "?"} — <strong>{bidder?.companyName ?? cell.bidderId}</strong>
            </p>
          </div>
          <button
            type="button"
            className="pa-icon-btn"
            onClick={onClose}
            aria-label="Close evidence review"
          >
            <X size={15} />
          </button>
        </div>

        <div className="pa-drawer-body">
          {error ? (
            <div className="pa-badge bad" style={{ padding: "8px 10px", textTransform: "none", fontSize: 12 }}>
              {error}
            </div>
          ) : null}

          {cell.promptInjectionFlag ? (
            <div
              style={{
                border: "1px solid rgba(196, 49, 49, 0.35)",
                background: "var(--pa-bad-soft)",
                borderRadius: 6,
                padding: 12,
                display: "flex",
                gap: 10,
                alignItems: "flex-start",
              }}
            >
              <ShieldAlert size={16} style={{ color: "var(--pa-bad)", flexShrink: 0, marginTop: 2 }} />
              <div style={{ fontSize: 12.5 }}>
                <strong style={{ color: "var(--pa-bad)" }}>
                  Untrusted document instruction detected
                </strong>
                <p style={{ marginTop: 3 }}>
                  {cell.promptInjectionFlag.message} ({cell.promptInjectionFlag.documentName}, p.
                  {cell.promptInjectionFlag.page}):{" "}
                  <code>{cell.promptInjectionFlag.exactQuote}</code>
                </p>
              </div>
            </div>
          ) : null}

          <div
            style={{
              border: "1px solid var(--pa-line)",
              borderRadius: 6,
              padding: 12,
              background: "var(--pa-bg)",
              display: "flex",
              flexDirection: "column",
              gap: 6,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span className="pa-kicker">Automated Check Summary</span>
              <button
                type="button"
                className="pa-btn small"
                onClick={handleExplain}
                disabled={explainBusy || !groqConfigured}
                title={
                  groqConfigured
                    ? "Generate plain-language committee brief"
                    : "Optional external explainer not configured"
                }
              >
                <Sparkles size={12.5} />
                {explainBusy ? "Explaining…" : "Explain Finding"}
              </button>
            </div>
            <p style={{ fontSize: 13.5, color: "var(--pa-fg)" }}>{cell.summary}</p>
            <p style={{ fontSize: 12.5, color: "var(--pa-t2)" }}>{detXai.plainSummary}</p>
            <p style={{ fontSize: 12, color: "var(--pa-mute)" }}>
              <strong>Suggested next step:</strong> {detXai.committeeNextStep}
            </p>
          </div>

          {/* Side-by-side Evidence Comparison */}
          <div className="pa-evidence-split">
            <section className="pa-evidence-pane">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                <span className="pa-kicker">Tender Requirement</span>
                <span className="pa-num" style={{ fontSize: 11, color: "var(--pa-mute)" }}>
                  {req ? `${req.documentName} · p.${req.page}` : "—"}
                </span>
              </div>
              {req ? (
                <>
                  <p style={{ fontSize: 13, fontWeight: 500, color: "var(--pa-fg)" }}>
                    {req.structuredInterpretation || req.title}
                  </p>
                  <div className="pa-evidence-viewer">
                    <HighlightedExcerpt
                      text={tenderPage?.text || req.exactQuote}
                      quote={req.exactQuote}
                    />
                  </div>
                </>
              ) : (
                <p style={{ fontSize: 13, color: "var(--pa-mute)" }}>
                  Source requirement not found.
                </p>
              )}
            </section>

            <section className="pa-evidence-pane">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                <span className="pa-kicker">Bidder Evidence</span>
                {cell.evidence ? (
                  <span className="pa-num" style={{ fontSize: 11, color: "var(--pa-ac)" }}>
                    {cell.evidence.documentName} · p.{cell.evidence.page}
                  </span>
                ) : (
                  <span className="pa-badge warn">No quote located</span>
                )}
              </div>

              {cell.evidence ? (
                <>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}>
                    {cell.evidence.verifiedOnPage ? (
                      <span className="pa-badge ok">
                        <CheckCircle2 size={11} /> Verbatim quote verified on page
                      </span>
                    ) : (
                      <span className="pa-badge warn">
                        <AlertTriangle size={11} /> Needs manual document check
                      </span>
                    )}
                  </div>
                  <div className="pa-evidence-viewer">
                    <HighlightedExcerpt
                      text={bidderPage?.text || cell.evidence.exactQuote}
                      quote={cell.evidence.exactQuote}
                    />
                  </div>
                </>
              ) : (
                <div
                  style={{
                    border: "1px dashed var(--pa-line-strong)",
                    borderRadius: 4,
                    padding: 14,
                    fontSize: 12.5,
                    color: "var(--pa-t2)",
                  }}
                >
                  No matching excerpt was located in the uploaded bidder documents. Missing or
                  ambiguous evidence is never auto-rejected — request clarification or inspect the
                  source file manually.
                </div>
              )}
            </section>
          </div>

          <form
            onSubmit={handleSave}
            style={{
              borderTop: "1px solid var(--pa-line)",
              paddingTop: 16,
              display: "flex",
              flexDirection: "column",
              gap: 12,
            }}
          >
            <div>
              <span className="pa-kicker">Human Review Decision</span>
              <p style={{ fontSize: 12.5, color: "var(--pa-t2)", marginTop: 2 }}>
                Recorded with timestamp in the SHA-256 audit log. Does not rank or select a winner.
              </p>
            </div>

            <div className="pa-grid-2">
              <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span className="pa-kicker" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                  Review Status
                  <HelpTip
                    label="About review statuses"
                    text="Needs review: ambiguous or flagged. Verified: confirmed against source quote. Disputed: conflicting evidence. Clarification required: ask bidder in writing. Resolved: addressed with explanation."
                  />
                </span>
                <select
                  className="pa-select"
                  value={reviewStatus}
                  onChange={(e) => setReviewStatus(e.target.value as ReviewQueueStatus)}
                >
                  {REVIEW_QUEUE_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span className="pa-kicker">Compliance Finding</span>
                <select
                  className="pa-select"
                  value={complianceStatus}
                  onChange={(e) => setComplianceStatus(e.target.value as ComplianceStatus)}
                >
                  <option value="Met">Met</option>
                  <option value="Not met">Not met</option>
                  <option value="Missing">Missing</option>
                  <option value="Unclear">Unclear</option>
                </select>
              </label>
            </div>

            <div className="pa-grid-2">
              <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span className="pa-kicker">Assigned Reviewer</span>
                <input
                  className="pa-input"
                  list="bidbox-committee-list"
                  placeholder="Select or type reviewer name"
                  value={assignedTo}
                  onChange={(e) => setAssignedTo(e.target.value)}
                />
                <datalist id="bidbox-committee-list">
                  {committee.map((m) => (
                    <option key={m.id} value={m.name}>
                      {m.role}
                    </option>
                  ))}
                </datalist>
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span className="pa-kicker">Recorded By *</span>
                <input
                  className="pa-input"
                  list="bidbox-committee-list"
                  placeholder="Full name of reviewer"
                  value={reviewerName}
                  onChange={(e) => setReviewerName(e.target.value)}
                  required
                />
              </label>
            </div>

            <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span className="pa-kicker">Reviewer Explanation</span>
              <textarea
                className="pa-textarea"
                rows={3}
                placeholder="State the evidence checked and reason for this committee determination…"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
              />
            </label>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
              <span style={{ fontSize: 11.5, color: "var(--pa-mute)" }}>
                {cell.reviewedAt
                  ? `Last reviewed ${cell.reviewedAt.slice(0, 16).replace("T", " ")} by ${cell.reviewedBy || "Reviewer"}`
                  : "Not yet reviewed by a named officer"}
              </span>
              <div style={{ display: "flex", gap: 8 }}>
                <button type="button" className="pa-btn" onClick={onClose}>
                  Close
                </button>
                <button type="submit" className="pa-btn primary" disabled={busy}>
                  {busy ? "Saving…" : "Save Decision"}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
