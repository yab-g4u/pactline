"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import {
  ArrowRight,
  CheckCircle2,
  FolderPlus,
  Search,
  Upload,
  X,
} from "lucide-react";
import {
  analyzeAndIngestOfficerFiles,
  createNewBidBoxCase,
  loadCommitteeDirectory,
  loadStoredCases,
  verifyStoredAuditLog,
} from "@/lib/bidbox/client-store";
import { COUNTRY_PROFILES } from "@/lib/bidbox/seed-data";
import type {
  AuditEntry,
  BidBoxCase,
  CaseMode,
  CommitteeMember,
  CountryCode,
} from "@/lib/bidbox/types";
import {
  caseAwaitingApproval,
  caseNeedsAttention,
  computeTenderProgress,
  countReviewQueueItems,
} from "@/lib/bidbox/workflow";
import { HelpTip } from "./help-tip";

type HomeFilter = "all" | "attention" | "approval";

const ACTION_LABELS: Record<string, string> = {
  seed_sandbox_case: "Loaded sample tender",
  create_case: "Created tender review",
  upload_document: "Uploaded document",
  batch_upload_analyze: "Uploaded & analyzed files",
  edit_requirements: "Updated criteria",
  committee_add_requirement: "Added committee criterion",
  remove_requirement: "Removed criterion",
  criterion_review: "Reviewed criterion",
  unlock_requirements: "Unlocked criteria for revision",
  gate_lock_requirements: "Locked criteria (Gate a)",
  run_deterministic_evaluation: "Ran evaluation checks",
  human_cell_review: "Updated finding decision",
  finding_review_decision: "Recorded review decision",
  gate_approve_clarifications: "Signed off clarifications (Gate b)",
  gate_finalise_report: "Finalised report (Gate c)",
  add_bidder: "Added bidder",
  classify_assign_document: "Updated document classification",
  update_case_metadata: "Updated tender details",
};

