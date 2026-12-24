"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import { ArrowRight, FileUp, Plus, ShieldCheck } from "lucide-react";
import {
  addBidderToCase,
  analyzeAndIngestOfficerFiles,
  assignDocumentToBidderAndClassify,
  uploadDocumentToCase,
} from "@/lib/bidbox/client-store";
import type {
  BidBoxCase,
  DocumentClassification,
} from "@/lib/bidbox/types";
import {
  checkBidderCompleteness,
  deriveDocumentProcessingStatus,
  DOCUMENT_CLASSIFICATIONS,
  inferDocumentClassification,
  type WorkspaceTabId,
} from "@/lib/bidbox/workflow";
import { HelpTip } from "./help-tip";

export function CaseBiddersTab({
  c,
  onCaseUpdated,
  onNavigateTab,
}: {
  c: BidBoxCase;
  onCaseUpdated: (next: BidBoxCase, notice?: string) => void;
  onNavigateTab: (tab: WorkspaceTabId) => void;
}) {
  const [companyName, setCompanyName] = useState("");
  const [country, setCountry] = useState("");
  const [targetBidderId, setTargetBidderId] = useState<string>("");
  const [docClass, setDocClass] = useState<DocumentClassification>("Technical Specification");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sortedBidders = [...c.bidders].sort(
    (a, b) => a.submissionOrder - b.submissionOrder,
  );

  async function handleAddBidder(e: FormEvent) {
    e.preventDefault();
    if (!companyName.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const updated = await addBidderToCase({
        caseId: c.id,
        companyName: companyName.trim(),
        country: country.trim() || undefined,
      });
      setCompanyName("");
      setCountry("");
      onCaseUpdated(updated, `Added bidder "${companyName.trim()}" to the submission register.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  async function handleBulkUpload(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      if (targetBidderId) {
        let working = c;
        for (const file of files) {
          const buffer = await file.arrayBuffer();
          working = await uploadDocumentToCase({
            caseId: c.id,
            role: c.mode === "post-award" ? "contract" : "bid",
            bidderId: targetBidderId,
            classification: docClass,
            filename: file.name,
            mimeType: file.type || "application/octet-stream",
            buffer,
          });
        }
        onCaseUpdated(
          working,
          `Uploaded ${files.length} file(s) and assigned to selected bidder.`,
        );
      } else {
        const prepared = await Promise.all(
          files.map(async (file) => ({
            name: file.name,
            type: file.type || "application/octet-stream",
            buffer: await file.arrayBuffer(),
            roleHint: "auto" as const,
          })),
        );
        const res = await analyzeAndIngestOfficerFiles({
          caseId: c.id,
          files: prepared,
        });
        onCaseUpdated(res.updatedCase, res.summary.plainSummary);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  }

  async function handleReassignDoc(
    documentId: string,
    bidderId: string,
    classification: DocumentClassification,
  ) {
    setBusy(true);
    setError(null);
    try {
      const updated = await assignDocumentToBidderAndClassify({
        caseId: c.id,
        documentId,
        bidderId,
        classification,
      });
      onCaseUpdated(updated, "Updated document assignment and classification.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  const bidderDocs = c.documents.filter((d) => d.role === "bid" || d.role === "contract");

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {/* Notice separating completeness from compliance */}
      <div
        className="pa-card"
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          flexWrap: "wrap",
          background: "var(--pa-bg)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13 }}>
          <ShieldCheck size={16} style={{ color: "var(--pa-ac)", flexShrink: 0 }} />
          <span>
            <strong>Document completeness is separate from compliance.</strong> Missing files or
            low-confidence scans are flagged for follow-up, never auto-rejected as non-compliant.
          </span>
        </div>
        <button
          type="button"
          className="pa-btn small"
          onClick={() => onNavigateTab("evaluation")}
        >
          Go to Evaluation
          <ArrowRight size={13} />
        </button>
      </div>

      {error ? (
        <div className="pa-badge bad" style={{ padding: "10px 12px", textTransform: "none", fontSize: 12.5 }}>
          {error}
        </div>
      ) : null}

      <div className="pa-grid-2" style={{ alignItems: "start" }}>
        {/* Add Bidder */}
        <form onSubmit={handleAddBidder} className="pa-section-panel">
          <div>
            <span className="pa-kicker">Participating Suppliers</span>
            <h2 style={{ fontSize: 16, fontWeight: 500, marginTop: 2 }}>Add a bidder</h2>
          </div>
          <div className="pa-grid-2">
            <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span className="pa-kicker">Company Name *</span>
              <input
                className="pa-input"
                placeholder="e.g. Abyssinia MedTech PLC"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                required
              />
            </label>
            <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span className="pa-kicker">Country (Optional)</span>
              <input
                className="pa-input"
                placeholder="e.g. Ethiopia"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
              />
            </label>
          </div>
          <div>
            <button type="submit" className="pa-btn small primary" disabled={busy}>
              <Plus size={13} />
              Add Bidder
            </button>
          </div>
        </form>

        {/* Bulk Document Upload */}
        <section className="pa-section-panel">
          <div>
            <span className="pa-kicker">Submission Documents</span>
            <h2 style={{ fontSize: 16, fontWeight: 500, marginTop: 2 }}>
              Upload &amp; classify files
            </h2>
          </div>
          <div className="pa-grid-2">
            <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span className="pa-kicker">Assign to Bidder</span>
              <select
                className="pa-select"
                value={targetBidderId}
                onChange={(e) => setTargetBidderId(e.target.value)}
              >
                <option value="">Auto-create / detect from file</option>
                {sortedBidders.map((b) => (
                  <option key={b.id} value={b.id}>
                    #{b.submissionOrder} {b.companyName}
                  </option>
                ))}
              </select>
            </label>
            <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span className="pa-kicker">Document Classification</span>
              <select
                className="pa-select"
                value={docClass}
                onChange={(e) => setDocClass(e.target.value as DocumentClassification)}
              >
                {DOCUMENT_CLASSIFICATIONS.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div>
            <label className="pa-btn small" style={{ cursor: busy ? "wait" : "pointer" }}>
              <FileUp size={13.5} />
              <span>{busy ? "Extracting & Redacting…" : "Upload PDF, DOCX, TXT, or CSV"}</span>
              <input
                type="file"
                multiple
                accept=".pdf,.docx,.txt,.md,.csv,.png,.jpg,.jpeg"
                onChange={handleBulkUpload}
                style={{ display: "none" }}
                disabled={busy}
              />
            </label>
          </div>
        </section>
      </div>

      {/* Bidder Register & Completeness */}
      <section className="pa-section-panel" data-tour="ws-bidders">
        <div>
          <span className="pa-kicker">Submission Order (No Ranking)</span>
          <h2 style={{ fontSize: 17, fontWeight: 500, marginTop: 2 }}>
            Registered Bidders ({sortedBidders.length})
          </h2>
        </div>

        {sortedBidders.length === 0 ? (
          <div className="pa-empty-state" style={{ padding: "20px 18px" }}>
            <p style={{ fontSize: 13.5, color: "var(--pa-t2)" }}>
              No bidders added yet. Add suppliers manually or upload submission files to register
              them automatically.
            </p>
          </div>
        ) : (
          <div className="pa-table-wrap">
            <table className="pa-table">
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Bidder</th>
                  <th>Files</th>
                  <th>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                      Document Completeness
                      <HelpTip
                        label="About document completeness"
                        text="Complete means files were uploaded and readable. This is separate from compliance — missing files are flagged for follow-up, never auto-rejected."
                      />
                    </span>
                  </th>
                  <th>Readability</th>
                  <th>Notes / Missing Documents</th>
                </tr>
              </thead>
              <tbody>
                {sortedBidders.map((b) => {
                  const comp = checkBidderCompleteness(c, b.id);
                  return (
                    <tr key={b.id}>
                      <td className="pa-num">#{b.submissionOrder}</td>
                      <td>
                        <div style={{ fontWeight: 500, color: "var(--pa-fg)" }}>
                          {b.companyName}
                        </div>
                        <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 3 }}>
                          <span style={{ fontSize: 12, color: "var(--pa-mute)" }}>
                            {b.country}
                          </span>
                          {b.synthetic ? <span className="pa-badge warn">Synthetic</span> : null}
                        </div>
                      </td>
                      <td className="pa-num">{comp.docCount}</td>
                      <td>
                        <span
                          className={
                            comp.completenessLabel === "Complete"
                              ? "pa-badge ok"
                              : comp.completenessLabel === "Partial"
                                ? "pa-badge warn"
                                : "pa-badge"
                          }
                        >
                          {comp.completenessLabel}
                        </span>
                      </td>
                      <td className="pa-num" style={{ fontSize: 12 }}>
                        {comp.readablePages} readable
                        {comp.lowConfidencePages > 0
                          ? ` · ${comp.lowConfidencePages} low-conf`
                          : ""}
                        {comp.unreadablePages > 0
                          ? ` · ${comp.unreadablePages} unreadable`
                          : ""}
                      </td>
                      <td style={{ fontSize: 12.5, color: "var(--pa-t2)" }}>
                        {comp.missingNotes.length === 0 ? (
                          <span style={{ color: "var(--pa-ok)" }}>Submission package present</span>
                        ) : (
                          comp.missingNotes.join(" · ")
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Document Classification & Assignment Table */}
      <section className="pa-section-panel">
        <div>
          <span className="pa-kicker">Document Register</span>
          <h2 style={{ fontSize: 17, fontWeight: 500, marginTop: 2 }}>
            Uploaded Submission Files ({bidderDocs.length})
          </h2>
        </div>

        {bidderDocs.length === 0 ? (
          <p style={{ fontSize: 13, color: "var(--pa-mute)" }}>
            No bidder submission files uploaded yet.
          </p>
        ) : (
          <div className="pa-table-wrap">
            <table className="pa-table">
              <thead>
                <tr>
                  <th>Filename</th>
                  <th>Assigned Bidder</th>
                  <th>Classification</th>
                  <th>Processing Status</th>
                  <th>Pages / PII</th>
                </tr>
              </thead>
              <tbody>
                {bidderDocs.map((doc) => {
                  const cls = inferDocumentClassification(doc);
                  const proc = deriveDocumentProcessingStatus(doc);
                  return (
                    <tr key={doc.id}>
                      <td style={{ fontWeight: 500 }}>{doc.filename}</td>
                      <td>
                        <select
                          className="pa-select"
                          style={{ height: 30, fontSize: 12, minWidth: 170 }}
                          value={doc.bidderId ?? ""}
                          onChange={(e) => handleReassignDoc(doc.id, e.target.value, cls)}
                          disabled={busy}
                        >
                          <option value="">Unassigned</option>
                          {sortedBidders.map((b) => (
                            <option key={b.id} value={b.id}>
                              #{b.submissionOrder} {b.companyName}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <select
                          className="pa-select"
                          style={{ height: 30, fontSize: 12, minWidth: 165 }}
                          value={cls}
                          onChange={(e) =>
                            handleReassignDoc(
                              doc.id,
                              doc.bidderId ?? "",
                              e.target.value as DocumentClassification,
                            )
                          }
                          disabled={busy}
                        >
                          {DOCUMENT_CLASSIFICATIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <span
                          className={
                            proc === "Processed"
                              ? "pa-badge ok"
                              : proc === "Unreadable"
                                ? "pa-badge bad"
                                : "pa-badge warn"
                          }
                        >
                          {proc}
                        </span>
                      </td>
                      <td className="pa-num" style={{ fontSize: 12 }}>
                        {doc.pages.length}p · {doc.redactedCount} redacted
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
