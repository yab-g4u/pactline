"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { loadStoredCases } from "@/lib/bidbox/client-store";
import { runDeterministicComplianceEvaluation } from "@/lib/bidbox/deterministic-evaluator";
import { evaluatePriceSchedule } from "@/lib/bidbox/math";
import type { BidBoxCase } from "@/lib/bidbox/types";

export default function EmbedReviewPage() {
  const [c, setC] = useState<BidBoxCase | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const reqId = params.get("case");
    const cases = loadStoredCases();
    const found = (reqId ? cases.find((item) => item.id === reqId) : null) ?? cases[0] ?? null;
    setC(found);
  }, []);

  if (!c) {
    return (
      <div style={{ padding: 24, fontFamily: "Geist, sans-serif", background: "#fbfbfc", color: "#0b0b0f" }}>
        Loading committee review panel…
      </div>
    );
  }

  const priceEval = evaluatePriceSchedule(c.priceLineItems, c.bidders, c.currency);
  const sortedBidders = [...c.bidders].sort(
    (a, b) => a.submissionOrder - b.submissionOrder,
  );
  const previewCells =
    c.complianceCells.length > 0
      ? c.complianceCells
      : c.requirementsLocked
        ? runDeterministicComplianceEvaluation(c).cells
        : [];

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#fbfbfc",
        color: "#0b0b0f",
        padding: 20,
        fontFamily: "Geist, Plus Jakarta Sans, sans-serif",
      }}
    >
      <div
        style={{
          maxWidth: 920,
          margin: "0 auto",
          background: "#ffffff",
          border: "1px solid rgba(15, 18, 35, 0.14)",
          borderRadius: 6,
          padding: 20,
          display: "flex",
          flexDirection: "column",
          gap: 14,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
          <div>
            <div style={{ fontFamily: "Geist Mono, monospace", fontSize: 11, color: "#4f5de0", textTransform: "uppercase" }}>
              BidBox Embeddable Committee Panel · {c.referenceNumber}
            </div>
            <h1 style={{ fontSize: 19, fontWeight: 600, marginTop: 4 }}>{c.title}</h1>
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {c.synthetic ? (
              <span style={{ fontSize: 11, padding: "3px 8px", border: "1px solid #d97706", color: "#9e6200", background: "#fef3c7", borderRadius: 3 }}>
                Synthetic Sandbox
              </span>
            ) : null}
            <span style={{ fontSize: 11, padding: "3px 8px", border: "1px solid rgba(15,18,35,0.16)", borderRadius: 3 }}>
              {c.status}
            </span>
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
          {sortedBidders.map((b) => {
            const bCells = previewCells.filter((cl) => cl.bidderId === b.id);
            const met = bCells.filter((cl) => cl.status === "Met").length;
            const notMet = bCells.filter((cl) => cl.status === "Not met").length;
            const missing = bCells.filter((cl) => cl.status === "Missing").length;
            const unclear = bCells.filter((cl) => cl.status === "Unclear").length;
            const arithCount = priceEval.findings.filter((f) => f.bidderId === b.id).length;
            return (
              <div
                key={b.id}
                style={{
                  border: "1px solid rgba(15, 18, 35, 0.12)",
                  borderRadius: 4,
                  padding: 12,
                  background: "#fbfbfc",
                }}
              >
                <div style={{ fontFamily: "Geist Mono, monospace", fontSize: 11, color: "#6b6c78" }}>
                  Submission #{b.submissionOrder}
                </div>
                <div style={{ fontWeight: 600, fontSize: 13.5, marginTop: 2 }}>{b.companyName}</div>
                <div style={{ fontSize: 12, marginTop: 8, color: "#4b4c57" }}>
                  {c.requirementsLocked
                    ? `Met ${met} · Not met ${notMet} · Missing ${missing} · Unclear ${unclear}`
                    : "Awaiting Gate (a) lock"}
                </div>
                {arithCount > 0 ? (
                  <div style={{ fontSize: 11.5, color: "#9e6200", marginTop: 4 }}>
                    {arithCount} arithmetic notice(s)
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>

        <div
          style={{
            borderTop: "1px solid rgba(15, 18, 35, 0.1)",
            paddingTop: 12,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 10,
            fontSize: 12,
            color: "#4b4c57",
          }}
        >
          <span>Prepared for committee decision. No award decision is made or implied.</span>
          <Link
            href={`/app/cases/${c.id}`}
            style={{ color: "#4f5de0", fontWeight: 600, textDecoration: "underline" }}
          >
            Open Full Review File →
          </Link>
        </div>
      </div>
    </div>
  );
}