export function CasesListClient({ backendConfigured }: { backendConfigured: boolean }) {
  const router = useRouter();
  const [cases, setCases] = useState<BidBoxCase[]>([]);
  const [auditEntries, setAuditEntries] = useState<AuditEntry[]>([]);
  const [committee, setCommittee] = useState<CommitteeMember[]>([]);
  const [filter, setFilter] = useState<HomeFilter>("all");
  const [query, setQuery] = useState("");
  const [showCreate, setShowCreate] = useState(false);

  // Guided create modal state
  const [mode, setMode] = useState<CaseMode>("tender-evaluation");
  const [title, setTitle] = useState("");
  const [referenceNumber, setReferenceNumber] = useState("");
  const [procuringEntity, setProcuringEntity] = useState("");
  const [procurementCategory, setProcurementCategory] = useState(
    "Pharmaceuticals & Essential Medicines",
  );
  const [country, setCountry] = useState<CountryCode>("ET");
  const [currency, setCurrency] = useState("ETB");
  const [bidDeadline, setBidDeadline] = useState("2026-12-15");
  const [contractorName, setContractorName] = useState("");
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [includeSampleRefs, setIncludeSampleRefs] = useState(false);
  const [tenderFile, setTenderFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const loadedCases = loadStoredCases();
    const dir = loadCommitteeDirectory();
    setCases(loadedCases);
    setCommittee(dir);
    setSelectedMemberIds(dir.map((m) => m.id));
    verifyStoredAuditLog().then(({ entries }) => {
      setAuditEntries([...entries].reverse().slice(0, 6));
    });
  }, []);

  function handleCountryChange(next: CountryCode) {
    setCountry(next);
    setCurrency(COUNTRY_PROFILES[next].currency);
  }

  function toggleMember(id: string) {
    setSelectedMemberIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  async function handleCreateCase(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const assignedMembers = committee.filter((m) => selectedMemberIds.includes(m.id));
      const { newCase } = await createNewBidBoxCase({
        referenceNumber:
          referenceNumber.trim() ||
          `MED-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 899)}`,
        title,
        mode,
        country,
        currency,
        bidDeadline,
        procuringEntity,
        procurementCategory,
        contractorName,
        committeeMembers: assignedMembers,
        includeSampleRefs,
      });

      if (tenderFile) {
        const buffer = await tenderFile.arrayBuffer();
        await analyzeAndIngestOfficerFiles({
          caseId: newCase.id,
          files: [
            {
              name: tenderFile.name,
              type: tenderFile.type || "application/octet-stream",
              buffer,
              roleHint: mode === "post-award" ? "contract" : "tender",
            },
          ],
        });
      }

      setShowCreate(false);
      router.push(`/app/cases/${newCase.id}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  const attentionCount = useMemo(
    () => cases.filter((c) => caseNeedsAttention(c)).length,
    [cases],
  );
  const approvalCount = useMemo(
    () => cases.filter((c) => caseAwaitingApproval(c)).length,
    [cases],
  );

  const filteredCases = useMemo(() => {
    const q = query.trim().toLowerCase();
    return cases.filter((c) => {
      if (filter === "attention" && !caseNeedsAttention(c)) return false;
      if (filter === "approval" && !caseAwaitingApproval(c)) return false;
      if (!q) return true;
      return (
        c.title.toLowerCase().includes(q) ||
        c.referenceNumber.toLowerCase().includes(q) ||
        (c.procuringEntity ?? "").toLowerCase().includes(q) ||
        COUNTRY_PROFILES[c.country].name.toLowerCase().includes(q)
      );
    });
  }, [cases, filter, query]);

  const caseById = useMemo(() => {
    const map = new Map<string, BidBoxCase>();
    for (const c of cases) map.set(c.id, c);
    return map;
  }, [cases]);

  return (
    <div>
      <div className="pa-page-head">
        <div>
          <span className="pa-kicker">Procurement Evaluation Workspace</span>
          <h1>Tender Reviews</h1>
          <p className="pa-page-sub">
            Organize official tender criteria, verify bidder documentation against verbatim page
            evidence, resolve human review items, and prepare committee-approved reports.
          </p>
        </div>

        <button
          type="button"
          className="pa-btn primary"
          data-tour="new-tender-btn"
          onClick={() => {
            setError(null);
            setShowCreate(true);
          }}
        >
          <FolderPlus size={14} />
          New Tender Review
        </button>
      </div>

      {notice ? (
        <div
          className="pa-card"
          style={{
            marginBottom: 16,
            borderColor: "rgba(18, 128, 74, 0.35)",
            background: "var(--pa-ok-soft)",
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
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

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-end",
          gap: 12,
          flexWrap: "wrap",
          marginBottom: 16,
        }}
      >
        <div className="pa-filter-tabs" style={{ marginBottom: 0 }}>
          <button
            type="button"
            className={`pa-filter-tab${filter === "all" ? " is-active" : ""}`}
            onClick={() => setFilter("all")}
          >
            All Tender Reviews <span className="pa-ws-count">{cases.length}</span>
          </button>
          <button
            type="button"
            className={`pa-filter-tab${filter === "attention" ? " is-active" : ""}`}
            onClick={() => setFilter("attention")}
          >
            Awaiting attention{" "}
            <span className={`pa-ws-count${attentionCount > 0 ? " is-warn" : ""}`}>
              {attentionCount}
            </span>
          </button>
          <button
            type="button"
            className={`pa-filter-tab${filter === "approval" ? " is-active" : ""}`}
            onClick={() => setFilter("approval")}
          >
            Awaiting committee approval{" "}
            <span className="pa-ws-count">{approvalCount}</span>
          </button>
        </div>

        <label style={{ position: "relative", minWidth: 240, maxWidth: 320, flex: "1 1 240px" }}>
          <Search
            size={14}
            style={{
              position: "absolute",
              left: 10,
              top: "50%",
              transform: "translateY(-50%)",
              color: "var(--pa-mute)",
              pointerEvents: "none",
            }}
          />
          <input
            type="search"
            className="pa-input"
            placeholder="Search reference, title, or entity…"
            style={{ paddingLeft: 32, height: 34 }}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>

      {filteredCases.length === 0 ? (
        <div className="pa-empty-state" style={{ marginBottom: 24 }}>
          <span className="pa-kicker">No matching tenders</span>
          <h2 style={{ fontSize: 18, fontWeight: 500 }}>
            {cases.length === 0
              ? "Start your first pharmaceutical tender review."
              : "No tender reviews match the current filter."}
          </h2>
          <p style={{ fontSize: 13.5, color: "var(--pa-t2)", maxWidth: "56ch" }}>
            {cases.length === 0
              ? "Create a tender review file, upload the official tender document, and BidBox will guide the committee through criteria locking, submission verification, and approvals."
              : "Clear the search box or switch back to All Tender Reviews."}
          </p>
          <div style={{ display: "flex", gap: 8 }}>
            {cases.length === 0 ? (
              <button
                type="button"
                className="pa-btn primary"
                onClick={() => setShowCreate(true)}
              >
                <FolderPlus size={14} />
                New Tender Review
              </button>
            ) : (
              <button
                type="button"
                className="pa-btn"
                onClick={() => {
                  setFilter("all");
                  setQuery("");
                }}
              >
                Show All Tender Reviews
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="pa-table-wrap" style={{ marginBottom: 24 }} data-tour="tender-list">
          <table className="pa-table">
            <thead>
              <tr>
                <th>Reference</th>
                <th>Tender &amp; Procuring Entity</th>
                <th style={{ minWidth: 185 }}>Current Stage</th>
                <th>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                    Pending Items
                    <HelpTip
                      label="About pending items"
                      text="Shows open human review items, criteria waiting to be locked, or approvals requiring sign-off."
                    />
                  </span>
                </th>
                <th>Deadline</th>
                <th style={{ textAlign: "right" }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredCases.map((c) => {
                const progress = computeTenderProgress(c);
                const queue = countReviewQueueItems(c);
                const profile = COUNTRY_PROFILES[c.country];
                const awaitingGate = caseAwaitingApproval(c);
                return (
                  <tr key={c.id}>
                    <td>
                      <div className="pa-num" style={{ fontSize: 12, fontWeight: 500, color: "var(--pa-fg)" }}>
                        {c.referenceNumber}
                      </div>
                      <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 4 }}>
                        <span className="pa-badge">
                          {c.mode === "post-award" ? "Post-award" : "Tender"}
                        </span>
                        {c.synthetic ? <span className="pa-badge warn">Synthetic</span> : null}
                      </div>
                    </td>
                    <td>
                      <Link
                        href={`/app/cases/${c.id}`}
                        style={{
                          fontWeight: 500,
                          color: "var(--pa-fg)",
                          display: "block",
                          lineHeight: 1.35,
                        }}
                      >
                        {c.title}
                      </Link>
                      <div style={{ fontSize: 12, color: "var(--pa-mute)", marginTop: 3 }}>
                        {c.procuringEntity || profile.authority} · {c.bidders.length} bidder
                        {c.bidders.length === 1 ? "" : "s"} · {c.documents.length} file
                        {c.documents.length === 1 ? "" : "s"}
                      </div>
                    </td>
                    <td>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          fontSize: 12,
                          marginBottom: 6,
                          gap: 8,
                        }}
                      >
                        <span style={{ fontWeight: 500, color: "var(--pa-t1)" }}>
                          {progress.currentStageLabel}
                        </span>
                        <span className="pa-num" style={{ fontSize: 11, color: "var(--pa-mute)" }}>
                          {progress.completedCount}/{progress.totalCount}
                        </span>
                      </div>
                      <div className="pa-progress-track">
                        <div
                          className={`pa-progress-fill${progress.percent === 100 ? " is-ok" : ""}`}
                          style={{ width: `${progress.percent}%` }}
                        />
                      </div>
                    </td>
                    <td>
                      <div style={{ display: "flex", flexDirection: "column", gap: 4, alignItems: "flex-start" }}>
                        {c.approvalsNeedRefresh ? (
                          <span className="pa-badge warn">Re-approval needed</span>
                        ) : queue.openCells > 0 ? (
                          <span className="pa-badge warn">
                            {queue.openCells} to review
                          </span>
                        ) : !c.requirementsLocked ? (
                          <span className="pa-badge">Lock criteria</span>
                        ) : awaitingGate ? (
                          <span className="pa-badge accent">Approval pending</span>
                        ) : (
                          <span className="pa-badge ok">No blockers</span>
                        )}
                        {queue.arithmeticItems > 0 ? (
                          <span className="pa-num" style={{ fontSize: 11, color: "var(--pa-t2)" }}>
                            {queue.arithmeticItems} price discrepancy
                            {queue.arithmeticItems === 1 ? "" : "ies"}
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="pa-num" style={{ fontSize: 12, whiteSpace: "nowrap" }}>
                      {c.bidDeadline}
                    </td>
                    <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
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

      <div className="pa-grid-2" style={{ alignItems: "start" }}>
        <section className="pa-section-panel">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
            <div>
              <span className="pa-kicker">Recent Activity</span>
              <h2 style={{ fontSize: 16, fontWeight: 500, marginTop: 2 }}>Audit trail updates</h2>
            </div>
            <Link href="/app/audit" className="pa-btn small">
              Full Audit Log
            </Link>
          </div>

          {auditEntries.length === 0 ? (
            <p style={{ fontSize: 13, color: "var(--pa-mute)" }}>No activity recorded yet.</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column" }}>
              {auditEntries.map((entry, idx) => {
                const linkedCase = entry.caseId ? caseById.get(entry.caseId) : undefined;
                return (
                  <div
                    key={`${entry.seq}-${entry.hash}`}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-start",
                      gap: 12,
                      padding: "10px 0",
                      borderTop: idx === 0 ? "none" : "1px solid var(--pa-line)",
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 500, color: "var(--pa-fg)" }}>
                        {ACTION_LABELS[entry.action] ?? entry.action}
                      </div>
                      <div style={{ fontSize: 12, color: "var(--pa-t2)", marginTop: 2 }}>
                        {entry.actor}
                        {linkedCase ? (
                          <>
                            {" · "}
                            <Link
                              href={`/app/cases/${linkedCase.id}`}
                              style={{ color: "var(--pa-ac)" }}
                            >
                              {linkedCase.referenceNumber}
                            </Link>
                          </>
                        ) : null}
                      </div>
                    </div>
                    <span
                      className="pa-num"
                      style={{ fontSize: 11, color: "var(--pa-mute)", whiteSpace: "nowrap" }}
                    >
                      {entry.timestamp.slice(0, 10)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="pa-section-panel">
          <div>
            <span className="pa-kicker">Workspace Notes</span>
            <h2 style={{ fontSize: 16, fontWeight: 500, marginTop: 2 }}>How BidBox supports your committee</h2>
          </div>
          <p style={{ fontSize: 13.5, color: "var(--pa-t2)", lineHeight: 1.55 }}>
            Every tender follows the same governed sequence: extract and lock official criteria,
            organize bidder submissions, run deterministic checks, review evidence-backed findings,
            record named-person approvals, and export the final report.
          </p>
          <p style={{ fontSize: 13, color: "var(--pa-t2)", lineHeight: 1.55 }}>
            BidBox never ranks bidders or recommends a winning award. Missing or ambiguous
            evidence is always routed for human review.
          </p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", paddingTop: 4 }}>
            <span className={backendConfigured ? "pa-badge ok" : "pa-badge"}>
              {backendConfigured ? "Connected API" : "Local browser sandbox"}
            </span>
            <Link href="/app/settings" style={{ fontSize: 12.5, color: "var(--pa-ac)" }}>
              Manage workspace &amp; sample data →
            </Link>
          </div>
        </section>
      </div>

      {showCreate ? (
        <div
          className="pa-modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-tender-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !busy) setShowCreate(false);
          }}
        >
          <form onSubmit={handleCreateCase} className="pa-modal-panel">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
              <div>
                <span className="pa-kicker">Guided Setup</span>
                <h2 id="create-tender-title" style={{ fontSize: 20, fontWeight: 500, marginTop: 4 }}>
                  New Tender Review
                </h2>
              </div>
              <button
                type="button"
                className="pa-icon-btn"
                aria-label="Close dialog"
                onClick={() => setShowCreate(false)}
                disabled={busy}
              >
                <X size={14} />
              </button>
            </div>

            {error ? <div className="pa-badge bad" style={{ padding: "8px 10px", textTransform: "none", fontSize: 12 }}>{error}</div> : null}

            <div className="pa-grid-2">
              <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span className="pa-kicker">Tender Title *</span>
                <input
                  className="pa-input"
                  placeholder="e.g. Regional Essential Antibiotics Supply"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
              </label>
              <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span className="pa-kicker">Reference Number *</span>
                <input
                  className="pa-input"
                  placeholder="e.g. MOH-MED-2026-089"
                  value={referenceNumber}
                  onChange={(e) => setReferenceNumber(e.target.value)}
                  required
                />
              </label>
            </div>

            <div className="pa-grid-2">
              <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span className="pa-kicker">Procuring Entity</span>
                <input
                  className="pa-input"
                  placeholder="e.g. Ministry of Health — Supply Directorate"
                  value={procuringEntity}
                  onChange={(e) => setProcuringEntity(e.target.value)}
                />
              </label>
              <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span className="pa-kicker">Category</span>
                <input
                  className="pa-input"
                  value={procurementCategory}
                  onChange={(e) => setProcurementCategory(e.target.value)}
                />
              </label>
            </div>

            <div className="pa-grid-3">
              <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span className="pa-kicker">Review Type</span>
                <select
                  className="pa-select"
                  value={mode}
                  onChange={(e) => setMode(e.target.value as CaseMode)}
                >
                  <option value="tender-evaluation">Pre-award Tender</option>
                  <option value="post-award">Post-award Contract</option>
                </select>
              </label>
              <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span className="pa-kicker">Country Profile</span>
                <select
                  className="pa-select"
                  value={country}
                  onChange={(e) => handleCountryChange(e.target.value as CountryCode)}
                >
                  <option value="ET">Ethiopia (EFDA · ETB)</option>
                  <option value="KE">Kenya (PPB · KES)</option>
                  <option value="CUSTOM">Custom Profile</option>
                </select>
              </label>
              <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span className="pa-kicker">Currency</span>
                <input
                  className="pa-input"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                  maxLength={6}
                  required
                />
              </label>
            </div>

            <div className="pa-grid-2">
              <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span className="pa-kicker">
                  {mode === "post-award" ? "Award Date" : "Submission Deadline"}
                </span>
                <input
                  type="date"
                  className="pa-input"
                  value={bidDeadline}
                  onChange={(e) => setBidDeadline(e.target.value)}
                  required
                />
              </label>
              {mode === "post-award" ? (
                <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <span className="pa-kicker">Contracted Supplier</span>
                  <input
                    className="pa-input"
                    placeholder="e.g. Horizon Pharmaceuticals PLC"
                    value={contractorName}
                    onChange={(e) => setContractorName(e.target.value)}
                  />
                </label>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <span className="pa-kicker">Official Tender Document (Optional)</span>
                  <label className="pa-btn" style={{ height: 36, justifyContent: "flex-start", cursor: "pointer" }}>
                    <Upload size={13.5} />
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
                      {tenderFile ? tenderFile.name : "Upload PDF, DOCX, or TXT"}
                    </span>
                    <input
                      type="file"
                      accept=".pdf,.docx,.txt,.md"
                      style={{ display: "none" }}
                      onChange={(e: ChangeEvent<HTMLInputElement>) =>
                        setTenderFile(e.target.files?.[0] ?? null)
                      }
                    />
                  </label>
                </div>
              )}
            </div>

            <div className="pa-row-divider" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <span className="pa-kicker">Assigned Committee Members (Optional)</span>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 6 }}>
                {committee.map((m) => (
                  <label
                    key={m.id}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      fontSize: 12.5,
                      padding: "6px 8px",
                      border: "1px solid var(--pa-line)",
                      borderRadius: 4,
                      background: "var(--pa-bg)",
                      cursor: "pointer",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={selectedMemberIds.includes(m.id)}
                      onChange={() => toggleMember(m.id)}
                    />
                    <span>
                      <strong>{m.name}</strong>{" "}
                      <span style={{ color: "var(--pa-mute)" }}>· {m.role}</span>
                    </span>
                  </label>
                ))}
              </div>
            </div>

            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, color: "var(--pa-t2)" }}>
              <input
                type="checkbox"
                checked={includeSampleRefs}
                onChange={(e) => setIncludeSampleRefs(e.target.checked)}
              />
              Include country synthetic reference prices for outlier testing (optional)
            </label>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, paddingTop: 6 }}>
              <button
                type="button"
                className="pa-btn"
                onClick={() => setShowCreate(false)}
                disabled={busy}
              >
                Cancel
              </button>
              <button type="submit" className="pa-btn primary" disabled={busy}>
                {busy ? "Creating Tender Review…" : "Create & Open Workspace"}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
