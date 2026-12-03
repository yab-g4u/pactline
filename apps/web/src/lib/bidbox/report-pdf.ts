/**
 * Pure TypeScript PDF 1.4 generator for clean downloadable Evaluation Report PDFs.
 * Uses standard Type1 Helvetica + Courier fonts so every PDF reader renders cleanly
 * with zero external font binaries or popup print dialogs.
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

  // Obj 1: Catalog (placeholder updated later)
  const catalogId = addObj("");
  // Obj 2: Pages (placeholder updated later)
  const pagesId = addObj("");
  // Obj 3: Helvetica
  const fontRegularId = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  // Obj 4: Helvetica-Bold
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
