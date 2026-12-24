"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowRight, CheckCircle2, Plus, Trash2 } from "lucide-react";
import {
  loadCommitteeDirectory,
  loadStoredCases,
  saveCommitteeDirectory,
} from "@/lib/bidbox/client-store";
import type { BidBoxCase, CommitteeMember, GateKind } from "@/lib/bidbox/types";
import { caseAwaitingApproval, DEFAULT_COMMITTEE_ROLES } from "@/lib/bidbox/workflow";

const GATE_LABELS: Record<GateKind, string> = {
  lock_requirements: "Lock criteria",
  approve_clarifications: "Clarifications",
  finalise_report: "Final report",
};

export function CommitteeScreenClient() {
  const [members, setMembers] = useState<CommitteeMember[]>([]);
  const [cases, setCases] = useState<BidBoxCase[]>([]);
  const [name, setName] = useState("");
  const [role, setRole] = useState<string>(DEFAULT_COMMITTEE_ROLES[2]);
  const [email, setEmail] = useState("");
  const [gateScope, setGateScope] = useState<GateKind[]>(["lock_requirements"]);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setMembers(loadCommitteeDirectory());
    setCases(loadStoredCases());
  }, []);

  function toggleGate(gate: GateKind) {
    setGateScope((prev) =>
      prev.includes(gate) ? prev.filter((g) => g !== gate) : [...prev, gate],
    );
  }

  function handleAddMember(e: FormEvent) {
    e.preventDefault();
    if (!name.trim() || !role.trim()) return;
    const next: CommitteeMember = {
      id: `cm_${Date.now().toString(36)}`,
      name: name.trim(),
      role: role.trim(),
      email: email.trim() || undefined,
      gateScope: gateScope.length > 0 ? gateScope : ["lock_requirements"],
    };
    const updated = [...members, next];
    setMembers(updated);
    saveCommitteeDirectory(updated);
    setName("");
    setEmail("");
    setNotice(`Added ${next.name} (${next.role}) to the committee directory.`);
  }

  function handleRemoveMember(id: string) {
    const updated = members.filter((m) => m.id !== id);
    setMembers(updated);
    saveCommitteeDirectory(updated);
    setNotice("Removed member from committee directory.");
  }

  const pendingApprovalCases = cases.filter((c) => caseAwaitingApproval(c));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div className="pa-page-head" style={{ marginBottom: 0 }}>
        <div>
          <span className="pa-kicker">Governance &amp; Sign-Off Authority</span>
          <h1>Committee &amp; Access</h1>
          <p className="pa-page-sub">
            Configure institutional committee roles used across named-person approval gates and
            review pending sign-offs across active tenders.
          </p>
        </div>
      </div>

      {notice ? (
        <div
          className="pa-card"
          style={{
            borderColor: "rgba(18, 128, 74, 0.35)",
            background: "var(--pa-ok-soft)",
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "10px 14px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
            <CheckCircle2 size={15} style={{ color: "var(--pa-ok)" }} />
            <span>{notice}</span>
          </div>
          <button type="button" className="pa-btn small" onClick={() => setNotice(null)}>
            Dismiss
          </button>
        </div>
      ) : null}

      {/* Pending Approvals Across Tenders */}
      <section className="pa-section-panel">
        <div>
          <span className="pa-kicker">Pending Governance Actions</span>
          <h2 style={{ fontSize: 17, fontWeight: 500, marginTop: 2 }}>
            Tenders awaiting committee approval ({pendingApprovalCases.length})
          </h2>
        </div>

        {pendingApprovalCases.length === 0 ? (
          <p style={{ fontSize: 13.5, color: "var(--pa-ok)" }}>
            All active tender reviews have up-to-date approvals.
          </p>
        ) : (
          <div className="pa-table-wrap">
            <table className="pa-table">
              <thead>
                <tr>
                  <th>Reference</th>
                  <th>Tender</th>
                  <th>Next Gate Required</th>
                  <th style={{ textAlign: "right" }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {pendingApprovalCases.map((c) => {
                  const needed = c.approvalsNeedRefresh
                    ? "Re-approval after changes"
                    : !c.requirementsLocked
                      ? "Lock criteria baseline"
                      : c.clarifications.length > 0 && !c.gates.approve_clarifications
                        ? "Approve clarifications"
                        : "Finalise evaluation report";
                  return (
                    <tr key={c.id}>
                      <td className="pa-num" style={{ fontWeight: 500 }}>
                        {c.referenceNumber}
                      </td>
                      <td>{c.title}</td>
                      <td>
                        <span className="pa-badge warn">{needed}</span>
                      </td>
                      <td style={{ textAlign: "right" }}>
                        <Link href={`/app/cases/${c.id}`} className="pa-btn small">
                          Open
                          <ArrowRight size={13} />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Committee Directory */}
      <section className="pa-section-panel">
        <div>
          <span className="pa-kicker">Institutional Directory</span>
          <h2 style={{ fontSize: 17, fontWeight: 500, marginTop: 2 }}>
            Committee members &amp; roles ({members.length})
          </h2>
          <p style={{ fontSize: 13, color: "var(--pa-t2)", marginTop: 2 }}>
            Roles are configurable to match your institution&apos;s procurement rules.
          </p>
        </div>

        <div className="pa-table-wrap">
          <table className="pa-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Role</th>
                <th>Email</th>
                <th>Sign-Off Scope</th>
                <th style={{ textAlign: "right" }}>Remove</th>
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.id}>
                  <td style={{ fontWeight: 500 }}>{m.name}</td>
                  <td>{m.role}</td>
                  <td className="pa-num" style={{ fontSize: 12, color: "var(--pa-t2)" }}>
                    {m.email || "—"}
                  </td>
                  <td>
                    <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                      {m.gateScope.map((g) => (
                        <span key={g} className="pa-badge">
                          {GATE_LABELS[g]}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td style={{ textAlign: "right" }}>
                    <button
                      type="button"
                      className="pa-btn small"
                      aria-label={`Remove ${m.name}`}
                      onClick={() => handleRemoveMember(m.id)}
                      disabled={members.length <= 1}
                    >
                      <Trash2 size={13} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <form onSubmit={handleAddMember} className="pa-row-divider" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <span className="pa-kicker">Add Committee Member</span>
          <div className="pa-grid-3">
            <input
              className="pa-input"
              placeholder="Full name *"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
            <select
              className="pa-select"
              value={role}
              onChange={(e) => setRole(e.target.value)}
            >
              {DEFAULT_COMMITTEE_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <input
              type="email"
              className="pa-input"
              placeholder="Institutional email (optional)"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap", fontSize: 12.5 }}>
            <span className="pa-kicker">Sign-Off Scope:</span>
            {(["lock_requirements", "approve_clarifications", "finalise_report"] as GateKind[]).map(
              (gate) => (
                <label key={gate} style={{ display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={gateScope.includes(gate)}
                    onChange={() => toggleGate(gate)}
                  />
                  {GATE_LABELS[gate]}
                </label>
              ),
            )}
          </div>

          <div>
            <button type="submit" className="pa-btn small primary">
              <Plus size={13} />
              Add Member
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
