"use client";

import { useState, type FormEvent } from "react";
import { AlertTriangle, CheckCircle2, Lock, ShieldCheck } from "lucide-react";
import {
  submitApproveClarificationsGate,
  submitFinaliseReportGate,
  submitLockRequirementsGate,
} from "@/lib/bidbox/client-store";
import { canSubmitGate } from "@/lib/bidbox/policy";
import type { BidBoxCase } from "@/lib/bidbox/types";
import { DEFAULT_COMMITTEE_ROLES } from "@/lib/bidbox/workflow";
import { HelpTip } from "./help-tip";

export function CaseApprovalsTab({
  c,
  onCaseUpdated,
}: {
  c: BidBoxCase;
  onCaseUpdated: (next: BidBoxCase, notice?: string) => void;
}) {
  const committee = c.committeeMembers ?? [];

  // Gate (a)
  const [aName, setAName] = useState(c.gates.lock_requirements?.name ?? "");
  const [aRole, setARole] = useState(
    c.gates.lock_requirements?.role ?? "Pharmacist / Technical Reviewer",
  );
  const [aReason, setAReason] = useState(c.gates.lock_requirements?.reason ?? "");

  // Gate (b)
  const [bName, setBName] = useState(c.gates.approve_clarifications?.name ?? "");
  const [bRole, setBRole] = useState(
    c.gates.approve_clarifications?.role ?? "Committee Chair",
  );
  const [bDecision, setBDecision] = useState<"Approved" | "Held">(
    c.gates.approve_clarifications?.decision ?? "Approved",
  );
  const [bReason, setBReason] = useState(c.gates.approve_clarifications?.reason ?? "");

  // Gate (c)
  const [cName, setCName] = useState(c.gates.finalise_report?.name ?? "");
  const [cRole, setCRole] = useState(
    c.gates.finalise_report?.role ?? "Committee Secretary",
  );
  const [cReason, setCReason] = useState(c.gates.finalise_report?.reason ?? "");

  const [busyGate, setBusyGate] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleGateA(e: FormEvent) {
    e.preventDefault();
    if (!canSubmitGate(aName, aRole)) return;
    setBusyGate("a");
    setError(null);
    try {
      const updated = await submitLockRequirementsGate(c.id, {
        name: aName,
        role: aRole,
        reason: aReason,
      });
      onCaseUpdated(updated, `Gate (a) criteria lock signed by ${aName} (${aRole}).`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusyGate(null);
    }
  }

  async function handleGateB(e: FormEvent) {
    e.preventDefault();
    if (!canSubmitGate(bName, bRole)) return;
    setBusyGate("b");
    setError(null);
    try {
      const updated = await submitApproveClarificationsGate(c.id, {
        name: bName,
        role: bRole,
        decision: bDecision,
        reason: bReason,
      });
      onCaseUpdated(
        updated,
        `Gate (b) clarifications decision (${bDecision}) recorded by ${bName} (${bRole}). Status remains Not sent.`,
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusyGate(null);
    }
  }

  async function handleGateC(e: FormEvent) {
    e.preventDefault();
    if (!canSubmitGate(cName, cRole)) return;
    setBusyGate("c");
    setError(null);
    try {
      const updated = await submitFinaliseReportGate(c.id, {
        name: cName,
        role: cRole,
        reason: cReason,
      });
      onCaseUpdated(
        updated,
        `Gate (c) final report approval recorded by ${cName} (${cRole}) for Evaluation v${updated.evaluationVersion ?? 1}.`,
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusyGate(null);
    }
  }

  const gateA = c.gates.lock_requirements;
  const gateB = c.gates.approve_clarifications;
  const gateC = c.gates.finalise_report;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <datalist id="approvals-members">
        {committee.map((m) => (
          <option key={m.id} value={m.name}>
            {m.role}
          </option>
        ))}
      </datalist>
      <datalist id="approvals-roles">
        {DEFAULT_COMMITTEE_ROLES.map((r) => (
          <option key={r} value={r} />
        ))}
      </datalist>

      {c.approvalsNeedRefresh ? (
        <div
          style={{
            border: "1px solid rgba(158, 98, 0, 0.4)",
            background: "var(--pa-warn-soft)",
            borderRadius: 6,
            padding: 14,
            display: "flex",
            gap: 10,
            alignItems: "flex-start",
          }}
        >
          <AlertTriangle size={16} style={{ color: "var(--pa-warn)", flexShrink: 0, marginTop: 2 }} />
          <div style={{ fontSize: 13 }}>
            <strong>Re-approval required:</strong> Criteria or evaluation findings changed after an
            earlier sign-off. Record fresh Gate (c) approval below to confirm the current version (
            Criteria v{c.criteriaVersion ?? 1} · Evaluation v{c.evaluationVersion ?? 0}).
          </div>
        </div>
      ) : null}

      {error ? (
        <div className="pa-badge bad" style={{ padding: "10px 12px", textTransform: "none", fontSize: 12.5 }}>
          {error}
        </div>
      ) : null}

      {/* Gate (a) */}
      <form onSubmit={handleGateA} className="pa-section-panel" data-tour="ws-approvals">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
          <div>
            <span className="pa-kicker" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              Gate 1 — Criteria Baseline
              <HelpTip
                label="About committee approvals"
                text="Each gate records a named officer, committee role, timestamp, and exact criteria/evaluation version in the SHA-256 audit chain."
              />
            </span>
            <h2 style={{ fontSize: 17, fontWeight: 500, marginTop: 2 }}>
              Lock Official Tender Criteria
            </h2>
            <p style={{ fontSize: 12.5, color: "var(--pa-t2)", marginTop: 2 }}>
              Scope: {c.requirements.length} criteria (v{c.criteriaVersion ?? 1})
            </p>
          </div>
          {gateA ? (
            <span className="pa-badge ok">
              <CheckCircle2 size={12} /> Signed · {gateA.name}
            </span>
          ) : (
            <span className="pa-badge warn">Pending</span>
          )}
        </div>

        {gateA ? (
          <div style={{ fontSize: 12.5, color: "var(--pa-t2)", background: "var(--pa-bg)", border: "1px solid var(--pa-line)", borderRadius: 4, padding: "8px 10px" }}>
            Signed by <strong>{gateA.name}</strong> ({gateA.role}) on{" "}
            <span className="pa-num">{gateA.timestamp.slice(0, 16).replace("T", " ")}</span> ·{" "}
            {gateA.scope || `Criteria v${gateA.criteriaVersion ?? 1}`}
            {gateA.reason ? ` — "${gateA.reason}"` : ""}
          </div>
        ) : (
          <>
            <div className="pa-grid-3">
              <input
                className="pa-input"
                list="approvals-members"
                placeholder="Named officer *"
                value={aName}
                onChange={(e) => setAName(e.target.value)}
                required
              />
              <input
                className="pa-input"
                list="approvals-roles"
                placeholder="Committee role *"
                value={aRole}
                onChange={(e) => setARole(e.target.value)}
                required
              />
              <input
                className="pa-input"
                placeholder="Comments / basis"
                value={aReason}
                onChange={(e) => setAReason(e.target.value)}
              />
            </div>
            <div>
              <button
                type="submit"
                className="pa-btn primary small"
                disabled={!canSubmitGate(aName, aRole) || busyGate !== null || c.requirements.length === 0}
              >
                <Lock size={13} />
                {busyGate === "a" ? "Locking…" : "Approve & Lock Criteria"}
              </button>
            </div>
          </>
        )}
      </form>

      {/* Gate (b) */}
      <form onSubmit={handleGateB} className="pa-section-panel">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
          <div>
            <span className="pa-kicker">Gate 2 — Clarifications &amp; Review Decisions</span>
            <h2 style={{ fontSize: 17, fontWeight: 500, marginTop: 2 }}>
              Approve Clarifications for Export
            </h2>
            <p style={{ fontSize: 12.5, color: "var(--pa-t2)", marginTop: 2 }}>
              Scope: {c.clarifications.length} clarification draft(s) · Manual export only (Not sent)
            </p>
          </div>
          {gateB ? (
            <span className={gateB.decision === "Approved" ? "pa-badge ok" : "pa-badge warn"}>
              <CheckCircle2 size={12} /> {gateB.decision} · {gateB.name}
            </span>
          ) : (
            <span className="pa-badge warn">Pending</span>
          )}
        </div>

        {gateB ? (
          <div style={{ fontSize: 12.5, color: "var(--pa-t2)", background: "var(--pa-bg)", border: "1px solid var(--pa-line)", borderRadius: 4, padding: "8px 10px" }}>
            {gateB.decision} by <strong>{gateB.name}</strong> ({gateB.role}) on{" "}
            <span className="pa-num">{gateB.timestamp.slice(0, 16).replace("T", " ")}</span> ·{" "}
            {gateB.scope || `Evaluation v${gateB.evaluationVersion ?? 1}`}
            {gateB.reason ? ` — "${gateB.reason}"` : ""}
          </div>
        ) : null}

        <div className="pa-grid-3">
          <input
            className="pa-input"
            list="approvals-members"
            placeholder="Named officer *"
            value={bName}
            onChange={(e) => setBName(e.target.value)}
            required
          />
          <input
            className="pa-input"
            list="approvals-roles"
            placeholder="Committee role *"
            value={bRole}
            onChange={(e) => setBRole(e.target.value)}
            required
          />
          <select
            className="pa-select"
            value={bDecision}
            onChange={(e) => setBDecision(e.target.value as "Approved" | "Held")}
          >
            <option value="Approved">Approve for manual export</option>
            <option value="Held">Hold pending discussion</option>
          </select>
        </div>
        <input
          className="pa-input"
          placeholder="Comments recorded in SHA-256 audit log"
          value={bReason}
          onChange={(e) => setBReason(e.target.value)}
        />
        <div>
          <button
            type="submit"
            className="pa-btn primary small"
            disabled={!canSubmitGate(bName, bRole) || busyGate !== null}
          >
            <ShieldCheck size={13} />
            {busyGate === "b" ? "Recording…" : "Record Clarifications Sign-Off"}
          </button>
        </div>
      </form>

      {/* Gate (c) */}
      <form onSubmit={handleGateC} className="pa-section-panel">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
          <div>
            <span className="pa-kicker">Gate 3 — Final Evaluation Report</span>
            <h2 style={{ fontSize: 17, fontWeight: 500, marginTop: 2 }}>
              Finalise Committee Evaluation Pack
            </h2>
            <p style={{ fontSize: 12.5, color: "var(--pa-t2)", marginTop: 2 }}>
              Scope: Criteria v{c.criteriaVersion ?? 1} · Evaluation v{c.evaluationVersion ?? 0}
            </p>
          </div>
          {gateC && !c.approvalsNeedRefresh ? (
            <span className="pa-badge ok">
              <CheckCircle2 size={12} /> Finalised · {gateC.name}
            </span>
          ) : (
            <span className="pa-badge warn">
              {c.approvalsNeedRefresh ? "Re-approval required" : "Pending"}
            </span>
          )}
        </div>

        {gateC ? (
          <div style={{ fontSize: 12.5, color: "var(--pa-t2)", background: "var(--pa-bg)", border: "1px solid var(--pa-line)", borderRadius: 4, padding: "8px 10px" }}>
            Signed by <strong>{gateC.name}</strong> ({gateC.role}) on{" "}
            <span className="pa-num">{gateC.timestamp.slice(0, 16).replace("T", " ")}</span> ·{" "}
            {gateC.scope || `Evaluation v${gateC.evaluationVersion ?? 1}`}
            {gateC.reason ? ` — "${gateC.reason}"` : ""}
          </div>
        ) : null}

        <div className="pa-grid-3">
          <input
            className="pa-input"
            list="approvals-members"
            placeholder="Named officer *"
            value={cName}
            onChange={(e) => setCName(e.target.value)}
            required
          />
          <input
            className="pa-input"
            list="approvals-roles"
            placeholder="Committee role *"
            value={cRole}
            onChange={(e) => setCRole(e.target.value)}
            required
          />
          <input
            className="pa-input"
            placeholder="Completeness note / comments"
            value={cReason}
            onChange={(e) => setCReason(e.target.value)}
          />
        </div>
        <div>
          <button
            type="submit"
            className="pa-btn primary small"
            disabled={!canSubmitGate(cName, cRole) || busyGate !== null}
          >
            <Lock size={13} />
            {busyGate === "c" ? "Finalising…" : "Finalise Report Approval"}
          </button>
        </div>
      </form>
    </div>
  );
}
