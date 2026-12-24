"use client";

import { useState, type ChangeEvent } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Play,
  ShieldAlert,
  Sparkles,
  Upload,
} from "lucide-react";
import {
  executeGeminiAiAssist,
  importReferencePricesCsvToCase,
  runCaseDeterministicEvaluation,
} from "@/lib/bidbox/client-store";
import {
  buildPriceComparisonTable,
  evaluatePriceSchedule,
  formatMoney,
} from "@/lib/bidbox/math";
import type {
  BidBoxCase,
  ComplianceCell,
  ComplianceStatus,
} from "@/lib/bidbox/types";
import {
  getDisplayReviewStatus,
  groupRequirementToEvaluationTab,
  type EvaluationGroupId,
  type WorkspaceTabId,
} from "@/lib/bidbox/workflow";
import { CaseSupplierHistoryTab } from "./case-tabs-math";
import { CaseResearchAndExplainTab } from "./case-tabs-research";
import { HelpTip } from "./help-tip";
import { PriceDistributionChart } from "./price-distribution-chart";

const STATUS_BADGE: Record<ComplianceStatus, string> = {
  Met: "pa-badge ok",
  "Not met": "pa-badge bad",
  Missing: "pa-badge warn",
  Unclear: "pa-badge warn",
};

const EVAL_GROUPS: Array<{ id: EvaluationGroupId; label: string }> = [
  { id: "eligibility", label: "Document & Eligibility" },
  { id: "pharma_tech", label: "Pharma & Technical" },
  { id: "financial", label: "Financial Verification" },
  { id: "dates", label: "Certificates & Dates" },
  { id: "anomalies", label: "Pricing Anomalies" },
];

