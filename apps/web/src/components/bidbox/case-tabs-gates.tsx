"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  CheckCircle2,
  Copy,
  Download,
  FileDown,
  Lock,
  MailWarning,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import {
  executeGeminiAiAssist,
  submitApproveClarificationsGate,
  submitFinaliseReportGate,
  verifyStoredAuditLog,
} from "@/lib/bidbox/client-store";
import { buildEvaluationReportMarkdown } from "@/lib/bidbox/deterministic-evaluator";
import { canSubmitGate } from "@/lib/bidbox/policy";
import { buildStructuredEvaluationReportPdf } from "@/lib/bidbox/report-pdf";
import type { AuditEntry, BidBoxCase } from "@/lib/bidbox/types";

export function CaseClarificationsTab({
  c,
  geminiConfigured,
  onCaseUpdated,
}: {
  c: BidBoxCase;
  geminiConfigured: boolean;
  onCaseUpdated: (next: BidBoxCase, notice?: string) => void;
}) {
  const [name, setName] = useState(c.gates.approve_clarifications?.name ?? "");
  const [role, setRole] = useState(c.gates.approve_clarifications?.role ?? "");
  const [decision, setDecision] = useState<"Approved" | "Held">(
    c.gates.approve_clarifications?.decision ?? "Approved",
  );
  const [reason, setReason] = useState(c.gates.approve_clarifications?.reason ?? "");
  const [busy, setBusy] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const gateValid = canSubmitGate(name, role);

  async function handleGateBSubmit(e: FormEvent) {
    e.preventDefault();
    if (!gateValid || busy) return;
    setBusy(true);
    setError(null);
    try {
      const updated = await submitApproveClarificationsGate(c.id, {
        name,
        role,
        decision,
        reason,
      });
      onCaseUpdated(
        updated,
        `Gate (b) recorded by ${name} (${role}): ${decision}. Status remains Not sent — no email integration connected.`,
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  async function handleRefineWithAi() {
    if (aiBusy) return;
    setAiBusy(true);
    setError(null);
    try {
      const res = await executeGeminiAiAssist({
        caseId: c.id,
        task: "draft_clarifications",
      });
      onCaseUpdated(res.updatedCase, res.message);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setAiBusy(false);
    }
  }

  function exportClarificationsMarkdown(): string {
    return [
      `# Clarification Letters — ${c.referenceNumber}`,
      `Status: Not sent (no email integration connected)`,
      "",
      ...c.clarifications.map(
        (clr) =>
          `## Submission #${clr.submissionOrder} — ${clr.companyName} (${clr.requirementCode})\n` +
          `- **Approval Status:** ${clr.status}\n` +
          `- **Cited Tender Clause:** ${clr.citedDocument}, p.${clr.citedPage}\n` +
          `- **Exact Quote:** "${clr.citedQuote}"\n` +
          `- **Question for Bidder:** ${clr.question}\n`,
      ),
    ].join("\n");
  }

  function handleDownloadMd() {
    const md = exportClarificationsMarkdown();
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${c.referenceNumber}-clarifications.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleCopyMd() {
    await navigator.clipboard?.writeText(exportClarificationsMarkdown());
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div
        className="pa-card"
        style={{
          borderColor: "rgba(158, 98, 0, 0.35)",
          background: "var(--pa-warn-soft)",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <MailWarning size={16} style={{ color: "var(--pa-warn)" }} />
          <div style={{ fontSize: 13 }}>
            <strong>Delivery Status: Not sent</strong> — No email or e-procurement messaging
            integration is connected. Export or copy drafts manually after Gate (b) sign-off.
          </div>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button
            type="button"
            className="pa-btn small"
            onClick={handleCopyMd}
            disabled={c.clarifications.length === 0}
          >
            <Copy size={13} />
            {copied ? "Copied" : "Copy Drafts"}
          </button>
          <button
            type="button"
            className="pa-btn small"
            onClick={handleDownloadMd}
            disabled={c.clarifications.length === 0}
          >
            <Download size={13} />
            Export .MD
          </button>
        </div>
      </div>

      <div className="pa-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
          <div>
            <span className="pa-kicker">Cited Clarification Drafts</span>
            <h2 style={{ fontSize: 18, fontWeight: 500, marginTop: 4 }}>
              Questions Linked to Tender Rules ({c.clarifications.length})
            </h2>
          </div>
          <button
            type="button"
            className="pa-btn small"
            onClick={handleRefineWithAi}
            disabled={aiBusy || c.clarifications.length === 0 || !geminiConfigured}
            title={
              geminiConfigured
                ? "Refine wording using Gemini while preserving exact document citations"
                : "Set GEMINI_API_KEY on server to enable Gemini wording refinement"
            }
          >
            <Sparkles size={13.5} />
            {aiBusy ? "Refining…" : "Refine Wording with Gemini"}
          </button>
        </div>

        {error ? <div className="error-box">{error}</div> : null}

        {c.clarifications.length === 0 ? (
          <p style={{ fontSize: 13.5, color: "var(--pa-mute)" }}>
            Run the Compliance Matrix evaluation first to draft cited clarification questions for
            Missing, Not met, or Unclear items.
          </p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {c.clarifications.map((clr) => (
              <div
                key={clr.id}
                style={{
                  border: "1px solid var(--pa-line)",
                  borderRadius: 6,
                  padding: 14,
                  background: "var(--pa-bg)",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                  <strong>
                    Submission #{clr.submissionOrder} — {clr.companyName} ({clr.requirementCode})
                  </strong>
                  <span className={clr.status.includes("Approved") ? "pa-badge ok" : "pa-badge"}>
                    {clr.status}
                  </span>
                </div>
                <p style={{ fontSize: 13.5, marginTop: 8 }}>{clr.question}</p>
                <div
                  className="pa-num"
                  style={{ fontSize: 11.5, color: "var(--pa-t2)", marginTop: 6 }}
                >
                  Cited rule: {clr.citedDocument}, p.{clr.citedPage} — &ldquo;{clr.citedQuote}&rdquo;
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <form onSubmit={handleGateBSubmit} className="pa-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
          <div>
            <span className="pa-kicker">Named-Person Gate (b)</span>
            <h2 style={{ fontSize: 18, fontWeight: 500, marginTop: 4 }}>
              Approve Clarifications for Export
            </h2>
          </div>
          {c.gates.approve_clarifications ? (
            <span className="pa-badge ok">
              Signed by {c.gates.approve_clarifications.name} ({c.gates.approve_clarifications.role})
            </span>
          ) : (
            <span className="pa-badge warn">Sign-off required</span>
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
              required
            />
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span className="pa-kicker">Committee Role *</span>
            <input
              className="pa-input"
              placeholder="e.g. Procurement Chair"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              required
            />
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span className="pa-kicker">Decision</span>
            <select
              className="pa-select"
              value={decision}
              onChange={(e) => setDecision(e.target.value as "Approved" | "Held")}
            >
              <option value="Approved">Approved for manual export (Not sent)</option>
              <option value="Held">Held pending committee discussion</option>
            </select>
          </label>
        </div>

        <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span className="pa-kicker">Reason / Note</span>
          <input
            className="pa-input"
            placeholder="Reason recorded into SHA-256 audit log"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </label>

        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <button type="submit" className="pa-btn primary" disabled={!gateValid || busy}>
            <ShieldCheck size={14} />
            {busy ? "Recording Gate (b)…" : "Record Gate (b) Decision"}
          </button>
          {!gateValid ? (
            <span style={{ fontSize: 12, color: "var(--pa-mute)" }}>
              Enter both officer name and committee role to enable this button.
            </span>
          ) : null}
        </div>
      </form>
    </div>
  );
}

export function CaseReportTab({
  c,
  onCaseUpdated,
}: {
  c: BidBoxCase;
  onCaseUpdated: (next: BidBoxCase, notice?: string) => void;
}) {
  const [markdown, setMarkdown] = useState<string>("Generating review preview…");
  const [auditEntries, setAuditEntries] = useState<AuditEntry[]>([]);
  const [name, setName] = useState(c.gates.finalise_report?.name ?? "");
  const [role, setRole] = useState(c.gates.finalise_report?.role ?? "");
  const [reason, setReason] = useState(c.gates.finalise_report?.reason ?? "");
  const [busy, setBusy] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const gateValid = canSubmitGate(name, role);

  useEffect(() => {
    let active = true;
    verifyStoredAuditLog().then(async ({ entries }) => {
      if (!active) return;
      setAuditEntries(entries);
      const md = await buildEvaluationReportMarkdown(c, entries);
      if (active) setMarkdown(md);
    });
    return () => {
      active = false;
    };
  }, [c]);

  async function handleGateCSubmit(e: FormEvent) {
    e.preventDefault();
    if (!gateValid || busy) return;
    setBusy(true);
    setError(null);
    try {
      const updated = await submitFinaliseReportGate(c.id, { name, role, reason });
      const { entries } = await verifyStoredAuditLog();
      setAuditEntries(entries);
      setMarkdown(await buildEvaluationReportMarkdown(updated, entries));
      onCaseUpdated(updated, `Gate (c) finalised by ${name} (${role}). Report ready for committee.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  function handleExportMarkdown() {
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${c.referenceNumber}-review-file.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleExportPdf() {
    if (pdfBusy) return;
    setPdfBusy(true);
    setError(null);
    try {
      const { entries } = await verifyStoredAuditLog();
      setAuditEntries(entries);
      const bytes = await buildStructuredEvaluationReportPdf(c, entries);
      const pdfBlob = new Blob([bytes.buffer as ArrayBuffer], { type: "application/pdf" });
      const url = URL.createObjectURL(pdfBlob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${c.referenceNumber}-committee-report.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setPdfBusy(false);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <form onSubmit={handleGateCSubmit} className="pa-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
          <div>
            <span className="pa-kicker">Named-Person Gate (c)</span>
            <h2 style={{ fontSize: 18, fontWeight: 500, marginTop: 4 }}>
              Finalise Committee Review File
            </h2>
          </div>
          {c.gates.finalise_report ? (
            <span className="pa-badge ok">
              <CheckCircle2 size={12} />
              Finalised by {c.gates.finalise_report.name}
            </span>
          ) : (
            <span className="pa-badge warn">Awaiting Gate (c) sign-off</span>
          )}
        </div>

        {error ? <div className="error-box">{error}</div> : null}

        <div className="pa-grid-3">
          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span className="pa-kicker">Named Officer *</span>
            <input
              className="pa-input"
              placeholder="Full name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span className="pa-kicker">Committee Role *</span>
            <input
              className="pa-input"
              placeholder="e.g. Evaluation Committee Secretary"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              required
            />
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span className="pa-kicker">Sign-Off Note</span>
            <input
              className="pa-input"
              placeholder="Review completeness note"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
        </div>

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <button type="submit" className="pa-btn primary" disabled={!gateValid || busy}>
            <Lock size={13.5} />
            {busy ? "Finalising…" : "Finalise Report (Gate c)"}
          </button>
          <button type="button" className="pa-btn" onClick={handleExportPdf} disabled={pdfBusy}>
            <FileDown size={14} />
            {pdfBusy ? "Building Structured PDF…" : "Download PDF Report"}
          </button>
          <button type="button" className="pa-btn" onClick={handleExportMarkdown}>
            <Download size={14} />
            Export Markdown (.md)
          </button>
          {!gateValid ? (
            <span style={{ fontSize: 12, color: "var(--pa-mute)" }}>
              Name and role required before finalising.
            </span>
          ) : null}
        </div>
      </form>

      <div className="pa-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
          <div>
            <span className="pa-kicker">Committee Pack Preview</span>
            <h3 style={{ fontSize: 16, fontWeight: 500, marginTop: 4 }}>
              Cited Report ({auditEntries.length} audit entries referenced)
            </h3>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <button
              type="button"
              className="pa-btn primary small"
              onClick={handleExportPdf}
              disabled={pdfBusy}
            >
              <FileDown size={13.5} />
              {pdfBusy ? "Generating PDF…" : "Download PDF Report"}
            </button>
            <span className="pa-badge">Prepared for committee decision. No award decision is made or implied.</span>
          </div>
        </div>

        <pre
          style={{
            marginTop: 6,
            padding: 16,
            borderRadius: 6,
            border: "1px solid var(--pa-line)",
            background: "var(--pa-bg)",
            fontFamily: "var(--pa-mono)",
            fontSize: 12,
            lineHeight: 1.65,
            whiteSpace: "pre-wrap",
            overflowX: "auto",
            maxHeight: 540,
            overflowY: "auto",
          }}
        >
          {markdown}
        </pre>
      </div>
    </div>
  );
}
