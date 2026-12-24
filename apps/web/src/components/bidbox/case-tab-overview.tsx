"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2, ShieldAlert } from "lucide-react";
import { COUNTRY_PROFILES } from "@/lib/bidbox/seed-data";
import type { AuditEntry, BidBoxCase } from "@/lib/bidbox/types";
import {
  checkBidderCompleteness,
  computeTenderProgress,
  countReviewQueueItems,
  getNextRequiredAction,
  type WorkspaceTabId,
} from "@/lib/bidbox/workflow";
import { HelpTip } from "./help-tip";

export function CaseOverviewTab({
  c,
  caseAudit,
  onNavigateTab,
}: {
  c: BidBoxCase;
  caseAudit: AuditEntry[];
  onNavigateTab: (tab: WorkspaceTabId) => void;
}) {
  const progress = computeTenderProgress(c);
  const nextAction = getNextRequiredAction(c);
  const queue = countReviewQueueItems(c);
  const profile = COUNTRY_PROFILES[c.country];

  const incompleteBidders = c.bidders.filter(
    (b) => checkBidderCompleteness(c, b.id).completenessLabel !== "Complete",
  );
  const unreadablePages = c.documents
    .flatMap((d) => d.pages)
    .filter((p) => p.readability !== "Readable").length;

  const blockers: Array<{ label: string; detail: string; tab: WorkspaceTabId }> = [];
  if (c.approvalsNeedRefresh) {
    blockers.push({
      label: "Committee re-approval required",
      detail: "Criteria or evaluation findings changed after a previous sign-off.",
      tab: "approvals",
    });
  }
  if (!c.requirementsLocked) {
    blockers.push({
      label: "Criteria not yet locked",
      detail: "Confirm official tender requirements and record Gate (a) lock.",
      tab: "criteria",
    });
  }
  if (queue.openCells > 0) {
    blockers.push({
      label: `${queue.openCells} finding${queue.openCells === 1 ? "" : "s"} awaiting human review`,
      detail: "Open the Review Queue to inspect evidence and record decisions.",
      tab: "review",
    });
  }
  if (queue.promptInjections > 0) {
    blockers.push({
      label: `${queue.promptInjections} untrusted document instruction alert${queue.promptInjections === 1 ? "" : "s"}`,
      detail: "Flagged text inside uploaded bidder files requires manual review.",
      tab: "review",
    });
  }
  if (incompleteBidders.length > 0) {
    blockers.push({
      label: `${incompleteBidders.length} bidder submission${incompleteBidders.length === 1 ? "" : "s"} incomplete`,
      detail: "Document completeness is tracked separately from compliance.",
      tab: "bidders",
    });
  }
  if (unreadablePages > 0) {
    blockers.push({
      label: `${unreadablePages} low-confidence or unreadable page${unreadablePages === 1 ? "" : "s"}`,
      detail: "Inspect scanned or degraded pages manually before finalizing.",
      tab: "bidders",
    });
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {/* Single clear Next Required Action */}
      <div
        data-tour="ws-next-action"
        className={`pa-next-banner${
          nextAction.tone === "warn" ? " is-warn" : nextAction.tone === "ok" ? " is-ok" : ""
        }`}
      >
        <div style={{ maxWidth: "66ch" }}>
          <span className="pa-kicker">Next Action</span>
          <h2 style={{ fontSize: 18, fontWeight: 500, marginTop: 4 }}>{nextAction.title}</h2>
          <p style={{ fontSize: 13.5, color: "var(--pa-t2)", marginTop: 4, lineHeight: 1.5 }}>
            {nextAction.description}
          </p>
        </div>
        <button
          type="button"
          className="pa-btn primary"
          onClick={() => onNavigateTab(nextAction.targetTab)}
        >
          {nextAction.buttonLabel}
          <ArrowRight size={14} />
        </button>
      </div>

      {/* 10-Stage Workflow Progress */}
      <section className="pa-section-panel">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 10,
            flexWrap: "wrap",
          }}
        >
          <div>
            <span className="pa-kicker" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              Evaluation Workflow
              <HelpTip
                label="About evaluation stages"
                text="Click any stage tile to jump directly to that workspace tab. BidBox tracks progress across all 10 governance steps."
              />
            </span>
            <h3 style={{ fontSize: 16, fontWeight: 500, marginTop: 2 }}>
              {progress.completedCount} of {progress.totalCount} stages complete
            </h3>
          </div>
          <span className="pa-num" style={{ fontSize: 12, color: "var(--pa-t2)" }}>
            Current: <strong>{progress.currentStageLabel}</strong>
          </span>
        </div>

        <div className="pa-progress-track">
          <div
            className={`pa-progress-fill${progress.percent === 100 ? " is-ok" : ""}`}
            style={{ width: `${progress.percent}%` }}
          />
        </div>

        <div className="pa-stepper">
          {progress.stages.map((stage, i) => (
            <button
              key={stage.id}
              type="button"
              className={`pa-step${
                stage.status === "done"
                  ? " is-done"
                  : stage.status === "active"
                    ? " is-active"
                    : ""
              }`}
              onClick={() => onNavigateTab(stage.targetTab)}
            >
              <span className="pa-step-num">
                {String(i + 1).padStart(2, "0")}
                {stage.status === "done" ? " ✓" : ""}
              </span>
              <span className="pa-step-label">{stage.label}</span>
            </button>
          ))}
        </div>
      </section>

      <div className="pa-grid-2" style={{ alignItems: "start" }}>
        {/* Pending Items / Blockers */}
        <section className="pa-section-panel">
          <div>
            <span className="pa-kicker">Items Requiring Attention</span>
            <h3 style={{ fontSize: 16, fontWeight: 500, marginTop: 2 }}>
              {blockers.length === 0 ? "No open blockers" : `${blockers.length} active item${blockers.length === 1 ? "" : "s"}`}
            </h3>
          </div>

          {blockers.length === 0 ? (
            <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13.5, color: "var(--pa-ok)" }}>
              <CheckCircle2 size={15} />
              <span>All required workflow checks are currently clear.</span>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column" }}>
              {blockers.map((item, idx) => (
                <div
                  key={item.label}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 12,
                    padding: "10px 0",
                    borderTop: idx === 0 ? "none" : "1px solid var(--pa-line)",
                  }}
                >
                  <div style={{ display: "flex", gap: 9, alignItems: "flex-start" }}>
                    <ShieldAlert size={15} style={{ color: "var(--pa-warn)", flexShrink: 0, marginTop: 2 }} />
                    <div>
                      <div style={{ fontSize: 13.5, fontWeight: 500 }}>{item.label}</div>
                      <div style={{ fontSize: 12.5, color: "var(--pa-t2)", marginTop: 2 }}>
                        {item.detail}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="pa-btn small"
                    onClick={() => onNavigateTab(item.tab)}
                  >
                    Open
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Tender Details */}
        <section className="pa-section-panel">
          <div>
            <span className="pa-kicker">Tender Record</span>
            <h3 style={{ fontSize: 16, fontWeight: 500, marginTop: 2 }}>Summary details</h3>
          </div>

          <dl
            style={{
              display: "grid",
              gridTemplateColumns: "150px 1fr",
              gap: "10px 12px",
              fontSize: 13,
            }}
          >
            <dt style={{ color: "var(--pa-mute)" }}>Reference</dt>
            <dd className="pa-num">{c.referenceNumber}</dd>

            <dt style={{ color: "var(--pa-mute)" }}>Procuring entity</dt>
            <dd>{c.procuringEntity || profile.authority}</dd>

            <dt style={{ color: "var(--pa-mute)" }}>Category</dt>
            <dd>{c.procurementCategory || "Pharmaceuticals & Essential Medicines"}</dd>

            <dt style={{ color: "var(--pa-mute)" }}>Country &amp; currency</dt>
            <dd>
              {profile.name} ({c.currency})
            </dd>

            <dt style={{ color: "var(--pa-mute)" }}>Deadline</dt>
            <dd className="pa-num">{c.bidDeadline}</dd>

            <dt style={{ color: "var(--pa-mute)" }}>Criteria version</dt>
            <dd className="pa-num">
              v{c.criteriaVersion ?? 1} · {c.requirements.length} criteria (
              {c.requirementsLocked ? "Locked" : "Draft"})
            </dd>

            <dt style={{ color: "var(--pa-mute)" }}>Evaluation version</dt>
            <dd className="pa-num">
              {c.evaluationVersion ? `v${c.evaluationVersion}` : "Not yet run"} ·{" "}
              {c.bidders.length} bidder{c.bidders.length === 1 ? "" : "s"}
            </dd>

            <dt style={{ color: "var(--pa-mute)" }}>Committee members</dt>
            <dd>
              {c.committeeMembers?.length
                ? c.committeeMembers.map((m) => m.name).join(", ")
                : "Default institutional committee"}
            </dd>
          </dl>
        </section>
      </div>

      {/* Compact Recent Case History */}
      <section className="pa-section-panel">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <div>
            <span className="pa-kicker">Audit Trail</span>
            <h3 style={{ fontSize: 16, fontWeight: 500, marginTop: 2 }}>
              Recent events ({caseAudit.length})
            </h3>
          </div>
          <Link href="/app/audit" className="pa-btn small">
            Open Full Audit Log
          </Link>
        </div>

        {caseAudit.length === 0 ? (
          <p style={{ fontSize: 13, color: "var(--pa-mute)" }}>No audit events logged yet.</p>
        ) : (
          <div className="pa-table-wrap">
            <table className="pa-table">
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Actor</th>
                  <th>Timestamp</th>
                  <th>Digest</th>
                </tr>
              </thead>
              <tbody>
                {[...caseAudit]
                  .reverse()
                  .slice(0, 5)
                  .map((entry) => (
                    <tr key={entry.seq}>
                      <td className="pa-num" style={{ fontSize: 12 }}>
                        {entry.action}
                      </td>
                      <td>{entry.actor}</td>
                      <td className="pa-num" style={{ fontSize: 12 }}>
                        {entry.timestamp.slice(0, 19).replace("T", " ")}
                      </td>
                      <td className="pa-num" style={{ fontSize: 11, color: "var(--pa-mute)" }}>
                        {entry.hash.slice(0, 16)}…
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
