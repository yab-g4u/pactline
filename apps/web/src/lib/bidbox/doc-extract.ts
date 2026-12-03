import { redactPersonalData } from "./policy";
import type { BidDocument, ExtractedPage, PageReadability } from "./types";

async function inflateBytes(
  compressed: Uint8Array,
  format: "deflate" | "deflate-raw",
): Promise<Uint8Array | null> {
  if (typeof DecompressionStream === "undefined") {
    return null;
  }
  try {
    const ds = new DecompressionStream(format);
    const writer = ds.writable.getWriter();
    await writer.write(new Uint8Array(compressed));
    await writer.close();
    const out = await new Response(ds.readable).arrayBuffer();
    return new Uint8Array(out);
  } catch {
    return null;
  }
}

function bytesToLatin1(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    parts.push(String.fromCharCode(...bytes.subarray(i, i + chunkSize)));
  }
  return parts.join("");
}

function decodePdfLiteralString(raw: string): string {
  let out = "";
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i]!;
    if (ch !== "\\") {
      out += ch;
      continue;
    }
    const next = raw[i + 1];
    if (!next) break;
    i += 1;
    if (next === "n") out += "\n";
    else if (next === "r") out += " ";
    else if (next === "t") out += " ";
    else if (next === "(" || next === ")" || next === "\\") out += next;
    else if (/[0-7]/.test(next)) {
      const oct = raw.slice(i, i + 3).match(/^[0-7]{1,3}/)?.[0] ?? next;
      i += oct.length - 1;
      out += String.fromCharCode(parseInt(oct, 8));
    } else {
      out += next;
    }
  }
  return out;
}

function extractTextOperatorsFromStream(streamText: string): string {
  const lines: string[] = [];
  // Match BT ... ET text blocks
  const btRegex = /\bBT\b([\s\S]*?)\bET\b/g;
  let btMatch: RegExpExecArray | null;
  while ((btMatch = btRegex.exec(streamText)) !== null) {
    const block = btMatch[1] ?? "";
    const parts: string[] = [];
    // Match (...) Tj or [(...) ...] TJ
    const opRegex = /\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj|\[((?:[^[\]]|\([^)]*\))*)\]\s*TJ/g;
    let opMatch: RegExpExecArray | null;
    while ((opMatch = opRegex.exec(block)) !== null) {
      if (opMatch[1] !== undefined) {
        parts.push(decodePdfLiteralString(opMatch[1]));
      } else if (opMatch[2] !== undefined) {
        const inner = opMatch[2];
        const segRx = /\(([^()\\]*(?:\\.[^()\\]*)*)\)/g;
        let segMatch: RegExpExecArray | null;
        while ((segMatch = segRx.exec(inner)) !== null) {
          parts.push(decodePdfLiteralString(segMatch[1] ?? ""));
        }
      }
    }
    const line = parts.join("").replace(/\s+/g, " ").trim();
    if (line) lines.push(line);
  }
  return lines.join("\n").trim();
}

function classifyReadability(text: string, imageCount: number): PageReadability {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (cleaned.length < 24 && imageCount > 0) {
    return "Unreadable";
  }
  if (cleaned.length < 15) {
    return "Unreadable";
  }
  const printable = cleaned.replace(/[^A-Za-z0-9.,:;/%()-]/g, "");
  const ratio = printable.length / Math.max(1, cleaned.length);
  if (ratio < 0.42) {
    return "Low confidence";
  }
  return "Readable";
}