export function CaseEvaluationTab({
  c,
  geminiConfigured,
  groqConfigured,
  searxngConfigured,
  onCaseUpdated,
  onOpenEvidence,
  onNavigateTab,
}: {
  c: BidBoxCase;
  geminiConfigured: boolean;
  groqConfigured: boolean;
  searxngConfigured: boolean;
  onCaseUpdated: (next: BidBoxCase, notice?: string) => void;
  onOpenEvidence: (cell: ComplianceCell) => void;
  onNavigateTab: (tab: WorkspaceTabId) => void;
}) {
  const [group, setGroup] = useState<EvaluationGroupId>(
    c.mode === "post-award" ? "financial" : "eligibility",
  );
  const [selectedAiBidderId, setSelectedAiBidderId] = useState<string>(
    c.bidders[0]?.id ?? "",
  );
  const [busy, setBusy] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [showContext, setShowContext] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sortedBidders = [...c.bidders].sort(
    (a, b) => a.submissionOrder - b.submissionOrder,
  );

  const priceEval = evaluatePriceSchedule(c.priceLineItems, c.bidders, c.currency);
  const comparisonRows = buildPriceComparisonTable({
    items: priceEval.recomputedItems,
    bidders: c.bidders,
    referencePrices: c.referencePrices,
    pastAwards: c.supplierAwards,
    targetCurrency: c.currency,
  });

  const reqsByGroup = {
    eligibility: c.requirements.filter((r) => groupRequirementToEvaluationTab(r) === "eligibility"),
    pharma_tech: c.requirements.filter((r) => groupRequirementToEvaluationTab(r) === "pharma_tech"),
    dates: c.requirements.filter((r) => groupRequirementToEvaluationTab(r) === "dates"),
    financial: c.requirements.filter((r) => groupRequirementToEvaluationTab(r) === "financial"),
  };

  async function handleRunEvaluation() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const updated = await runCaseDeterministicEvaluation(c.id);
      onCaseUpdated(
        updated,
        `Completed Evaluation v${updated.evaluationVersion ?? 1} across ${updated.complianceCells.length} criterion checks with verbatim quotes.`,
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  async function handleAiReading() {
    if (aiBusy || !selectedAiBidderId) return;
    setAiBusy(true);
    setError(null);
    try {
      const res = await executeGeminiAiAssist({
        caseId: c.id,
        task: "match_compliance",
        bidderId: selectedAiBidderId,
      });
      onCaseUpdated(res.updatedCase, res.message);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setAiBusy(false);
    }
  }

  async function handleRefCsvUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const text = await file.text();
      const res = await importReferencePricesCsvToCase(c.id, text);
      onCaseUpdated(
        res.updatedCase,
        `Imported ${res.importedCount} reference price row(s).`,
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  }

  if (!c.requirementsLocked && c.mode !== "post-award") {
    return (
      <div className="pa-empty-state">
        <span className="pa-kicker">Criteria Lock Required</span>
        <h2 style={{ fontSize: 19, fontWeight: 500 }}>
          Lock official tender criteria before running evaluation.
        </h2>
        <p style={{ fontSize: 13.5, color: "var(--pa-t2)", maxWidth: "56ch" }}>
          BidBox ensures all bidders are checked against the same confirmed, locked criteria baseline.
        </p>
        <button
          type="button"
          className="pa-btn primary"
          onClick={() => onNavigateTab("criteria")}
        >
          Go to Tender Criteria
        </button>
      </div>
    );
  }

  const renderMatrixForReqs = (reqs: BidBoxCase["requirements"], emptyLabel: string) => {
    if (reqs.length === 0) {
      return (
        <p style={{ fontSize: 13.5, color: "var(--pa-mute)" }}>{emptyLabel}</p>
      );
    }
    if (sortedBidders.length === 0) {
      return (
        <div className="pa-empty-state" style={{ padding: "18px" }}>
          <p style={{ fontSize: 13.5, color: "var(--pa-t2)" }}>
            Add participating bidders and upload submission files before evaluating criteria.
          </p>
          <button
            type="button"
            className="pa-btn small primary"
            onClick={() => onNavigateTab("bidders")}
          >
            Go to Bidders
          </button>
        </div>
      );
    }
    return (
      <div className="pa-table-wrap">
        <table className="pa-table">
          <thead>
            <tr>
              <th style={{ minWidth: 230 }}>Criterion</th>
              {sortedBidders.map((b) => (
                <th key={b.id}>
                  #{b.submissionOrder} {b.companyName}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {reqs.map((req) => (
              <tr key={req.id}>
                <td>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span className="pa-badge accent">{req.code}</span>
                    <span style={{ fontSize: 11.5, color: "var(--pa-mute)" }}>{req.category}</span>
                  </div>
                  <div style={{ fontSize: 13, fontWeight: 500, marginTop: 4, color: "var(--pa-fg)" }}>
                    {req.title}
                  </div>
                  <div className="pa-num" style={{ fontSize: 11, color: "var(--pa-mute)", marginTop: 2 }}>
                    Tender p.{req.page}
                  </div>
                </td>
                {sortedBidders.map((b) => {
                  const cell = c.complianceCells.find(
                    (cl) => cl.requirementId === req.id && cl.bidderId === b.id,
                  );
                  if (!cell) {
                    return (
                      <td key={b.id} style={{ fontSize: 12, color: "var(--pa-mute)" }}>
                        Not evaluated
                      </td>
                    );
                  }
                  const reviewSt = getDisplayReviewStatus(cell);
                  return (
                    <td key={b.id}>
                      <button
                        type="button"
                        onClick={() => onOpenEvidence(cell)}
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "flex-start",
                          gap: 4,
                          padding: "7px 8px",
                          borderRadius: 4,
                          border: "1px solid var(--pa-line)",
                          background: "var(--pa-bg)",
                          width: "100%",
                          textAlign: "left",
                          cursor: "pointer",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: 4, flexWrap: "wrap" }}>
                          <span className={STATUS_BADGE[cell.status]}>{cell.status}</span>
                          {cell.promptInjectionFlag ? (
                            <span className="pa-badge bad" title={cell.promptInjectionFlag.message}>
                              <AlertTriangle size={10} />
                            </span>
                          ) : null}
                        </div>
                        <span className="pa-num" style={{ fontSize: 10.5, color: "var(--pa-mute)" }}>
                          {cell.evidence ? `p.${cell.evidence.page}` : "No quote"} · {reviewSt}
                        </span>
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {/* Evaluation Action Header */}
      <section className="pa-section-panel" data-tour="ws-evaluation">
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
              Deterministic Math &amp; Evidence-Linked Checks
              {c.evaluationVersion ? ` · v${c.evaluationVersion}` : ""}
              <HelpTip
                label="About automated evaluation"
                text="Arithmetic, dates, and price outlier statistics run in deterministic code. Any optional AI-assisted readings still require human verification against verbatim page quotes."
              />
            </span>
            <h2 style={{ fontSize: 18, fontWeight: 500, marginTop: 2 }}>
              Evaluation Findings
            </h2>
            <p style={{ fontSize: 13, color: "var(--pa-t2)", marginTop: 2 }}>
              Select any cell to compare the official tender requirement against the cited bidder
              excerpt side by side. Bidders appear strictly in submission order.
            </p>
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <button
              type="button"
              className="pa-btn primary small"
              onClick={handleRunEvaluation}
              disabled={busy || sortedBidders.length === 0}
            >
              <Play size={13} />
              {busy ? "Evaluating…" : "Run Evaluation"}
            </button>

            {sortedBidders.length > 0 && geminiConfigured ? (
              <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                <select
                  className="pa-select"
                  style={{ height: 28, fontSize: 11.5, minWidth: 165 }}
                  value={selectedAiBidderId}
                  onChange={(e) => setSelectedAiBidderId(e.target.value)}
                >
                  {sortedBidders.map((b) => (
                    <option key={b.id} value={b.id}>
                      #{b.submissionOrder} {b.companyName}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="pa-btn small"
                  onClick={handleAiReading}
                  disabled={aiBusy}
                >
                  <Sparkles size={13} />
                  {aiBusy ? "Reading…" : "AI Document Check"}
                </button>
              </div>
            ) : null}
          </div>
        </div>

        {error ? (
          <div className="pa-badge bad" style={{ padding: "8px 10px", textTransform: "none", fontSize: 12 }}>
            {error}
          </div>
        ) : null}

        {c.promptInjections.length > 0 ? (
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
                {c.promptInjections.length} untrusted document instruction alert(s)
              </strong>
              <p style={{ marginTop: 3 }}>
                Uploaded bidder text attempted to instruct the evaluator and was quarantined for
                human review in the Review Queue.
              </p>
            </div>
          </div>
        ) : null}

        {/* 5 Structured Evaluation Sub-Groups */}
        <div className="pa-filter-tabs" style={{ marginBottom: 0 }}>
          {EVAL_GROUPS.map((g) => {
            let count = 0;
            if (g.id === "eligibility") count = reqsByGroup.eligibility.length;
            if (g.id === "pharma_tech") count = reqsByGroup.pharma_tech.length;
            if (g.id === "dates") count = reqsByGroup.dates.length;
            if (g.id === "financial") count = priceEval.findings.length;
            if (g.id === "anomalies") {
              count = comparisonRows.reduce(
                (acc, r) =>
                  acc +
                  r.bidders.filter(
                    (b) => b.status === "Unusually high" || b.status === "Unusually low",
                  ).length,
                0,
              );
            }
            return (
              <button
                key={g.id}
                type="button"
                className={`pa-filter-tab${group === g.id ? " is-active" : ""}`}
                onClick={() => setGroup(g.id)}
              >
                {g.label}
                {count > 0 ? <span className="pa-ws-count">{count}</span> : null}
              </button>
            );
          })}
        </div>

        {/* Group 1: Document & Eligibility */}
        {group === "eligibility"
          ? renderMatrixForReqs(
              reqsByGroup.eligibility,
              "No registration or administrative criteria defined in the locked baseline.",
            )
          : null}

        {/* Group 2: Pharmaceutical & Technical */}
        {group === "pharma_tech"
          ? renderMatrixForReqs(
              reqsByGroup.pharma_tech,
              "No pharmaceutical, GMP, delivery, or technical criteria defined in the locked baseline.",
            )
          : null}

        {/* Group 3: Financial Verification (Deterministic Math) */}
        {group === "financial" ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {priceEval.findings.length === 0 ? (
              <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13.5, color: "var(--pa-ok)" }}>
                <CheckCircle2 size={15} />
                <span>
                  All parsed Quantity × Unit Price line totals and currencies match computed values.
                </span>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {priceEval.findings.map((f) => (
                  <div
                    key={f.id}
                    style={{
                      border: "1px solid rgba(158, 98, 0, 0.35)",
                      background: "var(--pa-warn-soft)",
                      borderRadius: 6,
                      padding: 12,
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600, fontSize: 13 }}>
                      <AlertTriangle size={14} style={{ color: "var(--pa-warn)" }} />
                      <span>
                        Submission #{f.submissionOrder} ({f.companyName}) — {f.itemName}
                      </span>
                    </div>
                    <p style={{ fontSize: 13, marginTop: 4 }}>{f.proposedCorrection}</p>
                    <p className="pa-num" style={{ fontSize: 11.5, color: "var(--pa-t2)", marginTop: 4 }}>
                      Evidence: {f.evidence.documentName}, p.{f.evidence.page} — &ldquo;
                      {f.evidence.exactQuote}&rdquo;
                    </p>
                  </div>
                ))}
              </div>
            )}

            <div className="pa-table-wrap">
              <table className="pa-table">
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Bidder</th>
                    <th>Stated Total</th>
                    <th>Computed Total</th>
                    <th>Currencies</th>
                    <th>Arithmetic Check</th>
                  </tr>
                </thead>
                <tbody>
                  {priceEval.bidderTotals.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ color: "var(--pa-mute)" }}>
                        No structured price schedule lines detected yet.
                      </td>
                    </tr>
                  ) : (
                    priceEval.bidderTotals.map((bt) => (
                      <tr key={bt.bidderId}>
                        <td className="pa-num">#{bt.submissionOrder}</td>
                        <td>{bt.companyName}</td>
                        <td className="pa-num">{formatMoney(bt.statedGrandTotal, c.currency)}</td>
                        <td className="pa-num">{formatMoney(bt.computedGrandTotal, c.currency)}</td>
                        <td className="pa-num">{bt.currencies.join(", ") || "—"}</td>
                        <td>
                          {bt.hasMismatch || bt.hasMixedCurrency ? (
                            <span className="pa-badge warn">Needs committee review</span>
                          ) : (
                            <span className="pa-badge ok">Verified math</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {reqsByGroup.financial.length > 0
              ? renderMatrixForReqs(reqsByGroup.financial, "")
              : null}
          </div>
        ) : null}

        {/* Group 4: Certificates & Dates */}
        {group === "dates"
          ? renderMatrixForReqs(
              reqsByGroup.dates,
              "No date-expiry or deadline-bound certificate criteria defined in the locked baseline.",
            )
          : null}

        {/* Group 5: Pricing Anomalies (MAD) */}
        {group === "anomalies" ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <p style={{ fontSize: 13, color: "var(--pa-t2)" }}>
                Median &amp; MAD outlier checks highlight unusually high or low unit quotes for
                human verification. No ranking or award preference is implied.
              </p>
              <label className="pa-btn small" style={{ cursor: "pointer" }}>
                <Upload size={13} />
                <span>Upload Reference Prices CSV</span>
                <input
                  type="file"
                  accept=".csv,.txt"
                  onChange={handleRefCsvUpload}
                  style={{ display: "none" }}
                  disabled={busy}
                />
              </label>
            </div>

            {comparisonRows.length === 0 ? (
              <p style={{ fontSize: 13, color: "var(--pa-mute)" }}>
                Upload bidder price schedules or a reference price CSV to evaluate outliers.
              </p>
            ) : (
              <>
                <PriceDistributionChart rows={comparisonRows} currency={c.currency} />
                {comparisonRows.map((row) => (
                  <div
                    key={row.itemCode + row.itemName}
                    style={{
                      border: "1px solid var(--pa-line)",
                      borderRadius: 6,
                      padding: 12,
                      background: "var(--pa-bg)",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        flexWrap: "wrap",
                        gap: 8,
                        marginBottom: 8,
                      }}
                    >
                      <strong style={{ fontSize: 13.5 }}>
                        {row.itemName}{" "}
                        <span className="pa-num" style={{ fontSize: 11.5, color: "var(--pa-mute)" }}>
                          ({row.itemCode})
                        </span>
                      </strong>
                      <span className="pa-num" style={{ fontSize: 11.5, color: "var(--pa-t2)" }}>
                        Median:{" "}
                        {row.median !== null
                          ? formatMoney(row.median, row.currency)
                          : "Insufficient data"}{" "}
                        · MAD: {row.mad !== null ? formatMoney(row.mad, row.currency) : "—"}
                      </span>
                    </div>
                    <div className="pa-table-wrap">
                      <table className="pa-table">
                        <thead>
                          <tr>
                            <th>Order</th>
                            <th>Bidder</th>
                            <th>Quoted Unit Price</th>
                            <th>Observation</th>
                            <th>Note</th>
                          </tr>
                        </thead>
                        <tbody>
                          {row.bidders.map((b) => (
                            <tr key={b.bidderId}>
                              <td className="pa-num">#{b.submissionOrder}</td>
                              <td>{b.companyName}</td>
                              <td className="pa-num">{formatMoney(b.unitPrice, b.currency)}</td>
                              <td>
                                <span
                                  className={
                                    b.status === "Unusually high" || b.status === "Unusually low"
                                      ? "pa-badge warn"
                                      : b.status === "Not enough comparisons"
                                        ? "pa-badge"
                                        : "pa-badge ok"
                                  }
                                >
                                  {b.status}
                                </span>
                              </td>
                              <td style={{ fontSize: 12.5 }}>{b.note}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </>
            )}
          </div>
        ) : null}
      </section>

      {/* Collapsible Supporting Context (Supplier History & Research) */}
      <section className="pa-section-panel">
        <button
          type="button"
          onClick={() => setShowContext((v) => !v)}
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            width: "100%",
            background: "transparent",
            border: 0,
            padding: 0,
            cursor: "pointer",
            textAlign: "left",
            color: "var(--pa-fg)",
          }}
        >
          <div>
            <span className="pa-kicker">Supporting Context (Optional)</span>
            <h3 style={{ fontSize: 15.5, fontWeight: 500, marginTop: 2 }}>
              Supplier delivery history &amp; plain-language briefs
            </h3>
          </div>
          {showContext ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
        </button>

        {showContext ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 18, paddingTop: 10 }}>
            <CaseSupplierHistoryTab c={c} onCaseUpdated={onCaseUpdated} />
            <CaseResearchAndExplainTab
              c={c}
              groqConfigured={groqConfigured}
              searxngConfigured={searxngConfigured}
              onCaseUpdated={onCaseUpdated}
            />
          </div>
        ) : null}
      </section>
    </div>
  );
}
