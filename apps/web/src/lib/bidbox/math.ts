import type {
  ArithmeticFinding,
  BidderPriceComparisonCell,
  BidderSubmission,
  DeliveryRecord,
  PriceComparisonRow,
  PriceLineItem,
  ReferencePriceRecord,
  SupplierAwardRecord,
} from "./types";
import { redactPersonalData } from "./policy";

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatMoney(amount: number, currency: string): string {
  return `${amount.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${currency}`;
}

/**
 * Deterministic UTC date check: expiry >= deadline -> valid (not expired).
 */
export function checkDateAgainstDeadline(
  expiryIso: string,
  deadlineIso: string,
): { valid: boolean; daysDiff: number; label: string } | null {
  const expMs = Date.parse(`${expiryIso.trim()}T00:00:00Z`);
  const dlMs = Date.parse(`${deadlineIso.trim()}T00:00:00Z`);
  if (!Number.isFinite(expMs) || !Number.isFinite(dlMs)) {
    return null;
  }
  const daysDiff = Math.round((expMs - dlMs) / (1000 * 60 * 60 * 24));
  const valid = expMs >= dlMs;
  return {
    valid,
    daysDiff,
    label: valid
      ? `Valid through ${expiryIso} (${daysDiff} days after deadline ${deadlineIso})`
      : `Expired on ${expiryIso} (${Math.abs(daysDiff)} days before deadline ${deadlineIso})`,
  };
}

/**
 * Rule 2: All line-item and total arithmetic is computed in code.
 */
export function evaluatePriceSchedule(
  items: PriceLineItem[],
  bidders: BidderSubmission[],
  tenderCurrency: string,
): {
  recomputedItems: PriceLineItem[];
  findings: ArithmeticFinding[];
  bidderTotals: Array<{
    bidderId: string;
    submissionOrder: number;
    companyName: string;
    statedGrandTotal: number;
    computedGrandTotal: number;
    currencies: string[];
    hasMixedCurrency: boolean;
    hasMismatch: boolean;
  }>;
} {
  const recomputedItems = items.map((item) => {
    const computedTotal = roundMoney(item.quantity * item.unitPrice);
    const mismatchAmount = roundMoney(item.statedTotal - computedTotal);
    const hasMismatch = Math.abs(mismatchAmount) > 0.01;
    return {
      ...item,
      computedTotal,
      mismatchAmount,
      hasMismatch,
    };
  });

  const findings: ArithmeticFinding[] = [];
  const bidderTotals = [...bidders]
    .sort((a, b) => a.submissionOrder - b.submissionOrder)
    .map((bidder) => {
      const bItems = recomputedItems.filter((it) => it.bidderId === bidder.id);
      const currencies = Array.from(new Set(bItems.map((it) => it.currency.toUpperCase())));
      const hasMixedCurrency =
        currencies.length > 1 ||
        (currencies.length === 1 && currencies[0] !== tenderCurrency.toUpperCase());

      let statedGrandTotal = 0;
      let computedGrandTotal = 0;
      let hasMismatch = false;

      for (const it of bItems) {
        statedGrandTotal = roundMoney(statedGrandTotal + it.statedTotal);
        computedGrandTotal = roundMoney(computedGrandTotal + it.computedTotal);
        if (it.hasMismatch) {
          hasMismatch = true;
          findings.push({
            id: `arith_${it.id}`,
            bidderId: bidder.id,
            companyName: bidder.companyName,
            submissionOrder: bidder.submissionOrder,
            kind: "line_mismatch",
            itemName: it.itemName,
            statedAmount: it.statedTotal,
            computedAmount: it.computedTotal,
            currency: it.currency,
            proposedCorrection: `Proposed correction (committee decides): ${it.quantity.toLocaleString("en-US")} × ${formatMoney(it.unitPrice, it.currency)} = ${formatMoney(it.computedTotal, it.currency)} (stated ${formatMoney(it.statedTotal, it.currency)}; difference ${formatMoney(it.mismatchAmount, it.currency)}).`,
            evidence: {
              documentName: it.documentName,
              page: it.page,
              exactQuote: it.exactQuote,
              verifiedOnPage: true,
            },
          });
        }
      }

      if (hasMixedCurrency && bItems[0]) {
        findings.push({
          id: `curr_${bidder.id}`,
          bidderId: bidder.id,
          companyName: bidder.companyName,
          submissionOrder: bidder.submissionOrder,
          kind: "mixed_currency",
          itemName: "Schedule currency check",
          statedAmount: statedGrandTotal,
          computedAmount: computedGrandTotal,
          currency: currencies.join(", "),
          proposedCorrection: `Proposed correction (committee decides): schedule uses ${currencies.join(", ")} while tender base currency is ${tenderCurrency}. Convert using the tender's stated exchange rule before comparison.`,
          evidence: {
            documentName: bItems[0].documentName,
            page: bItems[0].page,
            exactQuote: bItems[0].exactQuote,
            verifiedOnPage: true,
          },
        });
      }

      return {
        bidderId: bidder.id,
        submissionOrder: bidder.submissionOrder,
        companyName: bidder.companyName,
        statedGrandTotal,
        computedGrandTotal,
        currencies,
        hasMixedCurrency,
        hasMismatch,
      };
    });

  return { recomputedItems, findings, bidderTotals };
}

