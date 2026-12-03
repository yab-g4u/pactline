"use client";

import { Fragment, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Lock,
  Play,
  Plus,
  ShieldAlert,
  Sparkles,
  Trash2,
  Unlock,
  X,
} from "lucide-react";
import {
  executeGeminiAiAssist,
  executeGroqExplainability,
  runCaseDeterministicEvaluation,
  submitLockRequirementsGate,
  unlockRequirementsGate,
  updateCaseRequirements,
  updateCellHumanOverride,
} from "@/lib/bidbox/client-store";
import { buildDeterministicCellExplanation } from "@/lib/bidbox/explainable-ai";
import { canSubmitGate } from "@/lib/bidbox/policy";
import type {
  BidBoxCase,
  ComplianceCell,
  ComplianceStatus,
  PageReadability,
  Requirement,
  RequirementCategory,
  RequirementCheckType,
} from "@/lib/bidbox/types";
import { UploadAndAnalyzePanel } from "./upload-analyze-panel";

function HighlightedPageText({ text, quote }: { text: string; quote?: string | null }) {
  if (!text) {
    return (
      <span style={{ color: "var(--pa-mute)", fontStyle: "italic" }}>
        No machine-readable text extracted on this page (image-only scan).
      </span>
    );
  }
  const cleanQuote = quote?.trim();
  if (!cleanQuote) return <>{text}</>;

  const idx = text.indexOf(cleanQuote);
  if (idx < 0) return <>{text}</>;

  const before = text.slice(0, idx);
  const match = text.slice(idx, idx + cleanQuote.length);
  const after = text.slice(idx + cleanQuote.length);

  return (
    <>
      {before}
      <mark
        style={{
          background: "rgba(79, 93, 224, 0.22)",
          color: "inherit",
          padding: "1px 3px",
          borderRadius: 2,
          borderBottom: "2px solid var(--pa-ac)",
        }}
      >
        {match}
      </mark>
      {after}
    </>
  );
}

const READABILITY_CLASS: Record<PageReadability, string> = {
  Readable: "pa-badge ok",
  "Low confidence": "pa-badge warn",
  Unreadable: "pa-badge bad",
};

const STATUS_CELL_BADGE: Record<ComplianceStatus, string> = {
  Met: "pa-badge ok",
  "Not met": "pa-badge bad",
  Missing: "pa-badge warn",
  Unclear: "pa-badge",
};

