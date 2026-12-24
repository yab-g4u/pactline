"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Copy, Download, MailWarning, ShieldAlert } from "lucide-react";
import type {
  BidBoxCase,
  ComplianceCell,
  ReviewQueueStatus,
} from "@/lib/bidbox/types";
import {
  getDisplayReviewStatus,
  isCellOpenForReview,
  REVIEW_QUEUE_STATUSES,
} from "@/lib/bidbox/workflow";
import { HelpTip } from "./help-tip";

type QueueFilter = "open" | "all" | ReviewQueueStatus;

const REVIEW_BADGE: Record<ReviewQueueStatus, string> = {
  "Needs review": "pa-badge warn",
  "Clarification required": "pa-badge warn",
  Disputed: "pa-badge bad",
  Verified: "pa-badge ok",
  Resolved: "pa-badge ok",
  "Not applicable": "pa-badge",
};

export function CaseReviewQueueTab({
  c,
  onOpenEvidence,
}: {
  c: BidBoxCase;
  onOpenEvidence: (cell: ComplianceCell) => void;
}) {
  const [filter, setFilter] = useState<QueueFilter>("open");
  const [copied, setCopied] = useState(false);

  const enriched = useMemo(() => {
    return c.complianceCells.map((cell) => {
      const req = c.requirements.find((r) => r.id === cell.requirementId);
      const bidder = c.bidders.find((b) => b.id === cell.bidderId);
      const reviewStatus = getDisplayReviewStatus(cell);
      return { cell, req, bidder, reviewStatus };
    });
  }, [c]);

  const filtered = useMemo(() => {
    return enriched.filter((item) => {
      if (filter === "all") return true;
      if (filter === "open") return isCellOpenForReview(item.cell);
      return item.reviewStatus === filter;
    });
  }, [enriched, filter]);

  const openCount = enriched.filter((i) => isCellOpenForReview(i.cell)).length;

  function buildClarificationsMarkdown(): string {
    return [
      `# Clarification Requests — ${c.referenceNumber}`,
      `Status: Not sent — no email integration connected`,
      "",
      ...c.clarifications.map(
        (clr) =>
          `## Submission #${clr.submissionOrder} — ${clr.companyName} (${clr.requirementCode})\n` +
          `- **Status:** ${clr.status}\n` +
          `- **Tender Clause:** ${clr.citedDocument}, p.${clr.citedPage}\n` +
          `- **Quote:** "${clr.citedQuote}"\n` +
          `- **Question:** ${clr.question}\n`,
      ),
    ].join("\n");
  }

  async function handleCopyClarifications() {
    await navigator.clipboard?.writeText(buildClarificationsMarkdown());
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  function handleDownloadClarifications() {
    const blob = new Blob([buildClarificationsMarkdown()], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${c.referenceNumber}-clarifications.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {/* Special Alerts */}
      {c.promptInjections.length > 0 || c.arithmeticFindings.length > 0 ? (
        <section className="pa-section-panel">
          <div>
            <span className="pa-kicker">Priority Flags</span>
            <h2 style={{ fontSize: 16, fontWeight: 500, marginTop: 2 }}>
              Items flagged for manual committee check
            </h2>
          </div>

          {c.promptInjections.map((inj) => (
            <div
              key={inj.id}
              style={{
                border: "1px solid rgba(196, 49, 49, 0.35)",
                background: "var(--pa-bad-soft)",
                borderRadius: 6,
                padding: 11,
                display: "flex",
                gap: 9,
                fontSize: 12.5,
              }}
            >
              <ShieldAlert size={15} style={{ color: "var(--pa-bad)", flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>{inj.label}</strong> — {inj.companyName} ({inj.documentName}, p.{inj.page}):{" "}
                <code>{inj.exactQuote}</code>
              </div>
            </div>
          ))}

          {c.arithmeticFindings.map((f) => (
            <div
              key={f.id}
              style={{
                border: "1px solid rgba(158, 98, 0, 0.35)",
                background: "var(--pa-warn-soft)",
                borderRadius: 6,
                padding: 11,
                display: "flex",
                gap: 9,
                fontSize: 12.5,
              }}
            >
              <AlertTriangle size={15} style={{ color: "var(--pa-warn)", flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>
                  Price discrepancy — #{f.submissionOrder} {f.companyName} ({f.itemName}):
                </strong>{" "}
                {f.proposedCorrection}
              </div>
            </div>
          ))}
        </section>
      ) : null}

      {/* Review Queue Table */}
      <section className="pa-section-panel" data-tour="ws-review">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 10,
          }}
        >
          <div>
            <span className="pa-kicker">Human-in-the-Loop Decisions</span>
            <h2 style={{ fontSize: 18, fontWeight: 500, marginTop: 2 }}>
              Review Queue ({openCount} open)
            </h2>
            <p style={{ fontSize: 13, color: "var(--pa-t2)", marginTop: 2 }}>
              Missing, ambiguous, or disputed findings are never auto-rejected. Assign a reviewer,
              inspect verbatim evidence side by side, and record the committee&apos;s decision.
            </p>
          </div>

          <select
            className="pa-select"
            style={{ width: 210, height: 34, fontSize: 12.5 }}
            value={filter}
            onChange={(e) => setFilter(e.target.value as QueueFilter)}
            aria-label="Filter review queue by status"
          >
            <option value="open">Open items ({openCount})</option>
            <option value="all">All findings ({enriched.length})</option>
            {REVIEW_QUEUE_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st} ({enriched.filter((i) => i.reviewStatus === st).length})
              </option>
            ))}
          </select>
        </div>

        {filtered.length === 0 ? (
          <div className="pa-empty-state" style={{ padding: "20px 18px" }}>
            <p style={{ fontSize: 13.5, color: "var(--pa-t2)" }}>
              {enriched.length === 0
                ? "Run Evaluation checks first to populate the human review queue."
                : "No findings match this review filter."}
            </p>
          </div>
        ) : (
          <div className="pa-table-wrap">
            <table className="pa-table">
              <thead>
                <tr>
                  <th>Criterion</th>
                  <th>Bidder</th>
                  <th>Check Finding</th>
                  <th>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                      Review Status
                      <HelpTip
                        label="About review statuses"
                        align="center"
                        text="Needs review: ambiguous or flagged. Verified: confirmed against source quote. Disputed: conflicting evidence. Clarification required: ask the bidder in writing."
                      />
                    </span>
                  </th>
                  <th>Assignee</th>
                  <th>Evidence</th>
                  <th style={{ textAlign: "right" }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(({ cell, req, bidder, reviewStatus }) => (
                  <tr key={cell.id}>
                    <td>
                      <div style={{ fontWeight: 500, fontSize: 12.5 }}>{req?.code ?? "—"}</div>
                      <div style={{ fontSize: 12, color: "var(--pa-t2)", maxWidth: 220 }}>
                        {req?.title ?? "Requirement"}
                      </div>
                    </td>
                    <td>
                      <span className="pa-num" style={{ fontSize: 11.5, color: "var(--pa-mute)" }}>
                        #{bidder?.submissionOrder ?? "?"}
                      </span>{" "}
                      <span style={{ fontWeight: 500 }}>{bidder?.companyName ?? cell.bidderId}</span>
                    </td>
                    <td style={{ maxWidth: 250 }}>
                      <span className="pa-badge">{cell.status}</span>
                      <div style={{ fontSize: 12, color: "var(--pa-t2)", marginTop: 4 }}>
                        {cell.reviewerComment || cell.summary}
                      </div>
                    </td>
                    <td>
                      <span className={REVIEW_BADGE[reviewStatus]}>{reviewStatus}</span>
                    </td>
                    <td style={{ fontSize: 12.5, color: "var(--pa-t2)" }}>
                      {cell.assignedTo || "Unassigned"}
                    </td>
                    <td className="pa-num" style={{ fontSize: 11.5, color: "var(--pa-mute)" }}>
                      {cell.evidence
                        ? `${cell.evidence.documentName}, p.${cell.evidence.page}`
                        : "No quote"}
                    </td>
                    <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                      <button
                        type="button"
                        className="pa-btn small"
                        onClick={() => onOpenEvidence(cell)}
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Clarification Drafts */}
      <section className="pa-section-panel">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 10,
          }}
        >
          <div>
            <span className="pa-kicker">Bidder Clarifications</span>
            <h2 style={{ fontSize: 17, fontWeight: 500, marginTop: 2 }}>
              Cited Clarification Drafts ({c.clarifications.length})
            </h2>
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="pa-btn small"
              onClick={handleCopyClarifications}
              disabled={c.clarifications.length === 0}
            >
              <Copy size={13} />
              {copied ? "Copied" : "Copy Drafts"}
            </button>
            <button
              type="button"
              className="pa-btn small"
              onClick={handleDownloadClarifications}
              disabled={c.clarifications.length === 0}
            >
              <Download size={13} />
              Export .MD
            </button>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "9px 12px",
            borderRadius: 6,
            border: "1px solid rgba(158, 98, 0, 0.35)",
            background: "var(--pa-warn-soft)",
            fontSize: 12.5,
          }}
        >
          <MailWarning size={15} style={{ color: "var(--pa-warn)", flexShrink: 0 }} />
          <span>
            <strong>Not sent — no email integration connected.</strong> Drafts require Gate (b)
            sign-off in Approvals and must be dispatched manually.
          </span>
        </div>

        {c.clarifications.length === 0 ? (
          <p style={{ fontSize: 13, color: "var(--pa-mute)" }}>
            No clarification drafts generated yet.
          </p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column" }}>
            {c.clarifications.map((clr, idx) => (
              <div
                key={clr.id}
                style={{
                  padding: "12px 0",
                  borderTop: idx === 0 ? "none" : "1px solid var(--pa-line)",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                  <strong style={{ fontSize: 13.5 }}>
                    #{clr.submissionOrder} {clr.companyName} ({clr.requirementCode})
                  </strong>
                  <span className={clr.status.includes("Approved") ? "pa-badge ok" : "pa-badge"}>
                    {clr.status}
                  </span>
                </div>
                <p style={{ fontSize: 13, marginTop: 6 }}>{clr.question}</p>
                <p className="pa-num" style={{ fontSize: 11.5, color: "var(--pa-mute)", marginTop: 4 }}>
                  {clr.citedDocument}, p.{clr.citedPage} — &ldquo;{clr.citedQuote}&rdquo;
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