export function computeMedian(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[mid] ?? null;
  }
  const a = sorted[mid - 1];
  const b = sorted[mid];
  if (a === undefined || b === undefined) return null;
  return (a + b) / 2;
}

/**
 * Rule 5: Median and MAD statistics computed in pure code.
 * Requires >= 3 comparison points; otherwise reports "Not enough comparisons".
 */
export function computeMedianAndMad(values: number[]): {
  enoughComparisons: boolean;
  count: number;
  median: number | null;
  mad: number | null;
} {
  const clean = values.filter((v) => Number.isFinite(v) && v > 0);
  if (clean.length < 3) {
    return {
      enoughComparisons: false,
      count: clean.length,
      median: null,
      mad: null,
    };
  }
  const med = computeMedian(clean)!;
  const deviations = clean.map((v) => Math.abs(v - med));
  const mad = computeMedian(deviations) ?? 0;
  return {
    enoughComparisons: true,
    count: clean.length,
    median: roundMoney(med),
    mad: roundMoney(mad),
  };
}

export function buildPriceComparisonTable(input: {
  items: PriceLineItem[];
  bidders: BidderSubmission[];
  referencePrices: ReferencePriceRecord[];
  pastAwards: SupplierAwardRecord[];
  targetCurrency: string;
}): PriceComparisonRow[] {
  const sortedBidders = [...input.bidders].sort(
    (a, b) => a.submissionOrder - b.submissionOrder,
  );

  // Collect unique items ordered cleanly
  const itemKeys = new Map<string, { itemCode: string; itemName: string; unit: string }>();
  for (const item of input.items) {
    const key = item.itemCode || item.itemName.toLowerCase();
    if (!itemKeys.has(key)) {
      itemKeys.set(key, {
        itemCode: item.itemCode,
        itemName: item.itemName,
        unit: item.unit,
      });
    }
  }

  const rows: PriceComparisonRow[] = [];

  for (const [, meta] of itemKeys) {
    const matchingLines = input.items.filter(
      (it) =>
        (it.itemCode === meta.itemCode || it.itemName.toLowerCase() === meta.itemName.toLowerCase()) &&
        it.currency.toUpperCase() === input.targetCurrency.toUpperCase(),
    );
    const refPool = input.referencePrices
      .filter(
        (r) =>
          (r.itemCode === meta.itemCode ||
            r.itemName.toLowerCase().includes(meta.itemName.toLowerCase())) &&
          r.currency.toUpperCase() === input.targetCurrency.toUpperCase(),
      )
      .map((r) => r.unitPrice);

    const awardPool = input.pastAwards
      .filter(
        (a) =>
          a.itemName.toLowerCase().includes(meta.itemName.toLowerCase()) &&
          a.currency.toUpperCase() === input.targetCurrency.toUpperCase(),
      )
      .map((a) => a.unitPrice);

    const allSamples = [
      ...matchingLines.map((l) => l.unitPrice),
      ...refPool,
      ...awardPool,
    ];

    const stats = computeMedianAndMad(allSamples);

    const bidderCells: BidderPriceComparisonCell[] = sortedBidders
      .map((bidder) => {
        const line = input.items.find(
          (it) =>
            it.bidderId === bidder.id &&
            (it.itemCode === meta.itemCode ||
              it.itemName.toLowerCase() === meta.itemName.toLowerCase()),
        );
        if (!line) return null;

        if (line.currency.toUpperCase() !== input.targetCurrency.toUpperCase()) {
          return {
            bidderId: bidder.id,
            submissionOrder: bidder.submissionOrder,
            companyName: bidder.companyName,
            unitPrice: line.unitPrice,
            currency: line.currency,
            status: "Not enough comparisons" as const,
            note: `Quoted in ${line.currency}; base currency is ${input.targetCurrency}.`,
          };
        }

        if (!stats.enoughComparisons || stats.median === null || stats.mad === null) {
          return {
            bidderId: bidder.id,
            submissionOrder: bidder.submissionOrder,
            companyName: bidder.companyName,
            unitPrice: line.unitPrice,
            currency: line.currency,
            status: "Not enough comparisons" as const,
            note: "Not enough comparisons (fewer than 3 comparable prices).",
          };
        }

        // Threshold: median ± max(2.5 * MAD, 20% of median when MAD is near 0)
        const band = Math.max(stats.mad * 2.5, stats.median * 0.2);
        const diff = line.unitPrice - stats.median;
        const pct = Math.round((diff / stats.median) * 100);

        if (line.unitPrice > stats.median + band) {
          return {
            bidderId: bidder.id,
            submissionOrder: bidder.submissionOrder,
            companyName: bidder.companyName,
            unitPrice: line.unitPrice,
            currency: line.currency,
            status: "Unusually high" as const,
            note: `+${pct}% above median (${formatMoney(stats.median, input.targetCurrency)}) — worth a closer look`,
          };
        }

        if (line.unitPrice < stats.median - band) {
          return {
            bidderId: bidder.id,
            submissionOrder: bidder.submissionOrder,
            companyName: bidder.companyName,
            unitPrice: line.unitPrice,
            currency: line.currency,
            status: "Unusually low" as const,
            note: `${pct}% below median (${formatMoney(stats.median, input.targetCurrency)}) — worth a closer look`,
          };
        }

        return {
          bidderId: bidder.id,
          submissionOrder: bidder.submissionOrder,
          companyName: bidder.companyName,
          unitPrice: line.unitPrice,
          currency: line.currency,
          status: "Normal" as const,
          note: `${pct >= 0 ? `+${pct}` : pct}% vs median`,
        };
      })
      .filter((c): c is BidderPriceComparisonCell => c !== null);

    rows.push({
      itemCode: meta.itemCode,
      itemName: meta.itemName,
      unit: meta.unit,
      currency: input.targetCurrency,
      median: stats.median,
      mad: stats.mad,
      comparisonCount: stats.count,
      comparisonNote: stats.enoughComparisons
        ? `${stats.count} price points (${matchingLines.length} bids, ${refPool.length} ref, ${awardPool.length} past awards)`
        : `Not enough comparisons (${stats.count}/3 needed)`,
      bidders: bidderCells,
    });
  }

  return rows;
}

