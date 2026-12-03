"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowRight,
  CheckCircle2,
  FileText,
  FileUp,
  FolderPlus,
  RotateCcw,
  ShieldAlert,
} from "lucide-react";
import {
  createNewBidBoxCase,
  loadStoredCases,
  resetSandboxAll,
} from "@/lib/bidbox/client-store";
import { COUNTRY_PROFILES } from "@/lib/bidbox/seed-data";
import type { BidBoxCase, CaseMode, CaseStatus, CountryCode } from "@/lib/bidbox/types";
import { UploadAndAnalyzePanel } from "./upload-analyze-panel";

const STATUS_BADGE: Record<CaseStatus, string> = {
  Setup: "pa-badge",
  "Requirements locked": "pa-badge accent",
  Evaluating: "pa-badge warn",
  "Awaiting approval": "pa-badge warn",
  "Report ready": "pa-badge ok",
};

export function CasesListClient({ backendConfigured }: { backendConfigured: boolean }) {
  const [cases, setCases] = useState<BidBoxCase[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [showUpload, setShowUpload] = useState(false);
  const [mode, setMode] = useState<CaseMode>("tender-evaluation");
  const [country, setCountry] = useState<CountryCode>("ET");
  const [currency, setCurrency] = useState("ETB");
  const [referenceNumber, setReferenceNumber] = useState("");
  const [title, setTitle] = useState("");
  const [bidDeadline, setBidDeadline] = useState("2026-12-15");
  const [contractorName, setContractorName] = useState("");
  const [includeSampleRefs, setIncludeSampleRefs] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setCases(loadStoredCases());
  }, []);

  function handleCountryChange(next: CountryCode) {
    setCountry(next);
    setCurrency(COUNTRY_PROFILES[next].currency);
  }

  async function handleCreateCase(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const { newCase } = await createNewBidBoxCase({
        referenceNumber: referenceNumber || `MED-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 899)}`,
        title,
        mode,
        country,
        currency,
        bidDeadline,
        contractorName,
        includeSampleRefs,
      });
      setCases(loadStoredCases());
      setShowCreate(false);
      setTitle("");
      setReferenceNumber("");
      setContractorName("");
      setNotice(`Created case ${newCase.referenceNumber} (${newCase.country} · ${newCase.currency}).`);
    } finally {
      setBusy(false);
    }
  }

  async function handleResetSandbox() {
    setBusy(true);
    try {
      const res = await resetSandboxAll();
      setCases(res.cases);
      setNotice("Restored Synthetic Sandbox tender and post-award sample cases.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="pa-page-head">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span className="pa-kicker">Procurement Review Cases</span>
            <span className={backendConfigured ? "pa-badge ok" : "pa-badge warn"}>
              {backendConfigured ? "Connected API" : "Sandbox Mode (Local Browser Store)"}
            </span>
          </div>
          <h1>Tender &amp; Contract Review Cases</h1>
          <p className="pa-page-sub">
            Prepare cited review files for human procurement committees. Each case tracks locked
            tender rules, verified page quotes, deterministic price math, and committee gates.
          </p>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            className="pa-btn"
            onClick={handleResetSandbox}
            disabled={busy}
          >
            <RotateCcw size={13.5} />
            Reset Synthetic Sandbox
          </button>
          <button
            type="button"
            className="pa-btn"
            onClick={() => setShowUpload((v) => !v)}
          >
            <FileUp size={14} />
            {showUpload ? "Hide Quick Upload" : "Upload PDF / CSV"}
          </button>
          <button
            type="button"
            className="pa-btn primary"
            onClick={() => setShowCreate((v) => !v)}
          >
            <FolderPlus size={14} />
            {showCreate ? "Close Form" : "New Review Case"}
          </button>
        </div>
      </div>

      {!backendConfigured ? (
        <div
          className="pa-card"
          style={{
            marginBottom: 18,
            borderColor: "rgba(158, 98, 0, 0.35)",
            background: "var(--pa-warn-soft)",
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <ShieldAlert size={16} style={{ color: "var(--pa-warn)", flexShrink: 0 }} />
            <div style={{ fontSize: 13 }}>
              <strong>Sandbox Notice:</strong> Sample tenders and suppliers are{" "}
              <span className="pa-badge">Synthetic</span> fictional entities stored in your
              browser. Set <code>BIDBOX_API_URL</code> to persist to an institution server.
            </div>
          </div>
          <Link href="/app/integrations" className="pa-btn small">
            Inspect Integrations
          </Link>
        </div>
      ) : null}

      {notice ? (
        <div
          className="pa-card"
          style={{
            marginBottom: 18,
            borderColor: "rgba(18, 128, 74, 0.35)",
            background: "var(--pa-ok-soft)",
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
          }}
        >
          <CheckCircle2 size={15} style={{ color: "var(--pa-ok)" }} />
          <span style={{ fontSize: 13 }}>{notice}</span>
        </div>
      ) : null}

      {showUpload ? (
        <div style={{ marginBottom: 22 }}>
          <UploadAndAnalyzePanel
            onAnalyzed={(_updated, summary) => {
              setCases(loadStoredCases());
              setNotice(summary.plainSummary);
            }}
          />
        </div>
      ) : null}

      {showCreate ? (
        <form onSubmit={handleCreateCase} className="pa-card" style={{ marginBottom: 22 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h2 style={{ fontSize: 17, fontWeight: 600 }}>Create New Review Case</h2>
            <span className="pa-badge accent">Real Uploaded Docs Mode</span>
          </div>

          <div className="pa-grid-3">
            <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span className="pa-kicker">Review Mode</span>
              <select
                className="pa-select"
                value={mode}
                onChange={(e) => setMode(e.target.value as CaseMode)}
              >
                <option value="tender-evaluation">Tender &amp; Bids Review (Full)</option>
                <option value="post-award">Post-Award Contract Review (Price &amp; Supplier)</option>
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
                <option value="CUSTOM">Custom Country Profile</option>
              </select>
            </label>

            <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span className="pa-kicker">Base Currency</span>
              <input
                className="pa-input"
                value={currency}
                onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                maxLength={6}
                required
              />
            </label>
          </div>

          <div className="pa-grid-3">
            <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span className="pa-kicker">Reference Number</span>
              <input
                className="pa-input"
                placeholder="e.g. MOH-MED-2026-089"
                value={referenceNumber}
                onChange={(e) => setReferenceNumber(e.target.value)}
                required
              />
            </label>

            <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span className="pa-kicker">Case Title</span>
              <input
                className="pa-input"
                placeholder="e.g. Regional Essential Antibiotics Supply"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </label>

            <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span className="pa-kicker">
                {mode === "post-award" ? "Award Date" : "Bid Submission Deadline"}
              </span>
              <input
                type="date"
                className="pa-input"
                value={bidDeadline}
                onChange={(e) => setBidDeadline(e.target.value)}
                required
              />
            </label>
          </div>

          {mode === "post-award" ? (
            <label style={{ display: "flex", flexDirection: "column", gap: 6, maxWidth: 420 }}>
              <span className="pa-kicker">Contracted Company Name</span>
              <input
                className="pa-input"
                placeholder="e.g. Horizon Pharmaceuticals PLC"
                value={contractorName}
                onChange={(e) => setContractorName(e.target.value)}
              />
            </label>
          ) : null}

          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
            <input
              type="checkbox"
              checked={includeSampleRefs}
              onChange={(e) => setIncludeSampleRefs(e.target.checked)}
            />
            Preload country synthetic reference prices &amp; supplier history (or leave blank to upload your own CSV)
          </label>

          <div style={{ display: "flex", gap: 10 }}>
            <button type="submit" className="pa-btn primary" disabled={busy}>
              {busy ? "Creating…" : "Create Review Case"}
            </button>
            <button type="button" className="pa-btn" onClick={() => setShowCreate(false)}>
              Cancel
            </button>
          </div>
        </form>
      ) : null}

      <div className="pa-grid-2">
        {cases.map((c) => {
          const profile = COUNTRY_PROFILES[c.country];
          return (
            <div key={c.id} className="pa-card" style={{ justifyContent: "space-between" }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    flexWrap: "wrap",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                    <span className="pa-num" style={{ fontSize: 11.5, color: "var(--pa-mute)" }}>
                      {c.referenceNumber}
                    </span>
                    {c.synthetic ? <span className="pa-badge warn">Synthetic</span> : null}
                    <span className="pa-badge">
                      {c.mode === "post-award" ? "Post-Award" : "Tender + Bids"}
                    </span>
                  </div>
                  <span className={STATUS_BADGE[c.status]}>{c.status}</span>
                </div>

                <h2 style={{ fontSize: 18, fontWeight: 500, letterSpacing: "-0.02em" }}>
                  {c.title}
                </h2>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
                    gap: 8,
                    padding: "10px 0",
                    borderTop: "1px solid var(--pa-line)",
                    borderBottom: "1px solid var(--pa-line)",
                    fontSize: 12,
                  }}
                >
                  <div>
                    <div className="pa-kicker">Country</div>
                    <div>{profile.name} ({c.currency})</div>
                  </div>
                  <div>
                    <div className="pa-kicker">Documents</div>
                    <div className="pa-num">{c.documents.length}</div>
                  </div>
                  <div>
                    <div className="pa-kicker">Submissions</div>
                    <div className="pa-num">{c.bidders.length}</div>
                  </div>
                  <div>
                    <div className="pa-kicker">Rules</div>
                    <div className="pa-num">
                      {c.requirements.length} {c.requirementsLocked ? "(Locked)" : "(Unlocked)"}
                    </div>
                  </div>
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                  marginTop: 6,
                }}
              >
                <span className="pa-num" style={{ fontSize: 11.5, color: "var(--pa-mute)" }}>
                  <FileText size={12} style={{ display: "inline", marginRight: 5 }} />
                  Deadline: {c.bidDeadline}
                </span>
                <Link href={`/app/cases/${c.id}`} className="pa-btn primary small">
                  Open Review File
                  <ArrowRight size={13} />
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
