"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { verifyAuditLog } from "@/lib/bidbox/audit";
import {
  resetSandboxAll,
  saveAuditLog,
  verifyStoredAuditLog,
} from "@/lib/bidbox/client-store";
import type { AuditEntry, AuditVerificationResult } from "@/lib/bidbox/types";

export function AuditLogClient() {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [verification, setVerification] = useState<AuditVerificationResult | null>(null);
  const [selectedSeq, setSelectedSeq] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  async function refreshVerification() {
    setBusy(true);
    try {
      const { entries: loaded, result } = await verifyStoredAuditLog();
      setEntries(loaded);
      setVerification(result);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    refreshVerification();
  }, []);

  async function handleTamperDemo() {
    if (entries.length === 0) return;
    const targetIdx = entries.length > 1 ? 1 : 0;
    const modified = entries.map((e, i) =>
      i === targetIdx
        ? {
            ...e,
            outputs: { tamperedDemo: true, note: "Simulated unlogged field modification" },
          }
        : e,
    );
    saveAuditLog(modified);
    setEntries(modified);
    setVerification(await verifyAuditLog(modified));
  }

  async function handleRestoreVerified() {
    setBusy(true);
    try {
      const { audit } = await resetSandboxAll();
      setEntries(audit);
      setVerification(await verifyAuditLog(audit));
    } finally {
      setBusy(false);
    }
  }

  const selectedEntry =
    selectedSeq !== null ? entries.find((e) => e.seq === selectedSeq) ?? null : null;

  return (
    <div>
      <div className="pa-page-head">
        <div>
          <span className="pa-kicker">Tamper-Evident Audit Trail</span>
          <h1>SHA-256 Chained Audit Log</h1>
          <p className="pa-page-sub">
            Every document upload, PII redaction, requirement lock, gate sign-off, and AI
            check is hashed with SHA-256 and chained to the prior entry&apos;s hash.
          </p>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            className="pa-btn primary"
            onClick={refreshVerification}
            disabled={busy}
          >
            <ShieldCheck size={14} />
            Verify log
          </button>
          <button
            type="button"
            className="pa-btn"
            onClick={handleTamperDemo}
            disabled={busy || entries.length === 0}
            title="Test integrity checker by altering one entry in browser storage"
          >
            <AlertTriangle size={14} />
            Simulate Tamper Check
          </button>
          <button type="button" className="pa-btn" onClick={handleRestoreVerified} disabled={busy}>
            <RotateCcw size={14} />
            Restore Clean Log
          </button>
        </div>
      </div>

      {verification ? (
        <div
          className="pa-card"
          style={{
            marginBottom: 18,
            borderColor: verification.valid
              ? "rgba(18, 128, 74, 0.4)"
              : "rgba(196, 49, 49, 0.45)",
            background: verification.valid ? "var(--pa-ok-soft)" : "var(--pa-bad-soft)",
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 12,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {verification.valid ? (
              <CheckCircle2 size={18} style={{ color: "var(--pa-ok)" }} />
            ) : (
              <ShieldAlert size={18} style={{ color: "var(--pa-bad)" }} />
            )}
            <div>
              <strong style={{ fontSize: 15 }}>{verification.statusLabel}</strong>
              <div style={{ fontSize: 12.5, color: "var(--pa-t2)", marginTop: 2 }}>
                {verification.valid
                  ? `All ${verification.entryCount} sequential SHA-256 links verified.`
                  : verification.reason}
              </div>
            </div>
          </div>

          <span className="pa-num" style={{ fontSize: 11.5 }}>
            Root: {verification.rootHash.slice(0, 24)}…
          </span>
        </div>
      ) : null}

      <div className={`pa-market-split${selectedEntry ? " has-drawer" : ""}`}>
        <div className="pa-table-wrap">
          <table className="pa-table">
            <thead>
              <tr>
                <th>Seq</th>
                <th>Timestamp</th>
                <th>Actor</th>
                <th>Action</th>
                <th>Case</th>
                <th>SHA-256 Hash</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => (
                <tr
                  key={e.seq}
                  onClick={() => setSelectedSeq(e.seq)}
                  style={{
                    cursor: "pointer",
                    background:
                      selectedSeq === e.seq ? "var(--pa-ac-soft)" : undefined,
                  }}
                >
                  <td className="pa-num">#{e.seq}</td>
                  <td className="pa-num" style={{ fontSize: 12 }}>
                    {e.timestamp.slice(0, 19).replace("T", " ")}
                  </td>
                  <td>{e.actor}</td>
                  <td className="pa-num">{e.action}</td>
                  <td className="pa-num" style={{ fontSize: 11.5 }}>
                    {e.caseId ?? "—"}
                  </td>
                  <td className="pa-num" style={{ fontSize: 11 }}>
                    {e.hash.slice(0, 16)}…
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {selectedEntry ? (
          <aside className="pa-card">
            <span className="pa-kicker">Entry #{selectedEntry.seq} Details</span>
            <h2 style={{ fontSize: 16, fontWeight: 600 }}>{selectedEntry.action}</h2>
            <div style={{ fontSize: 12.5, color: "var(--pa-t2)" }}>
              Actor: <strong>{selectedEntry.actor}</strong>
            </div>
            <div className="pa-num" style={{ fontSize: 11, wordBreak: "break-all" }}>
              prevHash: {selectedEntry.prevHash}
            </div>
            <div className="pa-num" style={{ fontSize: 11, wordBreak: "break-all" }}>
              hash: {selectedEntry.hash}
            </div>
            <div>
              <span className="pa-kicker">Inputs</span>
              <pre
                style={{
                  marginTop: 4,
                  padding: 10,
                  borderRadius: 4,
                  background: "var(--pa-bg)",
                  border: "1px solid var(--pa-line)",
                  fontFamily: "var(--pa-mono)",
                  fontSize: 11,
                  whiteSpace: "pre-wrap",
                }}
              >
                {JSON.stringify(selectedEntry.inputs, null, 2)}
              </pre>
            </div>
            <div>
              <span className="pa-kicker">Outputs</span>
              <pre
                style={{
                  marginTop: 4,
                  padding: 10,
                  borderRadius: 4,
                  background: "var(--pa-bg)",
                  border: "1px solid var(--pa-line)",
                  fontFamily: "var(--pa-mono)",
                  fontSize: 11,
                  whiteSpace: "pre-wrap",
                }}
              >
                {JSON.stringify(selectedEntry.outputs, null, 2)}
              </pre>
            </div>
          </aside>
        ) : null}
      </div>
    </div>
  );
}