function splitCsvRow(line: string): string[] {
  const cells: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      cells.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

export function parseReferencePriceCsv(
  csvText: string,
  defaultCurrency = "ETB",
): { records: ReferencePriceRecord[]; redactedCount: number } {
  const { redactedText, totalRedacted } = redactPersonalData(csvText);
  const lines = redactedText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) {
    return { records: [], redactedCount: totalRedacted };
  }

  const headers = splitCsvRow(lines[0]!).map((h) => h.toLowerCase());
  const idxCode = headers.findIndex((h) => h.includes("code"));
  const idxName = headers.findIndex((h) => h.includes("item") || h.includes("name") || h.includes("product"));
  const idxUnit = headers.findIndex((h) => h.includes("unit"));
  const idxPrice = headers.findIndex((h) => h.includes("price") || h.includes("rate"));
  const idxCurr = headers.findIndex((h) => h.includes("curr"));
  const idxSrc = headers.findIndex((h) => h.includes("source") || h.includes("ref"));
  const idxDate = headers.findIndex((h) => h.includes("date"));

  const records: ReferencePriceRecord[] = [];
  for (let r = 1; r < lines.length; r++) {
    const cols = splitCsvRow(lines[r]!);
    const name = cols[idxName >= 0 ? idxName : 1] ?? "";
    const priceRaw = cols[idxPrice >= 0 ? idxPrice : 3] ?? "";
    const unitPrice = Number(priceRaw.replace(/[^0-9.-]/g, ""));
    if (!name || !Number.isFinite(unitPrice) || unitPrice <= 0) continue;
    records.push({
      id: `ref_csv_${r}_${Date.now()}`,
      itemCode: (idxCode >= 0 ? cols[idxCode] : "") || `REF-${r}`,
      itemName: name,
      unit: (idxUnit >= 0 ? cols[idxUnit] : "") || "unit",
      unitPrice: roundMoney(unitPrice),
      currency: ((idxCurr >= 0 ? cols[idxCurr] : "") || defaultCurrency).toUpperCase(),
      source: (idxSrc >= 0 ? cols[idxSrc] : "") || "Uploaded CSV",
      date: (idxDate >= 0 ? cols[idxDate] : "") || new Date().toISOString().slice(0, 10),
      synthetic: false,
    });
  }
  return { records, redactedCount: totalRedacted };
}

