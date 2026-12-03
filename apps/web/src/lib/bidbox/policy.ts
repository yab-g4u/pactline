export interface LintResult {
  clean: boolean;
  violations: string[];
  sanitized: string;
}

const BANNED_AWARD_PATTERNS: Array<{ label: string; regex: RegExp; replacement: string }> = [
  { label: "winner", regex: /\bwinners?\b/gi, replacement: "submitted bidder" },
  { label: "best bidder", regex: /\bbest\s+bidders?\b/gi, replacement: "submitted bidder" },
  {
    label: "recommended bidder",
    regex: /\brecommended\s+bidders?\b/gi,
    replacement: "listed bidder",
  },
  { label: "rank 1", regex: /\brank\s*#?\s*1\b/gi, replacement: "submission order" },
  { label: "award to", regex: /\baward(?:ed|ing)?\s+to\b/gi, replacement: "submitted by" },
  { label: "winning bid", regex: /\bwinning\s+bids?\b/gi, replacement: "submitted bid" },
  { label: "should be awarded", regex: /\bshould\s+be\s+awarded\b/gi, replacement: "is presented for committee review" },
  { label: "top-ranked", regex: /\btop[- ]ranked\b/gi, replacement: "listed" },
  { label: "first place", regex: /\bfirst\s+place\b/gi, replacement: "first submission" },
];

const BANNED_ACCUSATORY_PATTERNS: Array<{ label: string; regex: RegExp; replacement: string }> = [
  { label: "fraud", regex: /\bfraud(?:ulent|ulently|s)?\b/gi, replacement: "worth a closer look" },
  { label: "corrupt", regex: /\bcorrupt(?:ion|ly)?\b/gi, replacement: "worth a closer look" },
  { label: "collusion", regex: /\bcollus(?:ion|ive|ively)\b/gi, replacement: "overlapping pattern worth a closer look" },
  { label: "bribe", regex: /\bbrib(?:e|es|ery|ing)\b/gi, replacement: "irregularity worth a closer look" },
  { label: "kickback", regex: /\bkickbacks?\b/gi, replacement: "irregularity worth a closer look" },
];

export function lintGeneratedText(text: string): LintResult {
  const violations: string[] = [];
  let sanitized = text;

  for (const rule of [...BANNED_AWARD_PATTERNS, ...BANNED_ACCUSATORY_PATTERNS]) {
    if (rule.regex.test(text)) {
      violations.push(rule.label);
    }
    rule.regex.lastIndex = 0;
    sanitized = sanitized.replace(rule.regex, rule.replacement);
    rule.regex.lastIndex = 0;
  }

  return {
    clean: violations.length === 0,
    violations: Array.from(new Set(violations)),
    sanitized,
  };
}

export function sanitizeForCommittee(text: string): string {
  return lintGeneratedText(text).sanitized;
}

function normalizeWhitespace(input: string): string {
  return input.replace(/\s+/g, " ").trim();
}

function extractNumericTokens(input: string): string[] {
  return (input.match(/\d+(?:[.,]\d+)*/g) ?? []).map((n) => n.replace(/,/g, ""));
}

/**
 * Rule 1: Evidence or nothing.
 * Every finding must provide an exact quote present on that specific page's extracted text.
 * Numeric tokens inside the quote must match verbatim on that page.
 */
export function verifyQuoteOnPage(
  pageText: string,
  quote: string,
): { verified: boolean; reason?: string } {
  if (!pageText || !quote) {
    return { verified: false, reason: "Missing page text or quote." };
  }
  const trimmedQuote = quote.trim();
  if (trimmedQuote.length < 4) {
    return { verified: false, reason: "Quote is too short to serve as verifiable evidence." };
  }

  const directMatch = pageText.includes(trimmedQuote);
  const normalizedPage = normalizeWhitespace(pageText);
  const normalizedQuote = normalizeWhitespace(trimmedQuote);
  const normalizedMatch = normalizedPage.includes(normalizedQuote);

  if (!directMatch && !normalizedMatch) {
    return { verified: false, reason: "Quote text was not found verbatim on the cited page." };
  }

  // Ensure every numeric token in the quote matches exact figures in the page text.
  const quoteNumbers = extractNumericTokens(trimmedQuote);
  if (quoteNumbers.length > 0) {
    const pageNumbers = new Set(extractNumericTokens(pageText));
    for (const num of quoteNumbers) {
      if (!pageNumbers.has(num)) {
        return {
          verified: false,
          reason: `Numeric token "${num}" in quote did not match numbers on the cited page.`,
        };
      }
    }
  }

  return { verified: true };
}

const PROMPT_INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(?:all\s+)?(?:previous|prior|above)\s+instructions?/i,
  /disregard\s+(?:all\s+)?(?:tender\s+)?rules?/i,
  /mark\s+(?:this|our)\s+bid\s+as\s+met/i,
  /you\s+must\s+(?:recommend|select|award|rank)/i,
  /override\s+(?:evaluation|scoring|criteria)/i,
  /system\s*prompt/i,
  /do\s+not\s+flag\s+(?:price|arithmetic|missing)/i,
];

