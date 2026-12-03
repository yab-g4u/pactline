import type { AuditEntry, AuditVerificationResult } from "./types";

function canonicalStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalStringify(item)).join(",")}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys
    .map((k) => `${JSON.stringify(k)}:${canonicalStringify(obj[k])}`)
    .join(",")}}`;
}

export async function sha256Hex(payload: string): Promise<string> {
  const bytes = new TextEncoder().encode(payload);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function computeAuditEntryHash(entry: Omit<AuditEntry, "hash">): Promise<string> {
  const canonical = canonicalStringify({
    seq: entry.seq,
    timestamp: entry.timestamp,
    actor: entry.actor,
    action: entry.action,
    caseId: entry.caseId ?? null,
    inputs: entry.inputs,
    outputs: entry.outputs,
    prevHash: entry.prevHash,
  });
  return sha256Hex(canonical);
}

export async function appendAuditEntry(
  log: AuditEntry[],
  input: {
    actor: string;
    action: string;
    caseId?: string;
    inputs: unknown;
    outputs: unknown;
    timestamp?: string;
  },
): Promise<AuditEntry[]> {
  const last = log[log.length - 1];
  const seq = last ? last.seq + 1 : 0;
  const prevHash = last ? last.hash : "GENESIS";
  const draft: Omit<AuditEntry, "hash"> = {
    seq,
    timestamp: input.timestamp ?? new Date().toISOString(),
    actor: input.actor.trim() || "Unknown actor",
    action: input.action,
    caseId: input.caseId,
    inputs: input.inputs,
    outputs: input.outputs,
    prevHash,
  };
  const hash = await computeAuditEntryHash(draft);
  return [...log, { ...draft, hash }];
}

export async function verifyAuditLog(entries: AuditEntry[]): Promise<AuditVerificationResult> {
  if (entries.length === 0) {
    return {
      valid: true,
      statusLabel: "Verified",
      entryCount: 0,
      rootHash: "GENESIS",
    };
  }

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i]!;
    const expectedPrev = i === 0 ? "GENESIS" : entries[i - 1]!.hash;

    if (entry.seq !== i) {
      return {
        valid: false,
        statusLabel: `Tampering detected at entry ${entry.seq}`,
        entryCount: entries.length,
        tamperedSeq: entry.seq,
        reason: `Expected sequence ${i}, found ${entry.seq}.`,
        rootHash: entries[entries.length - 1]!.hash,
      };
    }

    if (entry.prevHash !== expectedPrev) {
      return {
        valid: false,
        statusLabel: `Tampering detected at entry ${entry.seq}`,
        entryCount: entries.length,
        tamperedSeq: entry.seq,
        reason: `Previous hash link broken at entry ${entry.seq}.`,
        rootHash: entries[entries.length - 1]!.hash,
      };
    }

    const expectedHash = await computeAuditEntryHash({
      seq: entry.seq,
      timestamp: entry.timestamp,
      actor: entry.actor,
      action: entry.action,
      caseId: entry.caseId,
      inputs: entry.inputs,
      outputs: entry.outputs,
      prevHash: entry.prevHash,
    });

    if (entry.hash !== expectedHash) {
      return {
        valid: false,
        statusLabel: `Tampering detected at entry ${entry.seq}`,
        entryCount: entries.length,
        tamperedSeq: entry.seq,
        reason: `SHA-256 digest mismatch at entry ${entry.seq}.`,
        rootHash: entries[entries.length - 1]!.hash,
      };
    }
  }

  return {
    valid: true,
    statusLabel: "Verified",
    entryCount: entries.length,
    rootHash: entries[entries.length - 1]!.hash,
  };
}