export function parseDeliveryCsv(
  csvText: string,
): { records: DeliveryRecord[]; redactedCount: number } {
  const { redactedText, totalRedacted } = redactPersonalData(csvText);
  const lines = redactedText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) {
    return { records: [], redactedCount: totalRedacted };
  }

  const headers = splitCsvRow(lines[0]!).map((h) => h.toLowerCase());
  const idxCompany = headers.findIndex((h) => h.includes("company") || h.includes("supplier") || h.includes("vendor"));
  const idxRef = headers.findIndex((h) => h.includes("contract") || h.includes("ref"));
  const idxItem = headers.findIndex((h) => h.includes("item") || h.includes("product"));
  const idxExp = headers.findIndex((h) => h.includes("expected"));
  const idxDel = headers.findIndex((h) => h.includes("delivered_date") || h.includes("actual") || h.includes("delivered"));
  const idxOrd = headers.findIndex((h) => h.includes("ordered"));
  const idxQty = headers.findIndex((h) => h.includes("qty_delivered") || h.includes("received"));
  const idxNote = headers.findIndex((h) => h.includes("note") || h.includes("status"));

  const records: DeliveryRecord[] = [];
  for (let r = 1; r < lines.length; r++) {
    const cols = splitCsvRow(lines[r]!);
    const companyName = cols[idxCompany >= 0 ? idxCompany : 0] ?? "";
    if (!companyName) continue;
    records.push({
      id: `del_csv_${r}_${Date.now()}`,
      companyName,
      contractRef: (idxRef >= 0 ? cols[idxRef] : "") || `CON-${r}`,
      itemName: (idxItem >= 0 ? cols[idxItem] : "") || "Medical supplies",
      expectedDate: (idxExp >= 0 ? cols[idxExp] : "") || "—",
      deliveredDate: (idxDel >= 0 ? cols[idxDel] : "") || "—",
      qtyOrdered: Number(cols[idxOrd >= 0 ? idxOrd : 5] ?? "0") || 0,
      qtyDelivered: Number(cols[idxQty >= 0 ? idxQty : 6] ?? "0") || 0,
      note: (idxNote >= 0 ? cols[idxNote] : "") || "Recorded from uploaded CSV",
      synthetic: false,
    });
  }
  return { records, redactedCount: totalRedacted };
}

export type CsvUploadKind =
  | "bid_schedule"
  | "reference_prices"
  | "delivery_log"
  | "unknown";

