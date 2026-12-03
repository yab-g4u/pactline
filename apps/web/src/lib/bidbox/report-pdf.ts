import { verifyAuditLog } from "./audit";
import {
  buildPriceComparisonTable,
  evaluatePriceSchedule,
  formatMoney,
} from "./math";
import { lintGeneratedText } from "./policy";
import type { AuditEntry, BidBoxCase } from "./types";

/**
 * Pure TypeScript PDF 1.4 generator for clean downloadable Evaluation Report PDFs.
 * Supports both markdown exports (buildPdfFromMarkdown) and structured,
 * print-ready committee reports (buildStructuredEvaluationReportPdf).
 */
function sanitizePdfAscii(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2192/g, "->")
    .replace(/\u00d7/g, "x")
    .replace(/[^\x20-\x7E]/g, " ");
}

function escapePdfText(text: string): string {
  return sanitizePdfAscii(text)
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function wrapLine(line: string, maxChars = 88): string[] {
  const clean = sanitizePdfAscii(line);
  if (clean.length <= maxChars) return [clean];
  const words = clean.split(" ");
  const out: string[] = [];
  let cur = "";
  for (const w of words) {
    if (w.length > maxChars) {
      if (cur) {
        out.push(cur);
        cur = "";
      }
      for (let i = 0; i < w.length; i += maxChars) {
        out.push(w.slice(i, i + maxChars));
      }
      continue;
    }
    if ((cur ? `${cur} ${w}` : w).length > maxChars && cur) {
      out.push(cur);
      cur = w;
    } else {
      cur = cur ? `${cur} ${w}` : w;
    }
  }
  if (cur) out.push(cur);
  return out;
}

type PdfRowOp =
  | { kind: "title"; text: string }
  | { kind: "section"; text: string }
  | { kind: "subhead"; text: string }
  | { kind: "kv"; label: string; value: string }
  | { kind: "body"; text: string; indent?: number }
  | { kind: "quote"; text: string }
  | { kind: "tableRow"; cols: Array<{ text: string; width: number; bold?: boolean }>; shaded?: boolean }
  | { kind: "rule" }
  | { kind: "spacer"; height?: number };

function compileStructuredPdf(
  rows: PdfRowOp[],
  headerMeta: { ref: string; status: string; dataOrigin: string },
): Uint8Array {
  const PAGE_W = 612;
  const PAGE_H = 792;
  const MARGIN_X = 46;
  const CONTENT_W = PAGE_W - MARGIN_X * 2;
  const TOP_Y = 740;
  const BOTTOM_Y = 54;

  const pages: string[][] = [];
  let ops: string[] = [];
  let y = TOP_Y;

  const startNewPage = (isFirst: boolean) => {
    if (ops.length > 0) {
      pages.push(ops);
    }
    ops = [];
    // Crisp top running bar
    ops.push("0.96 0.96 0.98 rg");
    ops.push(`${MARGIN_X} ${PAGE_H - 36} ${CONTENT_W} 20 re f`);
    ops.push("0.31 0.36 0.88 rg");
    ops.push(`${MARGIN_X} ${PAGE_H - 36} 4 20 re f`);
    ops.push("0.08 0.08 0.12 rg");
    ops.push(
      `BT /F2 8.5 Tf ${MARGIN_X + 10} ${PAGE_H - 29} Td (${escapePdfText(
        `BIDBOX COMMITTEE REPORT | ${headerMeta.ref} | ${headerMeta.dataOrigin}`,
      )}) Tj ET`,
    );
    ops.push("0.42 0.43 0.49 rg");
    ops.push(
      `BT /F1 8 Tf ${PAGE_W - MARGIN_X - 115} ${PAGE_H - 29} Td (${escapePdfText(
        `Status: ${headerMeta.status}`,
      )}) Tj ET`,
    );
    y = isFirst ? TOP_Y - 12 : TOP_Y - 6;
  };

  const ensureSpace = (needed: number) => {
    if (y - needed < BOTTOM_Y) {
      startNewPage(false);
    }
  };

  startNewPage(true);

  for (const op of rows) {
    if (op.kind === "spacer") {
      y -= op.height ?? 8;
      continue;
    }

    if (op.kind === "rule") {
      ensureSpace(12);
      ops.push("0.85 0.86 0.90 RG");
      ops.push("0.6 w");
      ops.push(`${MARGIN_X} ${y} m ${PAGE_W - MARGIN_X} ${y} l S`);
      y -= 10;
      continue;
    }

    if (op.kind === "title") {
      const wrapped = wrapLine(op.text, 60);
      ensureSpace(wrapped.length * 18 + 10);
      ops.push("0.04 0.04 0.07 rg");
      for (const line of wrapped) {
        ops.push(`BT /F2 15 Tf ${MARGIN_X} ${y} Td (${escapePdfText(line)}) Tj ET`);
        y -= 18;
      }
      y -= 4;
      continue;
    }

    if (op.kind === "section") {
      ensureSpace(28);
      y -= 4;
      ops.push("0.94 0.95 0.98 rg");
      ops.push(`${MARGIN_X} ${y - 4} ${CONTENT_W} 18 re f`);
      ops.push("0.31 0.36 0.88 rg");
      ops.push(`${MARGIN_X} ${y - 4} 3 18 re f`);
      ops.push("0.06 0.07 0.12 rg");
      ops.push(
        `BT /F2 10.5 Tf ${MARGIN_X + 9} ${y + 1} Td (${escapePdfText(op.text)}) Tj ET`,
      );
      y -= 22;
      continue;
    }

    if (op.kind === "subhead") {
      const wrapped = wrapLine(op.text, 84);
      ensureSpace(wrapped.length * 14 + 6);
      ops.push("0.12 0.13 0.19 rg");
      for (const line of wrapped) {
        ops.push(`BT /F2 9.5 Tf ${MARGIN_X} ${y} Td (${escapePdfText(line)}) Tj ET`);
        y -= 14;
      }
      continue;
    }

    if (op.kind === "kv") {
      const lines = wrapLine(`${op.label}: ${op.value}`, 90);
      ensureSpace(lines.length * 13 + 4);
      for (let i = 0; i < lines.length; i++) {
        if (i === 0) {
          ops.push("0.35 0.36 0.43 rg");
          ops.push(`BT /F2 8.8 Tf ${MARGIN_X} ${y} Td (${escapePdfText(op.label + ":")}) Tj ET`);
          const valLines = wrapLine(op.value, 72);
          ops.push("0.08 0.08 0.12 rg");
          ops.push(
            `BT /F1 8.8 Tf ${MARGIN_X + 122} ${y} Td (${escapePdfText(valLines[0] ?? "")}) Tj ET`,
          );
          y -= 13;
          for (let j = 1; j < valLines.length; j++) {
            ensureSpace(13);
            ops.push("0.08 0.08 0.12 rg");
            ops.push(
              `BT /F1 8.8 Tf ${MARGIN_X + 122} ${y} Td (${escapePdfText(valLines[j] ?? "")}) Tj ET`,
            );
            y -= 13;
          }
          break;
        }
      }
      continue;
    }

    if (op.kind === "quote") {
      const wrapped = wrapLine(op.text, 82);
      ensureSpace(wrapped.length * 12 + 8);
      const boxH = wrapped.length * 12 + 6;
      ops.push("0.97 0.97 0.98 rg");
      ops.push(`${MARGIN_X + 10} ${y - boxH + 10} ${CONTENT_W - 14} ${boxH} re f`);
      ops.push("0.75 0.77 0.84 rg");
      ops.push(`${MARGIN_X + 10} ${y - boxH + 10} 2 ${boxH} re f`);
      ops.push("0.22 0.24 0.30 rg");
      for (const line of wrapped) {
        ops.push(`BT /F1 8.4 Tf ${MARGIN_X + 18} ${y} Td (${escapePdfText(line)}) Tj ET`);
        y -= 12;
      }
      y -= 6;
      continue;
    }

    if (op.kind === "tableRow") {
      ensureSpace(18);
      if (op.shaded) {
        ops.push("0.95 0.96 0.98 rg");
        ops.push(`${MARGIN_X} ${y - 4} ${CONTENT_W} 15 re f`);
      }
      ops.push("0.88 0.89 0.93 RG");
      ops.push("0.4 w");
      ops.push(`${MARGIN_X} ${y - 4} m ${PAGE_W - MARGIN_X} ${y - 4} l S`);

      let xCursor = MARGIN_X + 4;
      for (const col of op.cols) {
        const maxCh = Math.max(6, Math.floor(col.width / 5.1));
        const clipped =
          col.text.length > maxCh ? `${col.text.slice(0, maxCh - 1)}~` : col.text;
        ops.push("0.08 0.08 0.12 rg");
        ops.push(
          `BT ${col.bold ? "/F2" : "/F1"} 8.2 Tf ${xCursor} ${y} Td (${escapePdfText(clipped)}) Tj ET`,
        );
        xCursor += col.width;
      }
      y -= 16;
      continue;
    }

    // body
    const indent = op.indent ?? 0;
    const wrapped = wrapLine(op.text, indent > 0 ? 84 : 92);
    ensureSpace(wrapped.length * 13 + 3);
    ops.push("0.10 0.11 0.15 rg");
    for (const line of wrapped) {
      ops.push(`BT /F1 9 Tf ${MARGIN_X + indent} ${y} Td (${escapePdfText(line)}) Tj ET`);
      y -= 13;
    }
  }

  if (ops.length > 0) {
    pages.push(ops);
  }

  // Assemble PDF objects
  const objects: string[] = [];
  const addObj = (content: string) => {
    objects.push(content);
    return objects.length;
  };

  const catalogId = addObj("");
  const pagesId = addObj("");
  const fontRegularId = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const fontBoldId = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>");

  const pageIds: number[] = [];
  for (let pIdx = 0; pIdx < pages.length; pIdx++) {
    const pageOps = [...pages[pIdx]!];
    pageOps.push("0.85 0.86 0.90 RG");
    pageOps.push("0.5 w");
    pageOps.push(`${MARGIN_X} 40 m ${PAGE_W - MARGIN_X} 40 l S`);
    pageOps.push("0.42 0.43 0.49 rg");
    pageOps.push(
      `BT /F1 8 Tf ${MARGIN_X} 26 Td (${escapePdfText(
        `Prepared for committee decision. No award decision is made or implied. | Page ${pIdx + 1} of ${pages.length}`,
      )}) Tj ET`,
    );

    const stream = pageOps.join("\n");
    const streamId = addObj(
      `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    );
    const pageId = addObj(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >> >> /Contents ${streamId} 0 R >>`,
    );
    pageIds.push(pageId);
  }

  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds
    .map((id) => `${id} 0 R`)
    .join(" ")}] /Count ${pageIds.length} >>`;

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return new TextEncoder().encode(pdf);
}

/**
 * Generates a structured, print-ready committee PDF directly from structured BidBox
 * evaluation records (requirements, Gate (a)/(b)/(c) sign-offs, submission-order compliance
 * matrix, deterministic arithmetic/MAD tables, Explainable AI briefs, and SHA-256 chain).
 */
export async function buildStructuredEvaluationReportPdf(
  c: BidBoxCase,
  auditEntries: AuditEntry[],
): Promise<Uint8Array> {
  const verification = await verifyAuditLog(auditEntries);
  const caseAudit = auditEntries.filter((e) => !e.caseId || e.caseId === c.id);
  const priceEval = evaluatePriceSchedule(c.priceLineItems, c.bidders, c.currency);
  const comparisons = buildPriceComparisonTable({
    items: priceEval.recomputedItems,
    bidders: c.bidders,
    referencePrices: c.referencePrices,
    pastAwards: c.supplierAwards,
    targetCurrency: c.currency,
  });
  const sortedBidders = [...c.bidders].sort(
    (a, b) => a.submissionOrder - b.submissionOrder,
  );

  const clean = (txt: string) => lintGeneratedText(txt).sanitized;
  const rows: PdfRowOp[] = [];

  rows.push({ kind: "title", text: clean(`Evaluation Committee Review Report: ${c.title}`) });
  rows.push({ kind: "kv", label: "Tender Reference", value: c.referenceNumber });
  rows.push({
    kind: "kv",
    label: "Review Mode",
    value: c.mode === "post-award" ? "Post-award contract review" : "Tender & bid evaluation",
  });
  rows.push({
    kind: "kv",
    label: "Jurisdiction & Currency",
    value: `${c.country} (${c.currency}) | Bid Deadline: ${c.bidDeadline}`,
  });
  rows.push({
    kind: "kv",
    label: "Data Origin",
    value: c.synthetic ? "Synthetic Sandbox Sample (illustrative entities)" : "Uploaded Case Documents",
  });
  rows.push({
    kind: "kv",
    label: "Committee Notice",
    value: "Prepared for committee decision. Bidders listed strictly in submission order.",
  });
  rows.push({ kind: "spacer", height: 6 });

  // Section 1: Gate (a) & Requirements
  rows.push({ kind: "section", text: "1. Locked Tender Requirements & Gate (a) Sign-Off" });
  if (c.gates.lock_requirements) {
    const g = c.gates.lock_requirements;
    rows.push({
      kind: "body",
      text: clean(
        `Locked by ${g.name} (${g.role}) on ${g.timestamp.slice(0, 19).replace("T", " ")} UTC. Reason: ${g.reason}`,
      ),
    });
  } else {
    rows.push({ kind: "body", text: "Gate (a) status: Not yet locked." });
  }
  rows.push({ kind: "spacer", height: 4 });

  for (const req of c.requirements) {
    rows.push({
      kind: "subhead",
      text: clean(
        `${req.code} - ${req.title} [${req.category} | ${req.checkType}]${
          req.addedByCommittee ? " (Added by committee)" : ""
        }`,
      ),
    });
    rows.push({
      kind: "quote",
      text: clean(`Cite: ${req.documentName}, p.${req.page} -> "${req.exactQuote}"`),
    });
  }

  // Section 2: Compliance Matrix
  rows.push({ kind: "section", text: "2. Compliance Matrix (Submission Order | 4 Statuses Only)" });
  if (sortedBidders.length === 0) {
    rows.push({ kind: "body", text: "No bidder submissions recorded." });
  } else {
    rows.push({
      kind: "tableRow",
      shaded: true,
      cols: [
        { text: "Rule", width: 58, bold: true },
        { text: "Submission", width: 145, bold: true },
        { text: "Status", width: 65, bold: true },
        { text: "Cite", width: 60, bold: true },
        { text: "Deterministic / Human Finding", width: 185, bold: true },
      ],
    });
    for (const req of c.requirements) {
      for (const b of sortedBidders) {
        const cell = c.complianceCells.find(
          (cl) => cl.requirementId === req.id && cl.bidderId === b.id,
        );
        rows.push({
          kind: "tableRow",
          cols: [
            { text: req.code, width: 58, bold: true },
            { text: `#${b.submissionOrder} ${b.companyName}`, width: 145 },
            { text: cell ? cell.status : "Unclear", width: 65, bold: true },
            {
              text: cell?.evidence ? `p.${cell.evidence.page}` : "-",
              width: 60,
            },
            {
              text: clean(cell?.humanNote || cell?.summary || "Not checked yet"),
              width: 185,
            },
          ],
        });
      }
    }
  }
  rows.push({ kind: "spacer", height: 6 });

  // Section 3: Deterministic Math & Information for the committee
  rows.push({ kind: "section", text: "3. Deterministic Arithmetic & Information for the Committee" });
  if (priceEval.findings.length === 0) {
    rows.push({
      kind: "body",
      text: "No quantity x unit-price mismatches or mixed-currency lines detected.",
    });
  } else {
    for (const f of priceEval.findings) {
      rows.push({
        kind: "subhead",
        text: clean(`Submission #${f.submissionOrder} (${f.companyName}) - ${f.itemName}`),
      });
      rows.push({ kind: "body", text: clean(f.proposedCorrection), indent: 8 });
      rows.push({
        kind: "quote",
        text: clean(`${f.evidence.documentName}, p.${f.evidence.page}: "${f.evidence.exactQuote}"`),
      });
    }
  }

  rows.push({ kind: "subhead", text: "Price Comparison — Information for the committee (MAD Outlier Check)" });
  rows.push({
    kind: "tableRow",
    shaded: true,
    cols: [
      { text: "Item", width: 135, bold: true },
      { text: "Median / MAD", width: 115, bold: true },
      { text: "Submission", width: 115, bold: true },
      { text: "Unit Price", width: 75, bold: true },
      { text: "Flag", width: 75, bold: true },
    ],
  });

  for (const row of comparisons) {
    const statLabel =
      row.median !== null
        ? `${formatMoney(row.median, row.currency)} / ${row.mad !== null ? formatMoney(row.mad, row.currency) : "-"}`
        : "Not enough comparisons";
    for (const b of row.bidders) {
      rows.push({
        kind: "tableRow",
        cols: [
          { text: row.itemName, width: 135 },
          { text: statLabel, width: 115 },
          { text: `#${b.submissionOrder} ${b.companyName}`, width: 115 },
          { text: formatMoney(b.unitPrice, b.currency), width: 75 },
          { text: b.status, width: 75, bold: b.status !== "Normal" },
        ],
      });
    }
  }
  rows.push({ kind: "spacer", height: 6 });

  // Section 4: Explainable AI Committee Notes (if any)
  if (c.explainableBriefs && c.explainableBriefs.length > 0) {
    rows.push({ kind: "section", text: "4. Explainable AI Natural-Language Briefs" });
    for (const brief of c.explainableBriefs.slice(0, 6)) {
      rows.push({
        kind: "subhead",
        text: clean(`${brief.subject} (${brief.provider === "groq" ? `Groq: ${brief.model}` : brief.model})`),
      });
      rows.push({ kind: "body", text: clean(brief.plainSummary), indent: 8 });
      rows.push({
        kind: "body",
        text: clean(`Next step for committee: ${brief.committeeNextStep}`),
        indent: 8,
      });
      rows.push({ kind: "spacer", height: 4 });
    }
  }

  // Section 5: Clarifications & Gate (b)
  rows.push({
    kind: "section",
    text: `${c.explainableBriefs && c.explainableBriefs.length > 0 ? "5" : "4"}. Clarifications & Gate (b) (Not Sent - No Email Connected)`,
  });
  if (c.gates.approve_clarifications) {
    const g = c.gates.approve_clarifications;
    rows.push({
      kind: "body",
      text: clean(
        `Gate (b) signed by ${g.name} (${g.role}) - ${g.decision} at ${g.timestamp.slice(0, 19).replace("T", " ")} UTC. Reason: ${g.reason}`,
      ),
    });
  }
  if (c.clarifications.length === 0) {
    rows.push({ kind: "body", text: "No clarification drafts recorded." });
  } else {
    for (const clr of c.clarifications) {
      rows.push({
        kind: "body",
        text: clean(
          `#${clr.submissionOrder} ${clr.companyName} (${clr.requirementCode}) [${clr.status}]: ${clr.question} (Cite: ${clr.citedDocument}, p.${clr.citedPage})`,
        ),
        indent: 6,
      });
    }
  }
  rows.push({ kind: "spacer", height: 4 });

  // Section 6: Warnings, Audit Verification & Gate (c)
  const lastSecNum = c.explainableBriefs && c.explainableBriefs.length > 0 ? "6" : "5";
  rows.push({ kind: "section", text: `${lastSecNum}. Security Warnings, Audit Chain & Gate (c)` });
  for (const inj of c.promptInjections) {
    rows.push({
      kind: "body",
      text: clean(
        `WARNING (${inj.label}): ${inj.companyName} (${inj.documentName}, p.${inj.page}) -> "${inj.exactQuote}"`,
      ),
    });
  }
  for (const lim of c.limitations) {
    rows.push({ kind: "body", text: clean(`Limitation: ${lim}`) });
  }
  rows.push({
    kind: "kv",
    label: "Audit Log Integrity",
    value: `${verification.statusLabel} (${verification.entryCount} total entries; ${caseAudit.length} linked to case; Root SHA-256: ${verification.rootHash.slice(0, 24)}...)`,
  });
  if (c.gates.finalise_report) {
    const g = c.gates.finalise_report;
    rows.push({
      kind: "kv",
      label: "Gate (c) Finalised By",
      value: clean(`${g.name} (${g.role}) on ${g.timestamp.slice(0, 19).replace("T", " ")} UTC — ${g.reason}`),
    });
  } else {
    rows.push({
      kind: "kv",
      label: "Gate (c) Status",
      value: "Pending named officer finalisation sign-off.",
    });
  }

  return compileStructuredPdf(rows, {
    ref: c.referenceNumber,
    status: c.status,
    dataOrigin: c.synthetic ? "Synthetic Sandbox" : "Uploaded Documents",
  });
}

