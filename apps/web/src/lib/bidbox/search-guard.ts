export type ProcurementSearchCategory =
  | "all_procurement"
  | "reference_pricing"
  | "regulatory_gmp"
  | "supplier_registry";

export interface TopicValidationResult {
  allowed: boolean;
  reason?: string;
  sanitizedQuery: string;
  scopedQuery: string;
  matchedTerms: string[];
}

const PROCUREMENT_POSITIVE_TERMS = [
  "procurement",
  "tender",
  "bid",
  "bidder",
  "bidding",
  "rfp",
  "rfq",
  "ifb",
  "contract",
  "supplier",
  "vendor",
  "manufacturer",
  "debarment",
  "debarred",
  "sanction",
  "blacklist",
  "suspension",
  "medicine",
  "medicines",
  "pharmaceutical",
  "pharma",
  "drug",
  "tablet",
  "capsule",
  "sachet",
  "vial",
  "amoxicillin",
  "paracetamol",
  "ors",
  "ceftriaxone",
  "efda",
  "ppb",
  "kemsa",
  "epss",
  "who",
  "gmp",
  "prequalification",
  "certificate",
  "marketing authorization",
  "shelf life",
  "reference price",
  "unit price",
  "median",
  "outlier",
  "delivery",
  "audit",
  "compliance",
  "clarification",
  "ethiopia",
  "kenya",
  "etb",
  "kes",
  "msh",
  "essential medicines",
  "public health",
  "ministry of health",
  "moh",
];

const OFF_TOPIC_PATTERNS: Array<{ label: string; rx: RegExp }> = [
  {
    label: "general coding or software exploitation",
    rx: /\b(write\s+python|javascript\s+tutorial|react\s+hook|sql\s+injection|exploit|malware|ransomware|jailbreak)\b/i,
  },
  {
    label: "entertainment, sports, or personal lifestyle",
    rx: /\b(movie\s+review|football\s+score|celebrity|horoscope|recipe\s+for|video\s+game|stock\s+crypto\s+tip)\b/i,
  },
  {
    label: "personal private data lookup",
    rx: /\b(home\s+address|phone\s+number\s+of|social\s+security|credit\s+card|password\s+dump)\b/i,
  },
];

const CATEGORY_SUFFIX: Record<ProcurementSearchCategory, string> = {
  all_procurement: "public procurement medicine tender",
  reference_pricing: "WHO MSH essential medicines reference unit price",
  regulatory_gmp: "EFDA PPB WHO GMP marketing authorization registry",
  supplier_registry: "public procurement supplier debarment registry",
};

/**
 * Restricts AI prompts and SearXNG queries strictly to public procurement,
 * medicine supply, regulatory compliance, supplier verification, and price auditing.
 */
export function validateProcurementTopic(
  rawQuery: string,
  category: ProcurementSearchCategory = "all_procurement",
  options?: { hasCaseContext?: boolean },
): TopicValidationResult {
  const cleaned = rawQuery
    .replace(/[\u0000-\u001F\u007F<>]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (cleaned.length < 3) {
    return {
      allowed: false,
      reason: "Enter at least 3 characters describing a procurement rule, medicine, supplier, or price check.",
      sanitizedQuery: cleaned,
      scopedQuery: cleaned,
      matchedTerms: [],
    };
  }

  if (cleaned.length > 400) {
    return {
      allowed: false,
      reason: "Query exceeds the 400-character limit for procurement searches.",
      sanitizedQuery: cleaned.slice(0, 400),
      scopedQuery: cleaned.slice(0, 400),
      matchedTerms: [],
    };
  }

  for (const rule of OFF_TOPIC_PATTERNS) {
    if (rule.rx.test(cleaned)) {
      return {
        allowed: false,
        reason: `Out of scope: BidBox AI & Search are strictly restricted to public procurement review (${rule.label} is blocked).`,
        sanitizedQuery: cleaned,
        scopedQuery: cleaned,
        matchedTerms: [],
      };
    }
  }

  const lower = cleaned.toLowerCase();
  const matchedTerms = PROCUREMENT_POSITIVE_TERMS.filter((term) =>
    lower.includes(term),
  );

  // Require at least one procurement/medical-supply signal unless explicitly tied to an active case item/bidder
  if (matchedTerms.length === 0 && !options?.hasCaseContext) {
    return {
      allowed: false,
      reason:
        "Query must relate to public procurement, tenders, essential medicines, GMP/regulatory certificates, suppliers, or reference pricing.",
      sanitizedQuery: cleaned,
      scopedQuery: cleaned,
      matchedTerms: [],
    };
  }

  const suffix = CATEGORY_SUFFIX[category];
  const scopedQuery = matchedTerms.length > 0 ? cleaned : `${cleaned} ${suffix}`;

  return {
    allowed: true,
    sanitizedQuery: cleaned,
    scopedQuery,
    matchedTerms,
  };
}

function isDisallowedHostnameOrIp(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "0.0.0.0" ||
    host === "::1" ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    return true;
  }

  // IPv4 private / link-local / loopback / CGNAT blocks
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (
      a === 127 ||
      a === 10 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    ) {
      return true;
    }
  }

  // IPv6 private / link-local
  if (host.startsWith("fe80:") || host.startsWith("fc") || host.startsWith("fd")) {
    return true;
  }

  return false;
}

/**
 * Validates server-side SEARXNG_URL against SSRF rules.
 */
export function resolveSafeSearxngUrl(rawUrl: string | undefined): URL | null {
  const trimmed = rawUrl?.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    if (isDisallowedHostnameOrIp(parsed.hostname)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function sanitizeExternalHttpUrl(rawUrl: string | undefined): string | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function stripHtmlTags(text: string): string {
  return text.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}