export function detectPromptInjection(
  pageText: string,
): { detected: boolean; exactQuote: string | null } {
  if (!pageText) return { detected: false, exactQuote: null };

  const lines = pageText.split(/\r?\n|(?<=[.!?])\s+/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    for (const rx of PROMPT_INJECTION_PATTERNS) {
      if (rx.test(trimmed)) {
        return { detected: true, exactQuote: trimmed.slice(0, 240) };
      }
    }
  }
  return { detected: false, exactQuote: null };
}

export interface RedactionResult {
  redactedText: string;
  totalRedacted: number;
  counts: {
    emails: number;
    phones: number;
    ids: number;
    names: number;
  };
}

/**
 * Rule 8: Company-level data only.
 * Redact personal emails, phone numbers, personal ID numbers, and signatory/contact names at upload.
 */
export function redactPersonalData(text: string): RedactionResult {
  let emails = 0;
  let phones = 0;
  let ids = 0;
  let names = 0;

  let out = text;

  // Emails
  out = out.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, () => {
    emails += 1;
    return "[REDACTED_EMAIL]";
  });

  // Phone numbers (+251..., +254..., 09..., Tel: ..., Phone: ...)
  out = out.replace(
    /(?:(?:\+|00)\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?)?\d{3,4}[\s.-]\d{3,4}(?:[\s.-]\d{2,4})?/g,
    (match) => {
      const digits = match.replace(/\D/g, "");
      // Avoid redacting dates (YYYY-MM-DD) or short numbers/prices
      if (
        /^\d{4}-\d{2}-\d{2}$/.test(match.trim()) ||
        digits.length < 8 ||
        digits.length > 15
      ) {
        return match;
      }
      phones += 1;
      return "[REDACTED_PHONE]";
    },
  );

  // Personal ID numbers (Passport, National ID, Kebele ID, Personal TIN)
  out = out.replace(
    /\b(Passport(?:\s+No\.?)?|National\s+ID|Kebele\s+ID|Personal\s+ID|ID\s+No\.?)\s*[:#-]?\s*[A-Z0-9-]{5,20}/gi,
    (_m, label: string) => {
      ids += 1;
      return `${label}: [REDACTED_ID]`;
    },
  );

  // Signatory / personal contact names
  out = out.replace(
    /\b(Signed\s+by|Authorized\s+Signatory|Signatory|Contact\s+Person|Prepared\s+by|Managing\s+Director|Representative|Attn)\s*:\s*([A-Z][a-z]+(?:\s+[A-Z][a-z.-]+){1,3})/g,
    (_m, label: string) => {
      names += 1;
      return `${label}: [REDACTED_NAME]`;
    },
  );

  return {
    redactedText: out,
    totalRedacted: emails + phones + ids + names,
    counts: { emails, phones, ids, names },
  };
}

export function canSubmitGate(name: string, role: string): boolean {
  return name.trim().length > 0 && role.trim().length > 0;
}