export function buildPdfFromMarkdown(markdown: string): Uint8Array {
  const rawLines = markdown.split(/\r?\n/);
  const wrapped: Array<{ text: string; bold: boolean; heading: boolean }> = [];

  for (const raw of rawLines) {
    const trimmed = raw.trimEnd();
    if (!trimmed) {
      wrapped.push({ text: "", bold: false, heading: false });
      continue;
    }
    const isH1 = trimmed.startsWith("# ");
    const isH2 = trimmed.startsWith("## ") || trimmed.startsWith("### ");
    const clean = trimmed.replace(/^#{1,3}\s+/, "").replace(/\*\*/g, "");
    const lines = wrapLine(clean, isH1 ? 66 : 88);
    for (const l of lines) {
      wrapped.push({ text: l, bold: isH1 || isH2, heading: isH1 || isH2 });
    }
  }

  const linesPerPage = 46;
  const pages: Array<typeof wrapped> = [];
  for (let i = 0; i < wrapped.length; i += linesPerPage) {
    pages.push(wrapped.slice(i, i + linesPerPage));
  }
  if (pages.length === 0) {
    pages.push([{ text: "BidBox Evaluation Report", bold: true, heading: true }]);
  }

  const objects: string[] = [];
  const addObj = (content: string) => {
    objects.push(content);
    return objects.length;
  };

  const catalogId = addObj("");
  const pagesId = addObj("");
  const fontRegularId = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const fontBoldId = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>");

  const pageIds: number[] = [];

  for (let pIdx = 0; pIdx < pages.length; pIdx++) {
    const pageLines = pages[pIdx]!;
    const ops: string[] = [];
    let y = 748;
    for (const item of pageLines) {
      if (item.text) {
        const fontRef = item.bold ? "/F2" : "/F1";
        const size = item.heading ? 11.5 : 9.5;
        ops.push(`BT ${fontRef} ${size} Tf 50 ${y} Td (${escapePdfText(item.text)}) Tj ET`);
      }
      y -= item.heading ? 16 : 14;
    }
    ops.push(
      `BT /F1 8 Tf 50 28 Td (Prepared for committee decision. No award decision is made or implied. | Page ${pIdx + 1} of ${pages.length}) Tj ET`,
    );

    const stream = ops.join("\n");
    const streamId = addObj(
      `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    );
    const pageId = addObj(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >> >> /Contents ${streamId} 0 R >>`,
    );
    pageIds.push(pageId);
  }

  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return new TextEncoder().encode(pdf);
}