async function extractPdfPages(buffer: ArrayBuffer): Promise<ExtractedPage[]> {
  const bytes = new Uint8Array(buffer);
  const raw = bytesToLatin1(bytes);

  const imageCount = (raw.match(/\/Subtype\s*\/Image\b/g) ?? []).length;
  const pageCountMatches = raw.match(/\/Type\s*\/Page\b(?!s)/g);
  const declaredPages = Math.max(1, pageCountMatches?.length ?? 1);

  const streamRx = /<<([\s\S]*?)>>\s*stream\r?\n([\s\S]*?)\r?\nendstream/g;
  const extractedTexts: string[] = [];
  let match: RegExpExecArray | null;

  while ((match = streamRx.exec(raw)) !== null) {
    const dict = match[1] ?? "";
    const streamBody = match[2] ?? "";
    const isFlate = /\/Filter\s*(?:\[\s*)?\/FlateDecode\b/.test(dict);
    let decodedText = streamBody;

    if (isFlate) {
      const streamBytes = new Uint8Array(streamBody.length);
      for (let i = 0; i < streamBody.length; i++) {
        streamBytes[i] = streamBody.charCodeAt(i) & 0xff;
      }
      const inflated =
        (await inflateBytes(streamBytes, "deflate")) ??
        (await inflateBytes(streamBytes, "deflate-raw"));
      if (inflated) {
        decodedText = bytesToLatin1(inflated);
      } else {
        decodedText = "";
      }
    }

    if (/\bBT\b/.test(decodedText)) {
      const text = extractTextOperatorsFromStream(decodedText);
      if (text) {
        extractedTexts.push(text);
      }
    }
  }

  // Fallback for plain text-like PDFs without standard BT/ET streams
  if (extractedTexts.length === 0 && !/\/Subtype\s*\/Image\b/.test(raw)) {
    const fallbackStrings = Array.from(raw.matchAll(/\(([A-Za-z0-9][A-Za-z0-9 ,.:;/%\-_$()]{4,})\)/g))
      .map((m) => decodePdfLiteralString(m[1] ?? "").trim())
      .filter(Boolean);
    if (fallbackStrings.length > 0) {
      extractedTexts.push(fallbackStrings.join("\n"));
    }
  }

  if (extractedTexts.length === 0) {
    const pages: ExtractedPage[] = [];
    for (let p = 1; p <= declaredPages; p++) {
      pages.push({
        pageNumber: p,
        text: "",
        readability: "Unreadable",
        charCount: 0,
        imageCount,
        note:
          imageCount > 0
            ? "Image-only scanned page detected. Routed to human review as Unclear."
            : "No machine-readable text found on page. Routed to human review as Unclear.",
      });
    }
    return pages;
  }

  // Group extracted streams across declared pages cleanly
  const pages: ExtractedPage[] = [];
  if (extractedTexts.length >= declaredPages) {
    const chunk = Math.ceil(extractedTexts.length / declaredPages);
    for (let p = 0; p < declaredPages; p++) {
      const slice = extractedTexts.slice(p * chunk, (p + 1) * chunk).join("\n\n");
      const readability = classifyReadability(slice, imageCount);
      pages.push({
        pageNumber: p + 1,
        text: slice,
        readability,
        charCount: slice.length,
        imageCount,
        note:
          readability === "Readable"
            ? undefined
            : "Low text readability; routed to human review as Unclear.",
      });
    }
  } else {
    extractedTexts.forEach((txt, idx) => {
      const readability = classifyReadability(txt, imageCount);
      pages.push({
        pageNumber: idx + 1,
        text: txt,
        readability,
        charCount: txt.length,
        imageCount,
        note:
          readability === "Readable"
            ? undefined
            : "Low text readability; routed to human review as Unclear.",
      });
    });
  }

  return pages;
}

function readU16LE(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] ?? 0) | ((bytes[offset + 1] ?? 0) << 8);
}

function readU32LE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] ?? 0) |
      ((bytes[offset + 1] ?? 0) << 8) |
      ((bytes[offset + 2] ?? 0) << 16) |
      ((bytes[offset + 3] ?? 0) << 24)) >>>
    0
  );
}

async function extractDocxPages(buffer: ArrayBuffer): Promise<ExtractedPage[]> {
  const bytes = new Uint8Array(buffer);
  let pos = 0;
  let documentXml: string | null = null;

  // Walk ZIP local file headers (PK\x03\x04) to read word/document.xml
  while (pos + 30 <= bytes.length) {
    if (
      bytes[pos] === 0x50 &&
      bytes[pos + 1] === 0x4b &&
      bytes[pos + 2] === 0x03 &&
      bytes[pos + 3] === 0x04
    ) {
      const method = readU16LE(bytes, pos + 8);
      const compSize = readU32LE(bytes, pos + 18);
      const nameLen = readU16LE(bytes, pos + 26);
      const extraLen = readU16LE(bytes, pos + 28);
      const nameStart = pos + 30;
      const dataStart = nameStart + nameLen + extraLen;
      const filename = new TextDecoder().decode(
        bytes.subarray(nameStart, nameStart + nameLen),
      );
      if (compSize > 0 && dataStart + compSize <= bytes.length) {
        if (filename === "word/document.xml") {
          const slice = bytes.subarray(dataStart, dataStart + compSize);
          if (method === 0) {
            documentXml = new TextDecoder().decode(slice);
          } else if (method === 8) {
            const inflated = await inflateBytes(slice, "deflate-raw");
            if (inflated) {
              documentXml = new TextDecoder().decode(inflated);
            }
          }
          break;
        }
        pos = dataStart + compSize;
        continue;
      }
    }
    pos += 1;
  }

  if (!documentXml) {
    return [
      {
        pageNumber: 1,
        text: "",
        readability: "Unreadable",
        charCount: 0,
        note: "Could not read word/document.xml inside DOCX archive; routed as Unclear.",
      },
    ];
  }

  // Extract paragraph text cleanly without relying solely on DOMParser (works in Node tests & browser)
  const paragraphs = documentXml
    .split(/<\/w:p>/g)
    .map((chunk) =>
      Array.from(chunk.matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g))
        .map((m) =>
          (m[1] ?? "")
            .replace(/&amp;/g, "&")
            .replace(/&lt;/g, "<")
            .replace(/&gt;/g, ">")
            .replace(/&quot;/g, '"')
            .replace(/&apos;/g, "'"),
        )
        .join("")
        .trim(),
    )
    .filter(Boolean);

  const fullText = paragraphs.join("\n");
  return paginatePlainText(fullText);
}

