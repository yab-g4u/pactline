"use client";

import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { formatMoney } from "@/lib/bidbox/math";
import type {
  BidderPriceComparisonCell,
  PriceComparisonRow,
} from "@/lib/bidbox/types";

interface ChartDatum {
  bidderLabel: string;
  companyName: string;
  submissionOrder: number;
  unitPrice: number;
  currency: string;
  status: BidderPriceComparisonCell["status"];
  note: string;
}

function getBarFill(status: BidderPriceComparisonCell["status"]): string {
  if (status === "Unusually high" || status === "Unusually low") return "#d97706";
  if (status === "Not enough comparisons") return "#94a3b8";
  return "#4f5de0";
}

function PriceChartTooltip({
  active,
  payload,
  median,
  currency,
}: {
  active?: boolean;
  payload?: Array<{ payload: ChartDatum }>;
  median: number | null;
  currency: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  const diffPct =
    median && median > 0
      ? Math.round(((item.unitPrice - median) / median) * 1000) / 10
      : null;

  return (
    <div
      style={{
        background: "#ffffff",
        border: "1px solid #d8d9e2",
        borderRadius: 6,
        padding: "10px 12px",
        boxShadow: "0 6px 18px rgba(15, 23, 42, 0.08)",
        fontSize: 12,
        maxWidth: 270,
      }}
    >
      <div style={{ fontWeight: 600, color: "#0c0c12" }}>
        Submission #{item.submissionOrder} — {item.companyName}
      </div>
      <div
        className="pa-num"
        style={{ marginTop: 4, fontSize: 12.5, color: "#0c0c12" }}
      >
        Unit Price: <strong>{formatMoney(item.unitPrice, item.currency || currency)}</strong>
      </div>
      {median !== null ? (
        <div className="pa-num" style={{ marginTop: 2, fontSize: 11.5, color: "#525360" }}>
          Median Ref: {formatMoney(median, item.currency || currency)}
          {diffPct !== null ? ` (${diffPct >= 0 ? "+" : ""}${diffPct}%)` : ""}
        </div>
      ) : null}
      <div style={{ marginTop: 6 }}>
        <span
          className={
            item.status === "Unusually high" || item.status === "Unusually low"
              ? "pa-badge warn"
              : item.status === "Not enough comparisons"
                ? "pa-badge"
                : "pa-badge ok"
          }
        >
          {item.status}
        </span>
      </div>
      <div style={{ marginTop: 5, fontSize: 11.5, color: "#525360", lineHeight: 1.4 }}>
        {item.note}
      </div>
    </div>
  );
}

export function PriceDistributionChart({
  rows,
  currency,
}: {
  rows: PriceComparisonRow[];
  currency: string;
}) {
  const defaultIdx = Math.max(
    0,
    rows.findIndex((r) =>
      r.bidders.some(
        (b) => b.status === "Unusually high" || b.status === "Unusually low",
      ),
    ),
  );
  const [selectedIdx, setSelectedIdx] = useState<number>(defaultIdx);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (rows.length === 0) return null;

  const safeIdx = selectedIdx >= 0 && selectedIdx < rows.length ? selectedIdx : 0;
  const activeRow = rows[safeIdx]!;
  const activeCurrency = activeRow.currency || currency;

  const data: ChartDatum[] = activeRow.bidders.map((b) => {
    const shortName =
      b.companyName.length > 16
        ? `${b.companyName.slice(0, 14)}…`
        : b.companyName;
    return {
      bidderLabel: `#${b.submissionOrder} ${shortName}`,
      companyName: b.companyName,
      submissionOrder: b.submissionOrder,
      unitPrice: b.unitPrice,
      currency: b.currency,
      status: b.status,
      note: b.note,
    };
  });

  const upperThreshold =
    activeRow.median !== null && activeRow.mad !== null
      ? activeRow.median + Math.max(2.5 * activeRow.mad, 0.2 * activeRow.median)
      : null;

  const outliers = activeRow.bidders.filter(
    (b) => b.status === "Unusually high" || b.status === "Unusually low",
  );

  return (
    <div
      style={{
        border: "1px solid var(--pa-line)",
        borderRadius: 6,
        padding: 14,
        background: "var(--pa-bg)",
        display: "flex",
        flexDirection: "column",
        gap: 12,
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 10,
        }}
      >
        <div>
          <span className="pa-kicker">Price Distribution vs Median Reference</span>
          <h3 style={{ fontSize: 15.5, fontWeight: 500, marginTop: 3 }}>
            {activeRow.itemName}{" "}
            <span className="pa-num" style={{ fontSize: 11.5, color: "var(--pa-mute)" }}>
              ({activeRow.itemCode} · {activeRow.unit})
            </span>
          </h3>
        </div>

        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {rows.map((r, idx) => {
            const hasOutlier = r.bidders.some(
              (b) => b.status === "Unusually high" || b.status === "Unusually low",
            );
            const active = idx === safeIdx;
            return (
              <button
                key={r.itemCode + r.itemName}
                type="button"
                className={active ? "pa-btn primary small" : "pa-btn small"}
                onClick={() => setSelectedIdx(idx)}
              >
                <span>{r.itemName}</span>
                {hasOutlier ? (
                  <AlertTriangle
                    size={12}
                    style={{ color: active ? "#fde68a" : "#d97706" }}
                  />
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", fontSize: 12 }}>
        <span className="pa-badge">
          <span
            style={{
              width: 9,
              height: 9,
              borderRadius: 2,
              background: "#4f5de0",
              display: "inline-block",
            }}
          />
          Within normal band
        </span>
        <span className="pa-badge warn">
          <span
            style={{
              width: 9,
              height: 9,
              borderRadius: 2,
              background: "#d97706",
              display: "inline-block",
            }}
          />
          MAD outlier (worth a closer look)
        </span>
        {activeRow.median !== null ? (
          <span className="pa-badge">
            Median reference: {formatMoney(activeRow.median, activeCurrency)}
          </span>
        ) : (
          <span className="pa-badge">Not enough comparisons (&lt; 3 quotes)</span>
        )}
        {upperThreshold !== null ? (
          <span className="pa-badge">
            Upper outlier threshold: {formatMoney(upperThreshold, activeCurrency)}
          </span>
        ) : null}
      </div>

      <div style={{ width: "100%", height: 290, minWidth: 0 }}>
        {mounted ? (
          <ResponsiveContainer width="100%" height={290}>
            <BarChart
              data={data}
              margin={{ top: 18, right: 20, left: 10, bottom: 20 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e4e5ec" vertical={false} />
              <XAxis
                dataKey="bidderLabel"
                tick={{ fontSize: 11, fill: "#525360" }}
                interval={0}
                angle={data.length > 4 ? -12 : 0}
                textAnchor={data.length > 4 ? "end" : "middle"}
                height={42}
              />
              <YAxis
                tick={{ fontSize: 11, fill: "#525360" }}
                tickFormatter={(val: number) => `${val}`}
                width={64}
              />
              <Tooltip
                cursor={{ fill: "rgba(79, 93, 224, 0.06)" }}
                content={
                  <PriceChartTooltip
                    median={activeRow.median}
                    currency={activeCurrency}
                  />
                }
              />
              {activeRow.median !== null ? (
                <ReferenceLine
                  y={activeRow.median}
                  stroke="#0f172a"
                  strokeDasharray="5 4"
                  strokeWidth={1.75}
                  label={{
                    value: `Median: ${formatMoney(activeRow.median, activeCurrency)}`,
                    position: "insideTopRight",
                    fill: "#0f172a",
                    fontSize: 11,
                  }}
                />
              ) : null}
              {upperThreshold !== null ? (
                <ReferenceLine
                  y={upperThreshold}
                  stroke="#d97706"
                  strokeDasharray="3 3"
                  strokeWidth={1.25}
                  label={{
                    value: `Outlier Band`,
                    position: "insideTopLeft",
                    fill: "#b45309",
                    fontSize: 10.5,
                  }}
                />
              ) : null}
              <Bar dataKey="unitPrice" radius={[4, 4, 0, 0]} maxBarSize={56}>
                {data.map((entry) => (
                  <Cell
                    key={entry.submissionOrder}
                    fill={getBarFill(entry.status)}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div
            style={{
              height: "100%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "var(--pa-mute)",
              fontSize: 12,
              fontFamily: "var(--pa-mono)",
            }}
          >
            Loading price distribution chart…
          </div>
        )}
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "flex-start",
          gap: 8,
          fontSize: 12.5,
          padding: "8px 10px",
          borderRadius: 4,
          background:
            outliers.length > 0 ? "var(--pa-warn-soft)" : "var(--pa-surface)",
          border: "1px solid var(--pa-line)",
        }}
      >
        {outliers.length > 0 ? (
          <AlertTriangle
            size={14}
            style={{ color: "var(--pa-warn)", marginTop: 2, flexShrink: 0 }}
          />
        ) : (
          <CheckCircle2
            size={14}
            style={{ color: "var(--pa-ok)", marginTop: 2, flexShrink: 0 }}
          />
        )}
        <div>
          {outliers.length > 0 ? (
            <span>
              <strong>Plain-language price note:</strong>{" "}
              {outliers
                .map(
                  (o) =>
                    `Submission #${o.submissionOrder} (${o.companyName}) at ${formatMoney(o.unitPrice, o.currency)} is flagged ${o.status} against median ${activeRow.median !== null ? formatMoney(activeRow.median, activeCurrency) : "N/A"} (${o.note})`,
                )
                .join("; ")}
              . Plotted strictly in submission order for committee review.
            </span>
          ) : (
            <span>
              <strong>Plain-language price note:</strong>{" "}
              {activeRow.median === null
                ? `${activeRow.itemName} currently has ${activeRow.comparisonCount} quote(s); at least 3 data points are required before flagging outliers.`
                : `All ${activeRow.bidders.length} submission(s) for ${activeRow.itemName} fall within the normal band around median ${formatMoney(activeRow.median, activeCurrency)}.`}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