export function CaseUploadAndPagesTab({
  c,
  onCaseUpdated,
  onNavigateTab,
}: {
  c: BidBoxCase;
  onCaseUpdated: (next: BidBoxCase, notice?: string) => void;
  onNavigateTab?: (tab: "requirements" | "matrix" | "math" | "history" | "report") => void;
}) {
  const [expandedDocId, setExpandedDocId] = useState<string | null>(c.documents[0]?.id ?? null);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <UploadAndAnalyzePanel
        lockedCaseId={c.id}
        title="Upload & Analyze Tender, Bid, or CSV Files"
        subtitle="Drag & drop PDFs or CSVs (price schedules, reference price lists, or delivery logs). Every uploaded file is redacted, checked, and summarized below."
        onNavigateTab={onNavigateTab}
        onAnalyzed={(updated, summary) => {
          setExpandedDocId(updated.documents[updated.documents.length - 1]?.id ?? null);
          onCaseUpdated(updated, summary.plainSummary);
        }}
      />

      <div className="pa-card">
        <span className="pa-kicker">Per-Page Readability &amp; PII Redaction</span>
        <h2 style={{ fontSize: 18, fontWeight: 500 }}>
          Case Documents ({c.documents.length})
        </h2>

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {c.documents.map((doc) => {
            const expanded = expandedDocId === doc.id;
            const unreadableCount = doc.pages.filter((p) => p.readability !== "Readable").length;
            return (
              <div
                key={doc.id}
                style={{
                  border: "1px solid var(--pa-line)",
                  borderRadius: 6,
                  background: "var(--pa-bg)",
                  overflow: "hidden",
                }}
              >
                <button
                  type="button"
                  onClick={() => setExpandedDocId(expanded ? null : doc.id)}
                  style={{
                    width: "100%",
                    padding: "12px 14px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                    textAlign: "left",
                    flexWrap: "wrap",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <strong style={{ fontSize: 14 }}>{doc.filename}</strong>
                    <span className="pa-badge">{doc.role}</span>
                    {doc.synthetic ? <span className="pa-badge warn">Synthetic</span> : null}
                    <span className="pa-num" style={{ fontSize: 11.5, color: "var(--pa-mute)" }}>
                      {doc.pages.length} page(s) · {doc.redactedCount} personal item(s) redacted
                    </span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    {unreadableCount > 0 ? (
                      <span className="pa-badge bad">
                        {unreadableCount} Unreadable page(s)
                      </span>
                    ) : (
                      <span className="pa-badge ok">All pages readable</span>
                    )}
                    <Eye size={14} style={{ color: "var(--pa-mute)" }} />
                  </div>
                </button>

                {expanded ? (
                  <div
                    style={{
                      borderTop: "1px solid var(--pa-line)",
                      padding: 14,
                      display: "flex",
                      flexDirection: "column",
                      gap: 12,
                    }}
                  >
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", fontSize: 12 }}>
                      <span className="pa-badge">Emails redacted: {doc.redactionSummary.emails}</span>
                      <span className="pa-badge">Phones redacted: {doc.redactionSummary.phones}</span>
                      <span className="pa-badge">IDs redacted: {doc.redactionSummary.ids}</span>
                      <span className="pa-badge">Names redacted: {doc.redactionSummary.names}</span>
                    </div>

                    {doc.pages.map((p) => (
                      <div
                        key={p.pageNumber}
                        style={{
                          border: "1px solid var(--pa-line)",
                          borderRadius: 4,
                          padding: 12,
                          background: "var(--pa-surface)",
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            marginBottom: 8,
                            gap: 8,
                            flexWrap: "wrap",
                          }}
                        >
                          <span className="pa-num" style={{ fontWeight: 600, fontSize: 12 }}>
                            Page {p.pageNumber} ({p.charCount} chars)
                          </span>
                          <span className={READABILITY_CLASS[p.readability]}>
                            {p.readability}
                          </span>
                        </div>
                        {p.note ? (
                          <div
                            style={{
                              fontSize: 12,
                              color: "var(--pa-warn)",
                              marginBottom: 6,
                            }}
                          >
                            {p.note}
                          </div>
                        ) : null}
                        <pre
                          style={{
                            fontFamily: "var(--pa-mono)",
                            fontSize: 11.5,
                            lineHeight: 1.55,
                            whiteSpace: "pre-wrap",
                            color: "var(--pa-t1)",
                          }}
                        >
                          <HighlightedPageText text={p.text} />
                        </pre>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function CaseRequirementsTab({
  c,
  geminiConfigured,
  onCaseUpdated,
}: {
  c: BidBoxCase;
  geminiConfigured: boolean;
  onCaseUpdated: (next: BidBoxCase, notice?: string) => void;
}) {
  const [name, setName] = useState(c.gates.lock_requirements?.name ?? "");
  const [role, setRole] = useState(c.gates.lock_requirements?.role ?? "");
  const [reason, setReason] = useState(c.gates.lock_requirements?.reason ?? "");
  const [busy, setBusy] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Add requirement by committee form
  const [newTitle, setNewTitle] = useState("");
  const [newCategory, setNewCategory] = useState<RequirementCategory>("Custom");
  const [newCheckType, setNewCheckType] = useState<RequirementCheckType>("document_present");
  const [newKeyword, setNewKeyword] = useState("");
  const [newThreshold, setNewThreshold] = useState("");
  const [newAddedReason, setNewAddedReason] = useState("");

  const gateValid = canSubmitGate(name, role);

  async function handleExtractAi() {
    if (aiBusy) return;
    setAiBusy(true);
    setError(null);
    try {
      const res = await executeGeminiAiAssist({
        caseId: c.id,
        task: "extract_requirements",
      });
      onCaseUpdated(res.updatedCase, res.message);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setAiBusy(false);
    }
  }

  async function handleAddRequirement(e: FormEvent) {
    e.preventDefault();
    if (!newTitle.trim() || !newAddedReason.trim()) {
      setError("Title and committee reason are required when adding a rule.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const tenderDoc = c.documents.find((d) => d.role === "tender") ?? c.documents[0];
      const nextReq: Requirement = {
        id: `req_comm_${Date.now().toString(36)}`,
        code: `REQ-${String(c.requirements.length + 1).padStart(2, "0")}`,
        title: newTitle.trim(),
        category: newCategory,
        checkType: newCheckType,
        keywordHint: newKeyword.trim() || newTitle.trim(),
        thresholdValue: newThreshold.trim() || undefined,
        documentName: tenderDoc?.filename ?? "committee-addendum",
        page: 1,
        exactQuote: `Added by committee — ${newAddedReason.trim()}`,
        verifiedQuote: true,
        addedByCommittee: true,
        addedReason: newAddedReason.trim(),
      };
      const updated = await updateCaseRequirements(
        c.id,
        [...c.requirements, nextReq],
        "committee_add_requirement",
      );
      setNewTitle("");
      setNewKeyword("");
      setNewThreshold("");
      setNewAddedReason("");
      onCaseUpdated(updated, `Added requirement ${nextReq.code} (tagged Added by committee).`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  async function handleRemoveReq(reqId: string) {
    setBusy(true);
    setError(null);
    try {
      const updated = await updateCaseRequirements(
        c.id,
        c.requirements.filter((r) => r.id !== reqId),
        "remove_requirement",
      );
      onCaseUpdated(updated, "Removed requirement from unlocked list.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  async function handleLockGate(e: FormEvent) {
    e.preventDefault();
    if (!gateValid || busy) return;
    setBusy(true);
    setError(null);
    try {
      const updated = await submitLockRequirementsGate(c.id, { name, role, reason });
      onCaseUpdated(
        updated,
        `Gate (a) locked by ${name} (${role}). You can now evaluate submissions in the Compliance Matrix.`,
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  async function handleUnlock() {
    setBusy(true);
    setError(null);
    try {
      const updated = await unlockRequirementsGate(
        c.id,
        name || "Committee Officer",
        "Committee unlocked rules to revise criteria before re-evaluating.",
      );
      onCaseUpdated(updated, "Requirements unlocked for editing. Re-lock Gate (a) before evaluating.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div className="pa-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
          <div>
            <span className="pa-kicker">Rule 3 — Tender Criteria Only</span>
            <h2 style={{ fontSize: 18, fontWeight: 500, marginTop: 4 }}>
              Extracted Requirements ({c.requirements.length})
            </h2>
            <p style={{ fontSize: 13, color: "var(--pa-t2)", marginTop: 3 }}>
              Review, edit, remove, or add rules before locking via Gate (a). BidBox never applies
              criteria outside the locked list.
            </p>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="pa-btn small"
              onClick={handleExtractAi}
              disabled={aiBusy || c.requirementsLocked || !geminiConfigured}
              title={
                geminiConfigured
                  ? "Extract cited clauses from uploaded tender with Gemini"
                  : "Set GEMINI_API_KEY on server to enable Gemini clause extraction"
              }
            >
              <Sparkles size={13.5} />
              {aiBusy ? "Extracting…" : "Extract from Tender with Gemini"}
            </button>
            {c.requirementsLocked ? (
              <button type="button" className="pa-btn small" onClick={handleUnlock} disabled={busy}>
                <Unlock size={13.5} />
                Unlock to Revise
              </button>
            ) : null}
          </div>
        </div>

        {error ? <div className="error-box">{error}</div> : null}

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {c.requirements.map((r) => (
            <div
              key={r.id}
              style={{
                border: "1px solid var(--pa-line)",
                borderRadius: 6,
                padding: 12,
                background: "var(--pa-bg)",
                display: "flex",
                justifyContent: "space-between",
                gap: 12,
                alignItems: "flex-start",
              }}
            >
              <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                  <span className="pa-badge accent">{r.code}</span>
                  <span className="pa-badge">{r.category}</span>
                  <span className="pa-badge">{r.checkType}</span>
                  {r.addedByCommittee ? (
                    <span className="pa-badge warn">Added by committee</span>
                  ) : null}
                </div>
                <strong style={{ fontSize: 14.5 }}>{r.title}</strong>
                <div className="pa-num" style={{ fontSize: 11.5, color: "var(--pa-t2)" }}>
                  Cite: {r.documentName}, p.{r.page} — &ldquo;{r.exactQuote}&rdquo;
                </div>
                {r.addedReason ? (
                  <div style={{ fontSize: 12, color: "var(--pa-warn)" }}>
                    Committee reason: {r.addedReason}
                  </div>
                ) : null}
              </div>

              {!c.requirementsLocked ? (
                <button
                  type="button"
                  className="pa-btn small"
                  onClick={() => handleRemoveReq(r.id)}
                  disabled={busy}
                  aria-label={`Remove ${r.code}`}
                >
                  <Trash2 size={13} />
                </button>
              ) : null}
            </div>
          ))}
        </div>

        {!c.requirementsLocked ? (
          <form
            onSubmit={handleAddRequirement}
            style={{
              borderTop: "1px solid var(--pa-line)",
              paddingTop: 14,
              marginTop: 6,
              display: "flex",
              flexDirection: "column",
              gap: 10,
            }}
          >
            <span className="pa-kicker">Add Rule by Committee (requires reason)</span>
            <div className="pa-grid-3">
              <input
                className="pa-input"
                placeholder="Requirement title"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                required
              />
              <select
                className="pa-select"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as RequirementCategory)}
              >
                <option value="Registration">Registration</option>
                <option value="Quality / GMP">Quality / GMP</option>
                <option value="Delivery">Delivery</option>
                <option value="Financial / Pricing">Financial / Pricing</option>
                <option value="Administrative">Administrative</option>
                <option value="Custom">Custom</option>
              </select>
              <select
                className="pa-select"
                value={newCheckType}
                onChange={(e) => setNewCheckType(e.target.value as RequirementCheckType)}
              >
                <option value="document_present">document_present</option>
                <option value="date_before_deadline">date_before_deadline</option>
                <option value="numeric_min">numeric_min</option>
                <option value="text_match">text_match</option>
              </select>
            </div>
            <div className="pa-grid-3">
              <input
                className="pa-input"
                placeholder="Keyword hint (comma-separated)"
                value={newKeyword}
                onChange={(e) => setNewKeyword(e.target.value)}
              />
              <input
                className="pa-input"
                placeholder="Threshold (date YYYY-MM-DD or min number)"
                value={newThreshold}
                onChange={(e) => setNewThreshold(e.target.value)}
              />
              <input
                className="pa-input"
                placeholder="Reason added by committee *"
                value={newAddedReason}
                onChange={(e) => setNewAddedReason(e.target.value)}
                required
              />
            </div>
            <div>
              <button type="submit" className="pa-btn small" disabled={busy}>
                <Plus size={13} />
                Add Committee Rule
              </button>
            </div>
          </form>
        ) : null}
      </div>

      <form onSubmit={handleLockGate} className="pa-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
          <div>
            <span className="pa-kicker">Named-Person Gate (a)</span>
            <h2 style={{ fontSize: 18, fontWeight: 500, marginTop: 4 }}>
              Lock Requirements Before Evaluation
            </h2>
          </div>
          {c.requirementsLocked && c.gates.lock_requirements ? (
            <span className="pa-badge ok">
              <CheckCircle2 size={12} />
              Locked by {c.gates.lock_requirements.name} ({c.gates.lock_requirements.role})
            </span>
          ) : (
            <span className="pa-badge warn">Unlocked — Evaluation blocked until locked</span>
          )}
        </div>

        <div className="pa-grid-3">
          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span className="pa-kicker">Named Officer *</span>
            <input
              className="pa-input"
              placeholder="Full name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={c.requirementsLocked}
              required
            />
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span className="pa-kicker">Committee Role *</span>
            <input
              className="pa-input"
              placeholder="e.g. Technical Evaluation Lead"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              disabled={c.requirementsLocked}
              required
            />
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span className="pa-kicker">Reason</span>
            <input
              className="pa-input"
              placeholder="Confirmed requirements match published tender"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              disabled={c.requirementsLocked}
            />
          </label>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <button
            type="submit"
            className="pa-btn primary"
            disabled={!gateValid || busy || c.requirementsLocked}
          >
            <Lock size={13.5} />
            {c.requirementsLocked
              ? "Requirements Locked"
              : busy
                ? "Locking…"
                : "Lock Requirements (Gate a)"}
          </button>
          {!c.requirementsLocked && !gateValid ? (
            <span style={{ fontSize: 12, color: "var(--pa-mute)" }}>
              Name and role must be filled to enable locking.
            </span>
          ) : null}
        </div>
      </form>
    </div>
  );
}

export function CaseComplianceMatrixTab({
  c,
  geminiConfigured,
  groqConfigured,
  onCaseUpdated,
  onGoToGateA,
}: {
  c: BidBoxCase;
  geminiConfigured: boolean;
  groqConfigured: boolean;
  onCaseUpdated: (next: BidBoxCase, notice?: string) => void;
  onGoToGateA: () => void;
}) {
  const [selectedCell, setSelectedCell] = useState<ComplianceCell | null>(
    c.complianceCells[0] ?? null,
  );
  const [selectedAiBidderId, setSelectedAiBidderId] = useState<string>(
    c.bidders[0]?.id ?? "",
  );
  const [overrideStatus, setOverrideStatus] = useState<ComplianceStatus>("Unclear");
  const [overrideNote, setOverrideNote] = useState("");
  const [overrideActor, setOverrideActor] = useState("Committee Reviewer");
  const [busy, setBusy] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [groqCellBusy, setGroqCellBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sortedBidders = [...c.bidders].sort(
    (a, b) => a.submissionOrder - b.submissionOrder,
  );

  async function handleRunDeterministic() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const updated = await runCaseDeterministicEvaluation(c.id);
      setSelectedCell(updated.complianceCells[0] ?? null);
      onCaseUpdated(
        updated,
        `Evaluated ${updated.complianceCells.length} compliance cells deterministically with verified page quotes.`,
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  async function handleRunAiForBidder() {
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

  async function handleExplainCellWithGroq(cell: ComplianceCell) {
    if (groqCellBusy) return;
    setGroqCellBusy(true);
    setError(null);
    const req = c.requirements.find((r) => r.id === cell.requirementId);
    const bidder = c.bidders.find((b) => b.id === cell.bidderId);
    try {
      const res = await executeGroqExplainability({
        caseId: c.id,
        subject: `${req?.code ?? cell.requirementId} — #${bidder?.submissionOrder ?? "?"} ${bidder?.companyName ?? cell.bidderId}`,
        question: `Explain why submission #${bidder?.submissionOrder ?? "?"} (${bidder?.companyName ?? cell.bidderId}) is marked "${cell.status}" on requirement ${req?.code ?? cell.requirementId} (${req?.title ?? ""}) in plain committee language.`,
      });
      onCaseUpdated(
        res.updatedCase,
        `Generated Groq plain-language explanation for ${req?.code ?? "finding"}.`,
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setGroqCellBusy(false);
    }
  }

  async function handleHumanOverride(e: FormEvent) {
    e.preventDefault();
    if (!selectedCell || busy) return;
    setBusy(true);
    setError(null);
    try {
      const updated = await updateCellHumanOverride({
        caseId: c.id,
        cellId: selectedCell.id,
        status: overrideStatus,
        humanNote: overrideNote,
        actor: overrideActor,
      });
      const refreshed = updated.complianceCells.find((cl) => cl.id === selectedCell.id) ?? null;
      setSelectedCell(refreshed);
      setOverrideNote("");
      onCaseUpdated(updated, `Recorded human committee review note on ${selectedCell.id}.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  if (!c.requirementsLocked) {
    return (
      <div className="pa-empty-state">
        <span className="pa-kicker">Gate (a) Required</span>
        <h2 style={{ fontSize: 20, fontWeight: 500 }}>
          Requirements must be locked before evaluating any bid.
        </h2>
        <p style={{ fontSize: 13.5, color: "var(--pa-t2)", maxWidth: "56ch" }}>
          BidBox enforces Rule 3: criteria come only from the tender document and require a named
          person to lock them before any submission can be checked.
        </p>
        <button type="button" className="pa-btn primary" onClick={onGoToGateA}>
          Go to Requirements &amp; Gate (a)
        </button>
      </div>
    );
  }

  const activeCell =
    (selectedCell && c.complianceCells.find((cl) => cl.id === selectedCell.id)) ||
    selectedCell;
  const activeReq = activeCell
    ? c.requirements.find((r) => r.id === activeCell.requirementId)
    : null;
  const activeBidder = activeCell
    ? c.bidders.find((b) => b.id === activeCell.bidderId)
    : null;
  const activeDoc = activeCell
    ? c.documents.find(
        (d) => d.filename === activeCell.evidence?.documentName || d.bidderId === activeCell.bidderId,
      )
    : null;
  const activePage = activeDoc?.pages.find(
    (p) => p.pageNumber === (activeCell?.evidence?.page ?? 1),
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="pa-card">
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
            <span className="pa-kicker">
              Rule 4 &amp; Rule 5 — Submission Order · Strictly 4 Statuses
            </span>
            <h2 style={{ fontSize: 18, fontWeight: 500, marginTop: 4 }}>
              Compliance Matrix
            </h2>
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <button
              type="button"
              className="pa-btn primary small"
              onClick={handleRunDeterministic}
              disabled={busy}
            >
              <Play size={13} />
              {busy ? "Evaluating…" : "Run Deterministic Check"}
            </button>

            {sortedBidders.length > 0 ? (
              <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                <select
                  className="pa-select"
                  style={{ width: 190, height: 28, fontSize: 11.5 }}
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
                  onClick={handleRunAiForBidder}
                  disabled={aiBusy || !geminiConfigured}
                  title={
                    geminiConfigured
                      ? "Run Gemini quote-verified compliance matching on selected bidder"
                      : "Set GEMINI_API_KEY on server to enable Gemini assistance"
                  }
                >
                  <Sparkles size={13} />
                  {aiBusy ? "Checking…" : "Gemini Match"}
                </button>
              </div>
            ) : null}
          </div>
        </div>

        {error ? <div className="error-box">{error}</div> : null}

        {c.promptInjections.length > 0 ? (
          <div
            style={{
              border: "1px solid rgba(196, 49, 49, 0.35)",
              background: "var(--pa-bad-soft)",
              borderRadius: 6,
              padding: 12,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600, color: "var(--pa-bad)", fontSize: 13 }}>
              <ShieldAlert size={15} />
              <span>Untrusted Document Warning</span>
            </div>
            {c.promptInjections.map((inj) => (
              <div key={inj.id} style={{ fontSize: 12.5, marginTop: 6 }}>
                <strong>{inj.label}</strong> — {inj.companyName} ({inj.documentName}, p.{inj.page}):{" "}
                <code>{inj.exactQuote}</code>
              </div>
            ))}
          </div>
        ) : null}

        <div className={`pa-market-split${activeCell ? " has-drawer" : ""}`}>
          <div className="pa-table-wrap">
            <table className="pa-table">
              <thead>
                <tr>
                  <th>Requirement</th>
                  {sortedBidders.map((b) => (
                    <th key={b.id}>
                      #{b.submissionOrder} {b.companyName}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {c.requirements.map((req) => (
                  <tr key={req.id}>
                    <td>
                      <div style={{ fontWeight: 600, fontSize: 12.5 }}>{req.code}</div>
                      <div style={{ fontSize: 12, color: "var(--pa-t2)", maxWidth: 230 }}>
                        {req.title}
                      </div>
                    </td>
                    {sortedBidders.map((b) => {
                      const cell = c.complianceCells.find(
                        (cl) => cl.requirementId === req.id && cl.bidderId === b.id,
                      );
                      const isSelected = activeCell?.id === cell?.id;
                      return (
                        <td key={b.id}>
                          {cell ? (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedCell(cell);
                                setOverrideStatus(cell.status);
                              }}
                              style={{
                                display: "flex",
                                flexDirection: "column",
                                alignItems: "flex-start",
                                gap: 4,
                                padding: 6,
                                borderRadius: 4,
                                border: isSelected
                                  ? "1px solid var(--pa-ac)"
                                  : "1px solid transparent",
                                background: isSelected ? "var(--pa-ac-soft)" : "transparent",
                                width: "100%",
                                textAlign: "left",
                              }}
                            >
                              <div style={{ display: "flex", alignItems: "center", gap: 4, flexWrap: "wrap" }}>
                                <span className={STATUS_CELL_BADGE[cell.status]}>
                                  {cell.status}
                                </span>
                                {cell.promptInjectionFlag ? (
                                  <span
                                    className="pa-badge bad"
                                    title={cell.promptInjectionFlag.message}
                                  >
                                    <AlertTriangle size={10} />
                                  </span>
                                ) : null}
                              </div>
                              <span className="pa-num" style={{ fontSize: 10.5, color: "var(--pa-mute)" }}>
                                {cell.evidence ? `p.${cell.evidence.page}` : "No quote"}
                              </span>
                            </button>
                          ) : (
                            <span style={{ fontSize: 12, color: "var(--pa-mute)" }}>
                              Not checked yet
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {activeCell ? (
            <aside
              className="pa-card"
              style={{
                borderColor: "var(--pa-line-strong)",
                background: "var(--pa-bg)",
              }}
              aria-label="Evidence Drawer"
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                <div>
                  <span className="pa-kicker">Evidence Drawer</span>
                  <h3 style={{ fontSize: 15, fontWeight: 600, marginTop: 4 }}>
                    {activeReq?.code} — #{activeBidder?.submissionOrder} {activeBidder?.companyName}
                  </h3>
                </div>
                <button
                  type="button"
                  className="pa-icon-btn"
                  onClick={() => setSelectedCell(null)}
                  aria-label="Close evidence drawer"
                >
                  <X size={14} />
                </button>
              </div>

              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <span className={STATUS_CELL_BADGE[activeCell.status]}>{activeCell.status}</span>
                <span className="pa-badge">{activeCell.method}</span>
                {activeCell.evidence ? (
                  <span className={activeCell.evidence.verifiedOnPage ? "pa-badge ok" : "pa-badge warn"}>
                    {activeCell.evidence.verifiedOnPage ? "Verified verbatim on page" : "Routed to human review"}
                  </span>
                ) : null}
              </div>

              <p style={{ fontSize: 13 }}>{activeCell.summary}</p>

              {(() => {
                const detXai = buildDeterministicCellExplanation(c, activeCell);
                return (
                  <div
                    style={{
                      border: "1px solid var(--pa-line)",
                      borderRadius: 4,
                      padding: 10,
                      background: "var(--pa-surface)",
                      display: "flex",
                      flexDirection: "column",
                      gap: 6,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 6,
                        flexWrap: "wrap",
                      }}
                    >
                      <span className="pa-kicker">Plain-Language Explanation (XAI)</span>
                      <button
                        type="button"
                        className="pa-btn small"
                        onClick={() => handleExplainCellWithGroq(activeCell)}
                        disabled={groqCellBusy || !groqConfigured}
                        title={
                          groqConfigured
                            ? "Ask Groq AI to expand this finding in plain natural language"
                            : "Set GROQ_API_KEY in Secrets to enable Groq AI explanations"
                        }
                      >
                        <Sparkles size={12} />
                        {groqCellBusy ? "Explaining…" : "Explain with Groq AI"}
                      </button>
                    </div>
                    <p style={{ fontSize: 12.5, color: "var(--pa-t1)" }}>
                      {detXai.plainSummary}
                    </p>
                    <div style={{ fontSize: 11.5, color: "var(--pa-t2)" }}>
                      <strong>Next step:</strong> {detXai.committeeNextStep}
                    </div>
                  </div>
                );
              })()}

              {activeCell.evidence ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <div className="pa-num" style={{ fontSize: 11.5, color: "var(--pa-ac)" }}>
                    {activeCell.evidence.documentName} · Page {activeCell.evidence.page}
                  </div>
                  <div
                    style={{
                      border: "1px solid var(--pa-line)",
                      borderRadius: 4,
                      padding: 10,
                      background: "var(--pa-surface)",
                      fontFamily: "var(--pa-mono)",
                      fontSize: 11,
                      lineHeight: 1.55,
                      whiteSpace: "pre-wrap",
                      maxHeight: 240,
                      overflowY: "auto",
                    }}
                  >
                    <HighlightedPageText
                      text={activePage?.text ?? ""}
                      quote={activeCell.evidence.exactQuote}
                    />
                  </div>
                </div>
              ) : null}

              <form
                onSubmit={handleHumanOverride}
                style={{
                  borderTop: "1px solid var(--pa-line)",
                  paddingTop: 12,
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                }}
              >
                <span className="pa-kicker">Committee Human Determination</span>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  <select
                    className="pa-select"
                    value={overrideStatus}
                    onChange={(e) => setOverrideStatus(e.target.value as ComplianceStatus)}
                  >
                    <option value="Met">Met</option>
                    <option value="Not met">Not met</option>
                    <option value="Missing">Missing</option>
                    <option value="Unclear">Unclear</option>
                  </select>
                  <input
                    className="pa-input"
                    placeholder="Reviewer name"
                    value={overrideActor}
                    onChange={(e) => setOverrideActor(e.target.value)}
                    required
                  />
                </div>
                <input
                  className="pa-input"
                  placeholder="Committee observation (logged to audit chain)"
                  value={overrideNote}
                  onChange={(e) => setOverrideNote(e.target.value)}
                />
                <button type="submit" className="pa-btn small primary" disabled={busy}>
                  Record Human Review
                </button>
              </form>
            </aside>
          ) : null}
        </div>
      </div>
    </div>
  );
}
