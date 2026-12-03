"use client";

import { useState, type ChangeEvent } from "react";
import { AlertTriangle, CheckCircle2, Info, Upload } from "lucide-react";
import {
  importDeliveryCsvToCase,
  importReferencePricesCsvToCase,
} from "@/lib/bidbox/client-store";
import {
  buildPriceComparisonTable,
  evaluatePriceSchedule,
  formatMoney,
} from "@/lib/bidbox/math";
import type { BidBoxCase } from "@/lib/bidbox/types";
import { PriceDistributionChart } from "./price-distribution-chart";

export function CaseArithmeticAndPricesTab({
  c,
  onCaseUpdated,
}: {
  c: BidBoxCase;
  onCaseUpdated: (next: BidBoxCase, notice?: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const priceEval = evaluatePriceSchedule(c.priceLineItems, c.bidders, c.currency);
  const comparisonRows = buildPriceComparisonTable({
    items: priceEval.recomputedItems,
    bidders: c.bidders,
    referencePrices: c.referencePrices,
    pastAwards: c.supplierAwards,
    targetCurrency: c.currency,
  });

  async function handleRefCsvUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const text = await file.text();
      const res = await importReferencePricesCsvToCase(c.id, text);
      onCaseUpdated(
        res.updatedCase,
        `Imported ${res.importedCount} reference price rows (${res.redactedCount} personal items redacted).`,
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {c.mode === "post-award" && c.contractSummary ? (
        <div className="pa-card">
          <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
            <div>
              <span className="pa-kicker">Post-Award Contract Summary</span>
              <h2 style={{ fontSize: 18, fontWeight: 500, marginTop: 4 }}>
                {c.contractSummary.contractorName} — {c.contractSummary.contractRef}
              </h2>
            </div>
            <span className="pa-badge">Awarded {c.contractSummary.awardedDate}</span>
          </div>
          <p style={{ fontSize: 13.5, color: "var(--pa-t2)" }}>{c.contractSummary.notes}</p>
        </div>
      ) : null}

      <div className="pa-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
          <div>
            <span className="pa-kicker">Deterministic Code Math (Zero AI Arithmetic)</span>
            <h2 style={{ fontSize: 18, fontWeight: 500, marginTop: 4 }}>
              Line-Item Arithmetic &amp; Currency Check
            </h2>
          </div>
          <span className="pa-badge accent">Base Currency: {c.currency}</span>
        </div>

        {priceEval.findings.length === 0 ? (
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13.5, color: "var(--pa-ok)" }}>
            <CheckCircle2 size={15} />
            <span>
              All stated Quantity × Unit Price line totals and currencies match computed values.
            </span>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {priceEval.findings.map((f) => (
              <div
                key={f.id}
                style={{
                  border: "1px solid rgba(158, 98, 0, 0.38)",
                  background: "var(--pa-warn-soft)",
                  borderRadius: 6,
                  padding: 12,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600, fontSize: 13 }}>
                  <AlertTriangle size={14} style={{ color: "var(--pa-warn)" }} />
                  <span>
                    Submission #{f.submissionOrder} ({f.companyName}) — {f.itemName}
                  </span>
                </div>
                <p style={{ fontSize: 13, marginTop: 6 }}>{f.proposedCorrection}</p>
                <p className="pa-num" style={{ fontSize: 11.5, color: "var(--pa-t2)", marginTop: 4 }}>
                  Evidence: {f.evidence.documentName}, p.{f.evidence.page} — &ldquo;{f.evidence.exactQuote}&rdquo;
                </p>
              </div>
            ))}
          </div>
        )}

        <div className="pa-table-wrap">
          <table className="pa-table">
            <thead>
              <tr>
                <th>Submission Order</th>
                <th>Company Name</th>
                <th>Stated Total</th>
                <th>Computed Total</th>
                <th>Currencies</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {priceEval.bidderTotals.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ color: "var(--pa-mute)" }}>
                    No itemized price lines extracted yet.
                  </td>
                </tr>
              ) : (
                priceEval.bidderTotals.map((bt) => (
                  <tr key={bt.bidderId}>
                    <td className="pa-num">#{bt.submissionOrder}</td>
                    <td>{bt.companyName}</td>
                    <td className="pa-num">{formatMoney(bt.statedGrandTotal, c.currency)}</td>
                    <td className="pa-num">{formatMoney(bt.computedGrandTotal, c.currency)}</td>
                    <td className="pa-num">{bt.currencies.join(", ") || "—"}</td>
                    <td>
                      {bt.hasMismatch || bt.hasMixedCurrency ? (
                        <span className="pa-badge warn">Proposed correction (committee decides)</span>
                      ) : (
                        <span className="pa-badge ok">Matches computed math</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="pa-card">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 12,
          }}
        >
          <div>
            <span className="pa-kicker">Median &amp; MAD Outlier Analysis</span>
            <h2 style={{ fontSize: 18, fontWeight: 500, marginTop: 4 }}>
              Information for the committee
            </h2>
            <p style={{ fontSize: 13, color: "var(--pa-t2)", marginTop: 3 }}>
              Bidders are listed strictly in submission order. No ranking or award preference is implied.
            </p>
          </div>

          <label className="pa-btn small" style={{ cursor: "pointer" }}>
            <Upload size={13.5} />
            <span>{busy ? "Importing CSV…" : "Upload Reference Prices CSV"}</span>
            <input
              type="file"
              accept=".csv,.txt"
              onChange={handleRefCsvUpload}
              style={{ display: "none" }}
              disabled={busy}
            />
          </label>
        </div>

        {error ? <div className="error-box">{error}</div> : null}

        {comparisonRows.length === 0 ? (
          <p style={{ fontSize: 13, color: "var(--pa-mute)" }}>
            Not enough itemized quotes to compute median/MAD statistics.
          </p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <PriceDistributionChart rows={comparisonRows} currency={c.currency} />
            {comparisonRows.map((row) => (
              <div
                key={row.itemCode + row.itemName}
                style={{
                  border: "1px solid var(--pa-line)",
                  borderRadius: 6,
                  padding: 14,
                  background: "var(--pa-bg)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 8,
                    marginBottom: 10,
                  }}
                >
                  <div>
                    <strong>{row.itemName}</strong>{" "}
                    <span className="pa-num" style={{ fontSize: 11.5, color: "var(--pa-mute)" }}>
                      ({row.itemCode} · {row.unit})
                    </span>
                  </div>
                  <div className="pa-num" style={{ fontSize: 12 }}>
                    Median:{" "}
                    <strong>
                      {row.median !== null
                        ? formatMoney(row.median, row.currency)
                        : "Not enough comparisons"}
                    </strong>{" "}
                    · MAD:{" "}
                    <strong>
                      {row.mad !== null ? formatMoney(row.mad, row.currency) : "—"}
                    </strong>{" "}
                    <span style={{ color: "var(--pa-mute)" }}>({row.comparisonNote})</span>
                  </div>
                </div>

                <div className="pa-table-wrap">
                  <table className="pa-table">
                    <thead>
                      <tr>
                        <th>Submission</th>
                        <th>Company</th>
                        <th>Quoted Unit Price</th>
                        <th>Flag</th>
                        <th>Committee Note</th>
                      </tr>
                    </thead>
                    <tbody>
                      {row.bidders.map((b) => (
                        <tr key={b.bidderId}>
                          <td className="pa-num">#{b.submissionOrder}</td>
                          <td>{b.companyName}</td>
                          <td className="pa-num">{formatMoney(b.unitPrice, b.currency)}</td>
                          <td>
                            <span
                              className={
                                b.status === "Unusually high" || b.status === "Unusually low"
                                  ? "pa-badge warn"
                                  : b.status === "Not enough comparisons"
                                    ? "pa-badge"
                                    : "pa-badge ok"
                              }
                            >
                              {b.status}
                            </span>
                          </td>
                          <td style={{ fontSize: 12.5 }}>{b.note}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        )}

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            fontSize: 12,
            color: "var(--pa-mute)",
            marginTop: 4,
          }}
        >
          <Info size={13.5} />
          <span>
            Active reference prices loaded: {c.referencePrices.length} row(s). CSV columns supported:{" "}
            <code>item_code,item_name,unit,unit_price,currency,source,date</code>.
          </span>
        </div>
      </div>
    </div>
  );
}

export function CaseSupplierHistoryTab({
  c,
  onCaseUpdated,
}: {
  c: BidBoxCase;
  onCaseUpdated: (next: BidBoxCase, notice?: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sortedBidders = [...c.bidders].sort(
    (a, b) => a.submissionOrder - b.submissionOrder,
  );

  async function handleDeliveryUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const text = await file.text();
      const res = await importDeliveryCsvToCase(c.id, text);
      onCaseUpdated(
        res.updatedCase,
        `Imported ${res.importedCount} delivery records (${res.redactedCount} personal items redacted).`,
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div className="pa-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
          <div>
            <span className="pa-kicker">Supplier Context</span>
            <h2 style={{ fontSize: 18, fontWeight: 500, marginTop: 4 }}>
              Past Awards &amp; Delivery History (Submitted Bidders)
            </h2>
            <p style={{ fontSize: 13, color: "var(--pa-t2)", marginTop: 3 }}>
              Missing records show &ldquo;No data&rdquo; honestly. Irregular patterns are noted neutrally as worth a closer look.
            </p>
          </div>
          <label className="pa-btn small" style={{ cursor: "pointer" }}>
            <Upload size={13.5} />
            <span>{busy ? "Uploading CSV…" : "Upload Delivery CSV"}</span>
            <input
              type="file"
              accept=".csv,.txt"
              onChange={handleDeliveryUpload}
              style={{ display: "none" }}
              disabled={busy}
            />
          </label>
        </div>

        {error ? <div className="error-box">{error}</div> : null}

        <div className="pa-table-wrap">
          <table className="pa-table">
            <thead>
              <tr>
                <th>Submission</th>
                <th>Company Name</th>
                <th>Past Awards</th>
                <th>Recorded Deliveries</th>
              </tr>
            </thead>
            <tbody>
              {sortedBidders.map((b) => {
                const awards = c.supplierAwards.filter(
                  (a) => a.companyName.toLowerCase() === b.companyName.toLowerCase(),
                );
                const deliveries = c.deliveryRecords.filter(
                  (d) => d.companyName.toLowerCase() === b.companyName.toLowerCase(),
                );
                return (
                  <tr key={b.id}>
                    <td className="pa-num">#{b.submissionOrder}</td>
                    <td>
                      <div style={{ fontWeight: 500 }}>{b.companyName}</div>
                      {b.synthetic ? (
                        <span className="pa-badge warn" style={{ marginTop: 4 }}>
                          Synthetic
                        </span>
                      ) : null}
                    </td>
                    <td>
                      {awards.length === 0 ? (
                        <span className="pa-badge">No data</span>
                      ) : (
                        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                          {awards.map((a) => (
                            <div key={a.id} style={{ fontSize: 12.5 }}>
                              <span className="pa-num">{a.contractRef}</span> · {a.itemName} @{" "}
                              {formatMoney(a.unitPrice, a.currency)} ({a.awardedDate})
                            </div>
                          ))}
                        </div>
                      )}
                    </td>
                    <td>
                      {deliveries.length === 0 ? (
                        <span className="pa-badge">No data</span>
                      ) : (
                        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                          {deliveries.map((d) => (
                            <div key={d.id} style={{ fontSize: 12.5 }}>
                              <span className="pa-num">{d.contractRef}</span>: {d.qtyDelivered}/
                              {d.qtyOrdered} units · Expected {d.expectedDate}, Delivered{" "}
                              {d.deliveredDate} — <em>{d.note}</em>
                            </div>
                          ))}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
