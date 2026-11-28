import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export interface PaymentReceipt {
  signature: string;
  payer: string | null;
  treasury: string;
  mint: string;
  amountBaseUnits: string;
  amountUsdc: number;
  slot: number;
  blockTime: number | null;
  verifiedAt: string;
  explorerUrl: string;
  userId: string | null;
}

const MAX_RECEIPTS = 200;

interface ReceiptStoreState {
  receipts: PaymentReceipt[];
  loaded: boolean;
}

const state: ReceiptStoreState = {
  receipts: [],
  loaded: false,
};

function resolveDataDir(): string {
  return process.env.PACTLINE_DATA_DIR?.trim() || path.join(os.tmpdir(), "pactline-workspace-data");
}

function receiptsFilePath(): string {
  return path.join(resolveDataDir(), "payment-receipts.json");
}

function ensureLoaded(): void {
  if (state.loaded) {
    return;
  }
  state.loaded = true;

  try {
    const file = receiptsFilePath();
    if (fs.existsSync(file)) {
      const raw = JSON.parse(fs.readFileSync(file, "utf8")) as PaymentReceipt[];
      if (Array.isArray(raw)) {
        state.receipts = raw.filter(
          (item) =>
            item &&
            typeof item.signature === "string" &&
            typeof item.amountBaseUnits === "string" &&
            typeof item.slot === "number",
        );
      }
    }
  } catch {
    state.receipts = [];
  }
}

function persistReceipts(): void {
  try {
    const file = receiptsFilePath();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(state.receipts, null, 2), "utf8");
  } catch {
    // Non-fatal in read-only filesystems; in-memory state remains authoritative for this process.
  }
}

function isVisibleToUser(receipt: PaymentReceipt, userId?: string): boolean {
  if (!userId) return !receipt.userId;
  return !receipt.userId || receipt.userId === userId;
}

export function listPaymentReceipts(userId?: string): PaymentReceipt[] {
  ensureLoaded();
  return state.receipts
    .filter((receipt) => isVisibleToUser(receipt, userId))
    .slice()
    .sort((a, b) => new Date(b.verifiedAt).getTime() - new Date(a.verifiedAt).getTime());
}

export function getPaymentReceipt(signature: string, userId?: string): PaymentReceipt | null {
  ensureLoaded();
  const match = state.receipts.find((receipt) => receipt.signature === signature) ?? null;
  if (!match) return null;
  if (userId !== undefined && !isVisibleToUser(match, userId)) {
    return null;
  }
  return match;
}

export function savePaymentReceipt(receipt: PaymentReceipt): PaymentReceipt {
  ensureLoaded();
  const existingIndex = state.receipts.findIndex((item) => item.signature === receipt.signature);
  if (existingIndex >= 0) {
    const existing = state.receipts[existingIndex];
    const merged: PaymentReceipt = {
      ...existing,
      ...receipt,
      payer: receipt.payer ?? existing.payer,
      userId: existing.userId ?? receipt.userId,
    };
    state.receipts[existingIndex] = merged;
    persistReceipts();
    return merged;
  }

  state.receipts.unshift(receipt);
  if (state.receipts.length > MAX_RECEIPTS) {
    state.receipts.length = MAX_RECEIPTS;
  }
  persistReceipts();
  return receipt;
}
