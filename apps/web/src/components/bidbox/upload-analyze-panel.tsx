"use client";

import Link from "next/link";
import { useEffect, useState, type ChangeEvent, type DragEvent } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  FileUp,
  ShieldAlert,
} from "lucide-react";
import {
  analyzeAndIngestOfficerFiles,
  loadStoredCases,
  type OfficerUploadRoleHint,
  type UploadAnalysisResult,
} from "@/lib/bidbox/client-store";
import { formatMoney } from "@/lib/bidbox/math";
import type { BidBoxCase, CountryCode } from "@/lib/bidbox/types";

const KIND_LABELS: Record<
  UploadAnalysisResult["filesAnalyzed"][number]["detectedKind"],
  string
> = {
  tender_pdf: "Tender Spec Document",
  bid_pdf: "Bidder Submission Doc",
  contract_pdf: "Awarded Contract Doc",
  bid_schedule_csv: "Price Schedule CSV",
  reference_prices_csv: "Reference Prices CSV",
  delivery_log_csv: "Delivery History CSV",
};

export function UploadAndAnalyzePanel({
  lockedCaseId,
  onAnalyzed,
  onNavigateTab,
  title = "Quick Upload & Analyze (PDF & CSV)",
  subtitle = "Drop or select tender PDFs, bidder submission PDFs, or CSV price schedules. Files are redacted, verified, and analyzed immediately.",
}: {
  lockedCaseId?: string;
  onAnalyzed?: (updatedCase: BidBoxCase, summary: UploadAnalysisResult) => void;
  onNavigateTab?: (tab: "requirements" | "matrix" | "math" | "history" | "report") => void;
  title?: string;
  subtitle?: string;
}) {
  const [cases, setCases] = useState<BidBoxCase[]>([]);
  const [targetCase, setTargetCase] = useState<string>(lockedCaseId ?? "NEW");
  const [country, setCountry] = useState<CountryCode>("ET");
  const [roleHint, setRoleHint] = useState<OfficerUploadRoleHint>("auto");
  const [companyName, setCompanyName] = useState("");
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<UploadAnalysisResult | null>(null);

  useEffect(() => {
    if (!lockedCaseId) {
      setCases(loadStoredCases());
    }
  }, [lockedCaseId]);

  useEffect(() => {
    if (lockedCaseId) setTargetCase(lockedCaseId);
  }, [lockedCaseId]);

  async function processFileList(fileList: FileList | File[]) {
    const picked = Array.from(fileList);
    if (picked.length === 0) return;

    setBusy(true);
    setError(null);
    try {
      const payloads = await Promise.all(
        picked.map(async (f) => ({
          name: f.name,
          type: f.type || "application/octet-stream",
          buffer: await f.arrayBuffer(),
          roleHint,
          companyName: companyName.trim() || undefined,
        })),
      );

      const res = await analyzeAndIngestOfficerFiles({
        caseId: lockedCaseId ?? targetCase,
        files: payloads,
        newCaseMeta: {
          country,
        },
      });

      setResult(res.summary);
      setCompanyName("");
      if (!lockedCaseId) {
        setCases(loadStoredCases());
        setTargetCase(res.updatedCase.id);
      }
      if (onAnalyzed) {
        onAnalyzed(res.updatedCase, res.summary);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  function handleInputChange(e: ChangeEvent<HTMLInputElement>) {
    if (e.target.files && e.target.files.length > 0) {
      void processFileList(e.target.files);
      e.target.value = "";
    }
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
    if (busy) return;
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void processFileList(e.dataTransfer.files);
    }
  }

  return (
    <div className="pa-card">
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          flexWrap: "wrap",
          gap: 10,
        }}
      >
        <div>
          <span className="pa-kicker">
            Instant PDF &amp; CSV Ingestion · Auto PII Redaction · Deterministic Checks
          </span>
          <h2 style={{ fontSize: 18, fontWeight: 500, marginTop: 4 }}>{title}</h2>
          <p style={{ fontSize: 13, color: "var(--pa-t2)", marginTop: 3 }}>{subtitle}</p>
        </div>
        <span className="pa-badge ok">Works offline in browser · Zero LLM math</span>
      </div>

      <div className="pa-grid-3" style={{ alignItems: "end" }}>
        {!lockedCaseId ? (
          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span className="pa-kicker">Destination Case</span>
            <select
              className="pa-select"
              value={targetCase}
              onChange={(e) => setTargetCase(e.target.value)}
            >
              <option value="NEW">Create New Review Case automatically</option>
              {cases.map((cs) => (
                <option key={cs.id} value={cs.id}>
                  {cs.referenceNumber} — {cs.title.slice(0, 38)}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        {!lockedCaseId && targetCase === "NEW" ? (
          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span className="pa-kicker">Country Profile</span>
            <select
              className="pa-select"
              value={country}
              onChange={(e) => setCountry(e.target.value as CountryCode)}
            >
              <option value="ET">Ethiopia (EFDA · ETB)</option>
              <option value="KE">Kenya (PPB · KES)</option>
              <option value="CUSTOM">Custom Country Profile</option>
            </select>
          </label>
        ) : null}

        <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span className="pa-kicker">File Type / Role</span>
          <select
            className="pa-select"
            value={roleHint}
            onChange={(e) => setRoleHint(e.target.value as OfficerUploadRoleHint)}
          >
            <option value="auto">Auto-detect PDF / CSV (Recommended)</option>
            <option value="tender">Tender Specification (PDF / DOCX / TXT)</option>
            <option value="bid">Bidder Submission / Price Schedule (PDF / CSV)</option>
            <option value="contract">Awarded Contract (PDF / CSV)</option>
            <option value="reference_prices">Reference Price List (CSV)</option>
            <option value="delivery_log">Supplier Delivery History (CSV)</option>
          </select>
        </label>

        <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span className="pa-kicker">Company Name (Optional)</span>
          <input
            className="pa-input"
            placeholder="Auto-filled from filename if blank"
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
            disabled={
              roleHint === "tender" ||
              roleHint === "reference_prices" ||
              roleHint === "delivery_log"
            }
          />
        </label>
      </div>

      {/* Drag & Drop Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        style={{
          border: dragging
            ? "2px dashed var(--pa-ac)"
            : "1.5px dashed var(--pa-line-strong)",
          background: dragging ? "var(--pa-ac-soft)" : "var(--pa-bg)",
          borderRadius: 6,
          padding: "22px 18px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          textAlign: "center",
          gap: 10,
          transition: "background 140ms ease, border-color 140ms ease",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            color: "var(--pa-ac)",
          }}
        >
          <FileText size={20} />
          <FileSpreadsheet size={20} />
          <FileUp size={20} />
        </div>
        <div style={{ fontSize: 14, fontWeight: 500 }}>
          {busy
            ? "Extracting pages, redacting personal data, and running arithmetic & compliance checks…"
            : "Drag & drop PDF or CSV files here, or browse from your computer"}
        </div>
        <div style={{ fontSize: 12, color: "var(--pa-mute)", maxWidth: "62ch" }}>
          Supports multi-file upload: <strong>.pdf</strong>, <strong>.csv</strong> (bid price
          schedules, reference price tables, delivery logs), <strong>.docx</strong>,{" "}
          <strong>.txt</strong>, and scanned images (marked Unclear for human review).
        </div>
        <label className="pa-btn primary" style={{ cursor: "pointer", marginTop: 4 }}>
          <FileUp size={14} />
          <span>{busy ? "Analyzing Files…" : "Choose PDF / CSV Files to Analyze"}</span>
          <input
            type="file"
            multiple
            accept=".pdf,.csv,.docx,.txt,.md,image/*"
            onChange={handleInputChange}
            style={{ display: "none" }}
            disabled={busy}
          />
        </label>
      </div>

      {error ? <div className="error-box">{error}</div> : null}

      {/* Instant Analysis Result */}
      {result ? (
        <div
          style={{
            border: "1px solid rgba(18, 128, 74, 0.35)",
            background: "var(--pa-bg)",
            borderRadius: 6,
            padding: 16,
            display: "flex",
            flexDirection: "column",
            gap: 12,
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-start",
              flexWrap: "wrap",
              gap: 10,
            }}
          >
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <CheckCircle2 size={16} style={{ color: "var(--pa-ok)" }} />
                <strong style={{ fontSize: 15 }}>
                  Analysis Complete — {result.caseReference}
                </strong>
                {result.createdNewCase ? (
                  <span className="pa-badge accent">New case created</span>
                ) : null}
              </div>
              <p style={{ fontSize: 13.5, marginTop: 6 }}>{result.plainSummary}</p>
            </div>

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {onNavigateTab ? (
                <>
                  {result.extractedRequirements.length > 0 ? (
                    <button
                      type="button"
                      className="pa-btn small"
                      onClick={() => onNavigateTab("requirements")}
                    >
                      Inspect Rules (Gate a)
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="pa-btn small"
                    onClick={() => onNavigateTab("math")}
                  >
                    Price Chart &amp; Math
                  </button>
                  <button
                    type="button"
                    className="pa-btn primary small"
                    onClick={() => onNavigateTab("report")}
                  >
                    PDF Report
                    <ArrowRight size={12.5} />
                  </button>
                </>
              ) : (
                <Link
                  href={`/app/cases/${result.caseId}`}
                  className="pa-btn primary small"
                >
                  Open Full Review Case
                  <ArrowRight size={12.5} />
                </Link>
              )}
            </div>
          </div>

          {/* Per-file summary cards */}
          <div className="pa-table-wrap">
            <table className="pa-table">
              <thead>
                <tr>
                  <th>File</th>
                  <th>Detected Type</th>
                  <th>Pages / Rows</th>
                  <th>PII Redacted</th>
                  <th>Extracted Result</th>
                </tr>
              </thead>
              <tbody>
                {result.filesAnalyzed.map((fa) => (
                  <tr key={fa.filename}>
                    <td style={{ fontWeight: 500 }}>{fa.filename}</td>
                    <td>
                      <span className="pa-badge accent">
                        {KIND_LABELS[fa.detectedKind]}
                      </span>
                    </td>
                    <td className="pa-num">
                      {fa.detectedKind.endsWith("_csv")
                        ? `${
                            fa.priceLinesExtracted +
                            fa.referenceRowsImported +
                            fa.deliveryRowsImported
                          } row(s)`
                        : `${fa.readablePages}/${fa.pagesTotal} readable`}
                    </td>
                    <td className="pa-num">{fa.redactedCount}</td>
                    <td style={{ fontSize: 12.5 }}>
                      {[
                        fa.requirementsExtracted > 0
                          ? `${fa.requirementsExtracted} tender rule(s)`
                          : "",
                        fa.priceLinesExtracted > 0
                          ? `${fa.priceLinesExtracted} price line(s)`
                          : "",
                        fa.referenceRowsImported > 0
                          ? `${fa.referenceRowsImported} reference price(s)`
                          : "",
                        fa.deliveryRowsImported > 0
                          ? `${fa.deliveryRowsImported} delivery log(s)`
                          : "",
                        fa.unreadablePages > 0
                          ? `${fa.unreadablePages} unreadable page(s) -> Unclear`
                          : "",
                        fa.promptInjectionsDetected > 0
                          ? `${fa.promptInjectionsDetected} evaluator-instruction alert(s)`
                          : "",
                      ]
                        .filter(Boolean)
                        .join(" · ") || "Extracted text stored cleanly"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Key Findings Highlight */}
          {result.arithmeticFindings.length > 0 || result.outlierAlerts.length > 0 ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {result.arithmeticFindings.slice(0, 4).map((f) => (
                <div
                  key={f.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    fontSize: 12.5,
                    padding: "7px 10px",
                    borderRadius: 4,
                    background: "var(--pa-warn-soft)",
                    border: "1px solid rgba(158, 98, 0, 0.3)",
                  }}
                >
                  <AlertTriangle size={14} style={{ color: "var(--pa-warn)", flexShrink: 0 }} />
                  <span>
                    <strong>
                      Arithmetic (#{f.submissionOrder} {f.companyName}):
                    </strong>{" "}
                    {f.proposedCorrection}
                  </span>
                </div>
              ))}
              {result.outlierAlerts.slice(0, 4).map((o, idx) => (
                <div
                  key={`${o.itemName}_${o.submissionOrder}_${idx}`}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    fontSize: 12.5,
                    padding: "7px 10px",
                    borderRadius: 4,
                    background: "var(--pa-warn-soft)",
                    border: "1px solid rgba(158, 98, 0, 0.3)",
                  }}
                >
                  <ShieldAlert size={14} style={{ color: "var(--pa-warn)", flexShrink: 0 }} />
                  <span>
                    <strong>
                      Price Outlier ({o.itemName} · #{o.submissionOrder} {o.companyName}):
                    </strong>{" "}
                    {formatMoney(o.unitPrice, o.currency)} vs median{" "}
                    {o.median !== null ? formatMoney(o.median, o.currency) : "N/A"} ({o.note})
                  </span>
                </div>
              ))}
            </div>
          ) : null}

          <div
            style={{
              padding: "8px 10px",
              borderRadius: 4,
              background: "var(--pa-ac-soft)",
              border: "1px solid rgba(79, 93, 224, 0.25)",
              fontSize: 12.5,
            }}
          >
            <strong>Next step:</strong> {result.nextStep}
          </div>
        </div>
      ) : null}
    </div>
  );
}