export function paginatePlainText(text: string): ExtractedPage[] {
  const normalized = text.replace(/\r\n/g, "\n").trim();
  if (!normalized) {
    return [
      {
        pageNumber: 1,
        text: "",
        readability: "Unreadable",
        charCount: 0,
        note: "Document page is empty; marked Unclear.",
      },
    ];
  }

  // Split by explicit form feed or "--- PAGE N ---" markers first
  let chunks: string[];
  if (normalized.includes("\f")) {
    chunks = normalized.split(/\f+/);
  } else if (/^---\s*PAGE\s+\d+\s*---/im.test(normalized)) {
    chunks = normalized.split(/\n?---\s*PAGE\s+\d+\s*---\n?/i).filter((c) => c.trim());
  } else {
    chunks = [];
    const lines = normalized.split("\n");
    let current = "";
    for (const line of lines) {
      if ((current + "\n" + line).length > 1800 && current.trim()) {
        chunks.push(current.trim());
        current = line;
      } else {
        current = current ? `${current}\n${line}` : line;
      }
    }
    if (current.trim()) chunks.push(current.trim());
  }

  return chunks.map((chunk, idx) => {
    const textBody = chunk.trim();
    const readability = classifyReadability(textBody, 0);
    return {
      pageNumber: idx + 1,
      text: textBody,
      readability,
      charCount: textBody.length,
      note:
        readability === "Readable"
          ? undefined
          : "Low text readability; marked Unclear.",
    };
  });
}

export async function extractAndRedactDocument(input: {
  id: string;
  role: "tender" | "bid" | "contract";
  bidderId?: string;
  filename: string;
  mimeType: string;
  buffer: ArrayBuffer;
  synthetic?: boolean;
}): Promise<BidDocument> {
  const lower = input.filename.toLowerCase();
  const isImage =
    input.mimeType.startsWith("image/") ||
    /\.(png|jpg|jpeg|webp|tif|tiff|bmp)$/i.test(lower);
  const isPdf = input.mimeType === "application/pdf" || lower.endsWith(".pdf");
  const isDocx =
    input.mimeType ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    lower.endsWith(".docx");

  let rawPages: ExtractedPage[];

  if (isImage) {
    rawPages = [
      {
        pageNumber: 1,
        text: "",
        readability: "Unreadable",
        charCount: 0,
        imageCount: 1,
        note: "Image file uploaded; browser text extraction cannot verify scan contents. Marked Unclear for human review.",
      },
    ];
  } else if (isPdf) {
    rawPages = await extractPdfPages(input.buffer);
  } else if (isDocx) {
    rawPages = await extractDocxPages(input.buffer);
  } else {
    const text = new TextDecoder("utf-8", { fatal: false }).decode(
      new Uint8Array(input.buffer),
    );
    rawPages = paginatePlainText(text);
  }

  let redactedCount = 0;
  const redactionSummary = { emails: 0, phones: 0, ids: 0, names: 0 };

  const pages: ExtractedPage[] = rawPages.map((page) => {
    if (!page.text) return page;
    const red = redactPersonalData(page.text);
    redactedCount += red.totalRedacted;
    redactionSummary.emails += red.counts.emails;
    redactionSummary.phones += red.counts.phones;
    redactionSummary.ids += red.counts.ids;
    redactionSummary.names += red.counts.names;
    return {
      ...page,
      text: red.redactedText,
      charCount: red.redactedText.length,
    };
  });

  return {
    id: input.id,
    role: input.role,
    bidderId: input.bidderId,
    filename: input.filename,
    mimeType: input.mimeType || "application/octet-stream",
    uploadedAt: new Date().toISOString(),
    redactedCount,
    redactionSummary,
    pages,
    synthetic: input.synthetic,
  };
}
