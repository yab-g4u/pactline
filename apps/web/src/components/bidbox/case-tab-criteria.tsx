"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import {
  CheckCircle2,
  FileUp,
  Lock,
  Plus,
  Sparkles,
  Trash2,
  Unlock,
} from "lucide-react";
import {
  analyzeAndIngestOfficerFiles,
  confirmOrAmendRequirement,
  executeGeminiAiAssist,
  submitLockRequirementsGate,
  unlockRequirementsGate,
  updateCaseRequirements,
} from "@/lib/bidbox/client-store";
import { canSubmitGate } from "@/lib/bidbox/policy";
import type {
  BidBoxCase,
  Requirement,
  RequirementCategory,
  RequirementCheckType,
  RequirementConfirmationStatus,
} from "@/lib/bidbox/types";
import { getRequirementConfidence } from "@/lib/bidbox/workflow";
import { HelpTip } from "./help-tip";

const CONFIRM_BADGE: Record<RequirementConfirmationStatus, string> = {
  Pending: "pa-badge",
  Confirmed: "pa-badge ok",
  Amended: "pa-badge accent",
  Rejected: "pa-badge bad",
};

export function CaseCriteriaTab({
  c,
  geminiConfigured,
  onCaseUpdated,
}: {
  c: BidBoxCase;
  geminiConfigured: boolean;
  onCaseUpdated: (next: BidBoxCase, notice?: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Editing an existing criterion
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editInterpretation, setEditInterpretation] = useState("");

  // Add criterion manually
  const [showAdd, setShowAdd] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newCategory, setNewCategory] = useState<RequirementCategory>("Quality / GMP");
  const [newCheckType, setNewCheckType] = useState<RequirementCheckType>("document_present");
  const [newKeyword, setNewKeyword] = useState("");
  const [newThreshold, setNewThreshold] = useState("");
  const [newAddedReason, setNewAddedReason] = useState("");

  // Gate (a) lock form
  const [lockName, setLockName] = useState(c.gates.lock_requirements?.name ?? "");
  const [lockRole, setLockRole] = useState(c.gates.lock_requirements?.role ?? "");
  const [lockReason, setLockReason] = useState(c.gates.lock_requirements?.reason ?? "");
  const [unlockReason, setUnlockReason] = useState("");
  const [showUnlock, setShowUnlock] = useState(false);

  const committee = c.committeeMembers ?? [];
  const tenderDocs = c.documents.filter((d) => d.role === "tender" || d.role === "contract");
  const gateValid = canSubmitGate(lockName, lockRole);

  async function handleTenderUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const buffer = await file.arrayBuffer();
      const res = await analyzeAndIngestOfficerFiles({
        caseId: c.id,
        files: [
          {
            name: file.name,
            type: file.type || "application/octet-stream",
            buffer,
            roleHint: c.mode === "post-award" ? "contract" : "tender",
          },
        ],
      });
      onCaseUpdated(
        res.updatedCase,
        `Uploaded ${file.name} and extracted ${res.summary.extractedRequirements.length} cited criteria.`,
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  }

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

  async function handleConfirmStatus(
    reqId: string,
    status: RequirementConfirmationStatus,
  ) {
    setBusy(true);
    setError(null);
    try {
      const updated = await confirmOrAmendRequirement({
        caseId: c.id,
        requirementId: reqId,
        confirmationStatus: status,
        actor: lockName || "Committee Officer",
      });
      onCaseUpdated(updated, `Marked criterion as ${status}.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveEdit(e: FormEvent, reqId: string) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const updated = await confirmOrAmendRequirement({
        caseId: c.id,
        requirementId: reqId,
        confirmationStatus: "Amended",
        title: editTitle,
        structuredInterpretation: editInterpretation,
        actor: lockName || "Committee Officer",
      });
      setEditingId(null);
      onCaseUpdated(updated, "Amended criterion interpretation and logged to audit trail.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  async function handleAddRequirement(e: FormEvent) {
    e.preventDefault();
    if (!newTitle.trim() || !newAddedReason.trim()) {
      setError("Criterion title and committee reason are required.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const tenderDoc = tenderDocs[0] ?? c.documents[0];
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
        confirmationStatus: "Confirmed",
        confidence: "High",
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
      setShowAdd(false);
      onCaseUpdated(updated, `Added ${nextReq.code} (tagged Added by committee).`);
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
      onCaseUpdated(updated, "Removed criterion from draft baseline.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  async function handleLock(e: FormEvent) {
    e.preventDefault();
    if (!gateValid || busy) return;
    setBusy(true);
    setError(null);
    try {
      const updated = await submitLockRequirementsGate(c.id, {
        name: lockName,
        role: lockRole,
        reason: lockReason,
      });
      onCaseUpdated(
        updated,
        `Criteria v${updated.criteriaVersion ?? 1} locked by ${lockName} (${lockRole}).`,
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  async function handleUnlock(e: FormEvent) {
    e.preventDefault();
    if (!unlockReason.trim()) {
      setError("Record an amendment reason before unlocking criteria.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const updated = await unlockRequirementsGate(
        c.id,
        lockName || "Committee Officer",
        unlockReason.trim(),
      );
      setShowUnlock(false);
      setUnlockReason("");
      onCaseUpdated(
        updated,
        `Criteria unlocked for amendment (now draft v${updated.criteriaVersion ?? 2}). Re-lock Gate (a) before evaluating.`,
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {/* Official Tender Document Upload */}
      <section className="pa-section-panel" data-tour="ws-criteria-upload">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
          <div>
            <span className="pa-kicker" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              Official Source Document
              <HelpTip
                label="About source documents"
                text="Upload the published tender notice or technical specification. Every criterion must link to an exact page quote from this document."
              />
            </span>
            <h2 style={{ fontSize: 17, fontWeight: 500, marginTop: 2 }}>
              Tender Notice &amp; Specifications
            </h2>
            <p style={{ fontSize: 13, color: "var(--pa-t2)", marginTop: 2 }}>
              Evaluation criteria are drawn solely from the official tender document or explicit
              committee additions.
            </p>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <label className="pa-btn small" style={{ cursor: busy ? "wait" : "pointer" }}>
              <FileUp size={13.5} />
              <span>{busy ? "Processing…" : "Upload Tender File"}</span>
              <input
                type="file"
                accept=".pdf,.docx,.txt,.md"
                onChange={handleTenderUpload}
                style={{ display: "none" }}
                disabled={busy}
              />
            </label>
            <button
              type="button"
              className="pa-btn small"
              onClick={handleExtractAi}
              disabled={aiBusy || c.requirementsLocked || tenderDocs.length === 0 || !geminiConfigured}
              title={
                geminiConfigured
                  ? "Use AI extraction to identify additional cited clauses"
                  : "Optional AI document extraction is not configured on this server"
              }
            >
              <Sparkles size={13.5} />
              {aiBusy ? "Extracting…" : "AI Clause Extract"}
            </button>
          </div>
        </div>

        {tenderDocs.length === 0 ? (
          <div className="pa-empty-state" style={{ padding: "20px 18px" }}>
            <p style={{ fontSize: 13.5, color: "var(--pa-t2)" }}>
              No official tender document uploaded yet. Upload a PDF, DOCX, or TXT tender file to
              extract verbatim requirements automatically.
            </p>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column" }}>
            {tenderDocs.map((doc, idx) => (
              <div
                key={doc.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 10,
                  padding: "9px 0",
                  borderTop: idx === 0 ? "none" : "1px solid var(--pa-line)",
                }}
              >
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 500 }}>{doc.filename}</div>
                  <div className="pa-num" style={{ fontSize: 11.5, color: "var(--pa-mute)", marginTop: 2 }}>
                    {doc.pages.length} page{doc.pages.length === 1 ? "" : "s"} ·{" "}
                    {doc.redactedCount} personal item{doc.redactedCount === 1 ? "" : "s"} redacted
                  </div>
                </div>
                <span className="pa-badge ok">Uploaded</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {error ? (
        <div className="pa-badge bad" style={{ padding: "10px 12px", textTransform: "none", fontSize: 12.5 }}>
          {error}
        </div>
      ) : null}

      {/* Extracted & Confirmed Criteria List */}
      <section className="pa-section-panel">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span className="pa-kicker">Criteria Baseline v{c.criteriaVersion ?? 1}</span>
              <span className={c.requirementsLocked ? "pa-badge ok" : "pa-badge warn"}>
                {c.requirementsLocked ? "Locked (Gate a)" : "Editable draft"}
              </span>
            </div>
            <h2 style={{ fontSize: 17, fontWeight: 500, marginTop: 4 }}>
              Evaluation Criteria ({c.requirements.length})
            </h2>
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {!c.requirementsLocked ? (
              <button
                type="button"
                className="pa-btn small"
                onClick={() => setShowAdd((v) => !v)}
              >
                <Plus size={13} />
                {showAdd ? "Cancel" : "Add Criterion"}
              </button>
            ) : (
              <button
                type="button"
                className="pa-btn small"
                onClick={() => setShowUnlock((v) => !v)}
              >
                <Unlock size={13} />
                Amend Criteria
              </button>
            )}
          </div>
        </div>

        {showUnlock ? (
          <form
            onSubmit={handleUnlock}
            style={{
              border: "1px solid rgba(158, 98, 0, 0.35)",
              background: "var(--pa-warn-soft)",
              borderRadius: 6,
              padding: 12,
              display: "flex",
              flexDirection: "column",
              gap: 8,
            }}
          >
            <strong style={{ fontSize: 13 }}>Unlock locked baseline for traceable amendment</strong>
            <p style={{ fontSize: 12.5, color: "var(--pa-t2)" }}>
              Unlocking creates draft v{(c.criteriaVersion ?? 1) + 1} and marks any previous final
              report approvals for re-review.
            </p>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <input
                className="pa-input"
                style={{ flex: "1 1 260px" }}
                placeholder="Reason for amending locked criteria *"
                value={unlockReason}
                onChange={(e) => setUnlockReason(e.target.value)}
                required
              />
              <button type="submit" className="pa-btn small primary" disabled={busy}>
                Unlock Baseline
              </button>
            </div>
          </form>
        ) : null}

        {showAdd && !c.requirementsLocked ? (
          <form
            onSubmit={handleAddRequirement}
            style={{
              border: "1px solid var(--pa-line-strong)",
              borderRadius: 6,
              background: "var(--pa-bg)",
              padding: 14,
              display: "flex",
              flexDirection: "column",
              gap: 10,
            }}
          >
            <span className="pa-kicker">Add Committee Criterion</span>
            <div className="pa-grid-3">
              <input
                className="pa-input"
                placeholder="Criterion title *"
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
                <option value="document_present">Document present</option>
                <option value="date_before_deadline">Date before deadline</option>
                <option value="numeric_min">Minimum numeric threshold</option>
                <option value="text_match">Text clause match</option>
              </select>
            </div>
            <div className="pa-grid-3">
              <input
                className="pa-input"
                placeholder="Keywords (comma-separated)"
                value={newKeyword}
                onChange={(e) => setNewKeyword(e.target.value)}
              />
              <input
                className="pa-input"
                placeholder="Threshold (YYYY-MM-DD or number)"
                value={newThreshold}
                onChange={(e) => setNewThreshold(e.target.value)}
              />
              <input
                className="pa-input"
                placeholder="Recorded committee reason *"
                value={newAddedReason}
                onChange={(e) => setNewAddedReason(e.target.value)}
                required
              />
            </div>
            <div>
              <button type="submit" className="pa-btn small primary" disabled={busy}>
                Save Criterion
              </button>
            </div>
          </form>
        ) : null}

        {c.requirements.length === 0 ? (
          <p style={{ fontSize: 13.5, color: "var(--pa-mute)" }}>
            No evaluation criteria added yet. Upload an official tender document or add a criterion
            manually above.
          </p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column" }}>
            {c.requirements.map((req, idx) => {
              const confirmStatus =
                req.confirmationStatus ?? (c.requirementsLocked ? "Confirmed" : "Pending");
              const confidence = getRequirementConfidence(req);
              const isEditing = editingId === req.id;
              return (
                <div
                  key={req.id}
                  style={{
                    padding: "14px 0",
                    borderTop: idx === 0 ? "none" : "1px solid var(--pa-line)",
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-start",
                      gap: 12,
                      flexWrap: "wrap",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                      <span className="pa-badge accent">{req.code}</span>
                      <span className="pa-badge">{req.category}</span>
                      <span className={CONFIRM_BADGE[confirmStatus]}>{confirmStatus}</span>
                      <span
                        className={
                          confidence === "High"
                            ? "pa-badge ok"
                            : confidence === "Medium"
                              ? "pa-badge warn"
                              : "pa-badge bad"
                        }
                      >
                        {confidence} confidence
                      </span>
                      {req.addedByCommittee ? (
                        <span className="pa-badge warn">Added by committee</span>
                      ) : null}
                    </div>

                    {!c.requirementsLocked ? (
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className="pa-btn small"
                          onClick={() => handleConfirmStatus(req.id, "Confirmed")}
                          disabled={busy || confirmStatus === "Confirmed"}
                        >
                          <CheckCircle2 size={12.5} />
                          Confirm
                        </button>
                        <button
                          type="button"
                          className="pa-btn small"
                          onClick={() => {
                            setEditingId(req.id);
                            setEditTitle(req.title);
                            setEditInterpretation(req.structuredInterpretation ?? "");
                          }}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="pa-btn small"
                          aria-label={`Remove ${req.code}`}
                          onClick={() => handleRemoveReq(req.id)}
                          disabled={busy}
                        >
                          <Trash2 size={12.5} />
                        </button>
                      </div>
                    ) : null}
                  </div>

                  {isEditing ? (
                    <form
                      onSubmit={(e) => handleSaveEdit(e, req.id)}
                      style={{ display: "flex", flexDirection: "column", gap: 8 }}
                    >
                      <input
                        className="pa-input"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        required
                      />
                      <textarea
                        className="pa-textarea"
                        rows={2}
                        placeholder="Structured interpretation for evaluators (e.g. exact certificate type, validity window)"
                        value={editInterpretation}
                        onChange={(e) => setEditInterpretation(e.target.value)}
                      />
                      <div style={{ display: "flex", gap: 8 }}>
                        <button type="submit" className="pa-btn small primary" disabled={busy}>
                          Save Amendment
                        </button>
                        <button
                          type="button"
                          className="pa-btn small"
                          onClick={() => setEditingId(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <div style={{ fontSize: 14.5, fontWeight: 500, color: "var(--pa-fg)" }}>
                        {req.title}
                      </div>
                      {req.structuredInterpretation ? (
                        <div style={{ fontSize: 13, color: "var(--pa-t1)" }}>
                          <strong>Interpretation:</strong> {req.structuredInterpretation}
                        </div>
                      ) : null}
                      <div
                        className="pa-num"
                        style={{
                          fontSize: 11.5,
                          color: "var(--pa-t2)",
                          background: "var(--pa-bg)",
                          border: "1px solid var(--pa-line)",
                          borderRadius: 4,
                          padding: "7px 10px",
                        }}
                      >
                        {req.documentName}, p.{req.page} — &ldquo;{req.exactQuote}&rdquo;
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Named-Person Lock (Gate a) */}
      <form onSubmit={handleLock} className="pa-section-panel">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
          <div>
            <span className="pa-kicker" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              Gate (a) — Lock Criteria Baseline
              <HelpTip
                label="About Gate (a)"
                text="Locking freezes the official criteria list before bidders are checked. If you need to change a rule later, unlock it with a recorded reason."
              />
            </span>
            <h3 style={{ fontSize: 17, fontWeight: 500, marginTop: 2 }}>
              Approve &amp; Lock Evaluation Criteria
            </h3>
          </div>
          {c.requirementsLocked && c.gates.lock_requirements ? (
            <span className="pa-badge ok">
              <CheckCircle2 size={12} />
              Locked by {c.gates.lock_requirements.name} (v{c.gates.lock_requirements.criteriaVersion ?? c.criteriaVersion ?? 1})
            </span>
          ) : (
            <span className="pa-badge warn">Required before running evaluation</span>
          )}
        </div>

        <div className="pa-grid-3">
          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span className="pa-kicker">Named Officer *</span>
            <input
              className="pa-input"
              list="criteria-committee-list"
              placeholder="Full name"
              value={lockName}
              onChange={(e) => setLockName(e.target.value)}
              disabled={c.requirementsLocked}
              required
            />
            <datalist id="criteria-committee-list">
              {committee.map((m) => (
                <option key={m.id} value={m.name}>
                  {m.role}
                </option>
              ))}
            </datalist>
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span className="pa-kicker">Committee Role *</span>
            <input
              className="pa-input"
              placeholder="e.g. Pharmacist / Technical Reviewer"
              value={lockRole}
              onChange={(e) => setLockRole(e.target.value)}
              disabled={c.requirementsLocked}
              required
            />
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span className="pa-kicker">Confirmation Note</span>
            <input
              className="pa-input"
              placeholder="Verified against published tender"
              value={lockReason}
              onChange={(e) => setLockReason(e.target.value)}
              disabled={c.requirementsLocked}
            />
          </label>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <button
            type="submit"
            className="pa-btn primary"
            disabled={!gateValid || busy || c.requirementsLocked || c.requirements.length === 0}
          >
            <Lock size={13.5} />
            {c.requirementsLocked
              ? `Criteria v${c.criteriaVersion ?? 1} Locked`
              : busy
                ? "Locking…"
                : "Lock Criteria Baseline"}
          </button>
          {!c.requirementsLocked && c.requirements.length === 0 ? (
            <span style={{ fontSize: 12, color: "var(--pa-mute)" }}>
              Add or extract at least one criterion first.
            </span>
          ) : null}
        </div>
      </form>
    </div>
  );
}