export function classifyCsvKind(csvText: string): CsvUploadKind {
  const firstLine = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find(Boolean);
  if (!firstLine) return "unknown";
  const headers = splitCsvRow(firstLine).map((h) => h.toLowerCase());
  const joined = headers.join(" ");

  if (
    headers.some((h) => h.includes("expected") || h.includes("delivered") || h.includes("qty_ordered"))
  ) {
    return "delivery_log";
  }

  if (
    headers.some(
      (h) =>
        h === "qty" ||
        h.includes("quantity") ||
        h.includes("stated_total") ||
        h.includes("line_total"),
    )
  ) {
    return "bid_schedule";
  }

  if (
    (joined.includes("price") || joined.includes("rate")) &&
    (joined.includes("item") ||
      joined.includes("name") ||
      joined.includes("product") ||
      joined.includes("medicine") ||
      joined.includes("drug"))
  ) {
    return "reference_prices";
  }

  return "unknown";
}

export function parseBidPriceScheduleCsv(
  csvText: string,
  bidderId: string,
  documentName: string,
  defaultCurrency = "ETB",
): { items: PriceLineItem[]; redactedCount: number } {
  const { redactedText, totalRedacted } = redactPersonalData(csvText);
  const lines = redactedText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) {
    return { items: [], redactedCount: totalRedacted };
  }

  const headers = splitCsvRow(lines[0]!).map((h) => h.toLowerCase());
  const idxCode = headers.findIndex((h) => h.includes("code") || h === "sku" || h === "lot");
  const idxName = headers.findIndex(
    (h) =>
      h.includes("item") ||
      h.includes("name") ||
      h.includes("description") ||
      h.includes("product") ||
      h.includes("medicine"),
  );
  const idxUnit = headers.findIndex((h) => h === "unit" || h.includes("pack") || h.includes("uom"));
  const idxQty = headers.findIndex((h) => h === "qty" || h.includes("quantity"));
  const idxUnitPrice = headers.findIndex(
    (h) => h.includes("unit_price") || h === "price" || h.includes("rate") || h.includes("unit cost"),
  );
  const idxTotal = headers.findIndex(
    (h) => h.includes("total") || h.includes("amount") || h.includes("extended"),
  );
  const idxCurr = headers.findIndex((h) => h.includes("curr"));

  const items: PriceLineItem[] = [];
  for (let r = 1; r < lines.length; r++) {
    const cols = splitCsvRow(lines[r]!);
    const itemName = (cols[idxName >= 0 ? idxName : 1] ?? cols[0] ?? "").trim();
    const qtyRaw = cols[idxQty >= 0 ? idxQty : 3] ?? "";
    const priceRaw = cols[idxUnitPrice >= 0 ? idxUnitPrice : 4] ?? "";
    const quantity = Number(qtyRaw.replace(/[^0-9.-]/g, ""));
    const unitPrice = Number(priceRaw.replace(/[^0-9.-]/g, ""));
    if (!itemName || !Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(unitPrice) || unitPrice <= 0) {
      continue;
    }

    const totalRaw = idxTotal >= 0 ? cols[idxTotal] ?? "" : cols[5] ?? "";
    const parsedTotal = Number(totalRaw.replace(/[^0-9.-]/g, ""));
    const computedTotal = roundMoney(quantity * unitPrice);
    const statedTotal =
      totalRaw && Number.isFinite(parsedTotal) && parsedTotal > 0
        ? roundMoney(parsedTotal)
        : computedTotal;
    const mismatchAmount = roundMoney(statedTotal - computedTotal);

    items.push({
      id: `li_csv_${bidderId}_${r}_${Date.now()}`,
      bidderId,
      itemCode: (idxCode >= 0 ? cols[idxCode] : "") || `CSV-${String(r).padStart(2, "0")}`,
      itemName,
      unit: (idxUnit >= 0 ? cols[idxUnit] : "") || "unit",
      quantity,
      unitPrice: roundMoney(unitPrice),
      statedTotal,
      currency: ((idxCurr >= 0 ? cols[idxCurr] : "") || defaultCurrency).toUpperCase(),
      computedTotal,
      mismatchAmount,
      hasMismatch: Math.abs(mismatchAmount) > 0.01,
      documentName,
      page: 1,
      exactQuote: lines[r]!,
    });
  }

  return { items, redactedCount: totalRedacted };
}
