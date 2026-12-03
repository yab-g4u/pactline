"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Calculator,
  ChevronDown,
  FileCheck2,
  FolderSearch,
  LockKeyhole,
  Plug,
  Scale,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { copyToClipboard } from "@/lib/clipboard";
import "./landing.css";

type NavMenuKey = "product" | "governance";
type HeroCmdKey = "health" | "ai" | "embed";
type SetupCmdKey = "health" | "env" | "embed";
type ThemeMode = "light" | "dark";
type LangKey = "cURL" | "TypeScript" | "Python" | "MCP";

interface NavMenuItem {
  label: string;
  description: string;
  href: string;
  prefetch?: boolean;
  icon: ReactNode;
}

const PRODUCT_MENU_ITEMS: NavMenuItem[] = [
  {
    label: "Procurement Cases",
    description: "Review active tenders and post-award files in Sandbox or live mode.",
    href: "/app/cases",
    prefetch: false,
    icon: <FolderSearch size={15} />,
  },
  {
    label: "Evidence & Compliance",
    description: "Inspect cited quotes, Gate (a) criteria lock, and 4-status matrices.",
    href: "/app/cases/case-et-med-2026-041",
    prefetch: false,
    icon: <FileCheck2 size={15} />,
  },
  {
    label: "SHA-256 Audit Log",
    description: "Verify the tamper-evident hash chain across every upload and sign-off.",
    href: "/app/audit",
    prefetch: false,
    icon: <ShieldCheck size={15} />,
  },
  {
    label: "Integrations & Embed",
    description: "Configure live AI, institutional backend proxy, and iframe review panel.",
    href: "/app/integrations",
    prefetch: false,
    icon: <Plug size={15} />,
  },
];

const GOVERNANCE_MENU_ITEMS: NavMenuItem[] = [
  {
    label: "How BidBox Works",
    description: "Evidence rules, zero AI math, 3 human sign-off gates, and guardrails.",
    href: "/how-it-works",
    icon: <Scale size={15} />,
  },
  {
    label: "Words Explained",
    description: "Plain-language glossary of procurement, MAD outliers, and hash logs.",
    href: "/app/glossary",
    prefetch: false,
    icon: <BookOpen size={15} />,
  },
  {
    label: "Deployment & Cost",
    description: "Sandbox local mode vs institution deployment and token rate setup.",
    href: "/pricing",
    icon: <Calculator size={15} />,
  },
  {
    label: "API & MCP Reference",
    description: "HTTP routes, 503 key honesty semantics, and planned MCP contract.",
    href: "/developers",
    icon: <LockKeyhole size={15} />,
  },
  {
    label: "Documentation",
    description: "Step-by-step quickstart, architecture, and schema documentation.",
    href: "/docs",
    icon: <ShieldAlert size={15} />,
  },
];

const HERO_CMD_LABELS: Record<HeroCmdKey, string> = {
  health: "Health",
  ai: "Criteria AI",
  embed: "Embed",
};

const SETUP_CMD_LABELS: Record<SetupCmdKey, string> = {
  health: "Check health",
  env: ".env.local",
  embed: "Iframe panel",
};

const QUICKSTART_CHECKS = [
  {
    key: "health",
    label: "GET /api/health · Service & AI capability status",
    endpoint: "/api/health",
    method: "GET" as const,
    note: "Ready now · returns Sandbox & GEMINI_API_KEY configuration status",
  },
  {
    key: "ai-criteria",
    label: "POST /api/bidbox/ai · Tender criteria extraction (Gemini)",
    endpoint: "/api/bidbox/ai",
    method: "POST" as const,
    note: "Requires GEMINI_API_KEY on server (returns HTTP 503 honestly if unset)",
  },
] as const;

const COUNTRY_PROFILES = [
  {
    key: "ethiopia",
    tab: "ETHIOPIA · ETB",
    authority: "Federal Public Medicine Tender · MOH-ET-2026-041",
    rows: [
      ["EFDA GMP & Wholesale License", "Verified · Page 3", "Met"],
      ["Bid Security (ETB 1,200,000)", "120 days valid", "Met"],
      ["Amoxicillin 500mg Schedule", "Qty × Price checked", "Flagged"],
    ],
  },
  {
    key: "kenya",
    tab: "KENYA · KES",
    authority: "County Medical Supply Tender · KEMSA-KE-2026-019",
    rows: [
      ["PPB Wholesale Manufacturing License", "Verified · Page 4", "Met"],
      ["KES Performance Bond (5%)", "Deadline check", "Met"],
      ["Ceftriaxone 1g Vial Schedule", "MAD outlier check", "Flagged"],
    ],
  },
  {
    key: "post-award",
    tab: "POST-AWARD AUDIT",
    authority: "Awarded Contract Price & Supplier Review · PA-2026-008",
    rows: [
      ["Reference Price Benchmark", "+41% above ref CSV", "Flagged"],
      ["Supplier Repeat Share", "4 of 6 lots same firm", "Notice"],
      ["Delivery Receipt Match", "18% partial shortfall", "Unclear"],
    ],
  },
] as const;

const GATE_PREVIEW_STEPS = [
  {
    id: "gate-a",
    title: "Gate (a) · Lock criteria",
    who: "Procurement Officer + Role",
    detail: "Criteria come strictly from tender text (or marked Added by committee with reason). Evaluation stays locked until signed.",
    badge: "REQUIRED BEFORE EVAL",
  },
  {
    id: "gate-b",
    title: "Gate (b) · Approve clarifications",
    who: "Evaluation Chair + Role",
    detail: "Questions for Missing or Unclear items are reviewed and downloaded cleanly. Status stays Not sent — no email integration connected.",
    badge: "NO AUTO-SEND",
  },
  {
    id: "gate-c",
    title: "Gate (c) · Finalise review file",
    who: "Committee Member + Role",
    detail: "Exports committee-ready .pdf and .md review packs with verbatim citations and SHA-256 log verification. Never names a winner.",
    badge: "PDF + MARKDOWN",
  },
] as const;

function getHeroCmd(tab: HeroCmdKey, origin: string): string {
  if (tab === "health") {
    return `curl -sS ${origin}/api/health`;
  }
  if (tab === "ai") {
    return `curl -sS -X POST ${origin}/api/bidbox/ai -H "Content-Type: application/json" -d '{"task":"extract_requirements","tenderDocument":{"id":"doc_1","role":"tender","filename":"tender.txt","mimeType":"text/plain","uploadedAt":"2026-06-01T00:00:00Z","redactedCount":0,"redactionSummary":{"emails":0,"phones":0,"ids":0,"names":0},"pages":[{"pageNumber":1,"text":"Valid EFDA GMP license required before 2026-06-15.","readability":"Readable","charCount":52}]}}'`;
  }
  return `<iframe src="${origin}/embed/review" width="100%" height="720" style="border:1px solid #d6d6de" title="BidBox Review Panel"></iframe>`;
}

function getSetupCmd(tab: SetupCmdKey, origin: string): string {
  if (tab === "health") {
    return `curl -sS ${origin}/api/health`;
  }
  if (tab === "env") {
    return 'printf "GEMINI_API_KEY=%s\\nBIDBOX_API_URL=%s\\n" "$GEMINI_API_KEY" "$BIDBOX_API_URL" >> .env.local';
  }
  return `<iframe src="${origin}/embed/review" width="100%" height="680" title="BidBox Embed"></iframe>`;
}

interface QuickstartFile {
  hl: readonly number[];
  c: readonly string[];
}

function buildQuickstartData(origin: string, sampleText: string) {
  const safeText =
    sampleText.trim() ||
    "Section 3.2: Bidders must hold a valid EFDA Certificate of Competence and GMP certificate valid beyond 2026-06-15.";
  const payloadObj = {
    task: "extract_requirements",
    tenderDocument: {
      id: "doc_qs_1",
      role: "tender",
      filename: "moh-et-2026-041.txt",
      mimeType: "text/plain",
      uploadedAt: "2026-06-01T00:00:00Z",
      redactedCount: 0,
      redactionSummary: { emails: 0, phones: 0, ids: 0, names: 0 },
      pages: [
        {
          pageNumber: 1,
          text: safeText,
          readability: "Readable",
          charCount: safeText.length,
        },
      ],
    },
  };
  const compactPayload = JSON.stringify(payloadObj);
  const prettyPayload = JSON.stringify(payloadObj, null, 2);

  return {
    cURL: {
      files: {
        "health.sh": {
          hl: [1],
          c: [
            `curl -sS "${origin}/api/health"`,
            "# Reports BidBox mode, GEMINI_API_KEY status, and optional BIDBOX_API_URL",
          ],
        },
        "extract_criteria.sh": {
          hl: [1, 2, 3],
          c: [
            `curl -sS -X POST "${origin}/api/bidbox/ai" \\`,
            '  -H "Content-Type: application/json" \\',
            `  -d '${compactPayload.replace(/'/g, "'\\''")}'`,
          ],
        },
      } as Record<string, QuickstartFile>,
    },
    TypeScript: {
      files: {
        "review.ts": {
          hl: [1, 4, 5],
          c: [
            `const res = await fetch("${origin}/api/bidbox/ai", {`,
            '  method: "POST",',
            '  headers: { "Content-Type": "application/json" },',
            `  body: JSON.stringify(${prettyPayload.split("\n").join("\n  ")}),`,
            "});",
            "",
            "const data = await res.json();",
            "// Quote verification ensures every extracted rule exists verbatim on page 1",
            "console.log(res.status, data);",
          ],
        },
        "health.ts": {
          hl: [1, 2],
          c: [
            `const res = await fetch("${origin}/api/health");`,
            "const health = await res.json();",
            "console.log(health.service, health.aiConfigured, health.sandboxMode);",
          ],
        },
      } as Record<string, QuickstartFile>,
    },
    Python: {
      files: {
        "review.py": {
          hl: [5, 7, 10],
          c: [
            "import json, urllib.request",
            "",
            `url = "${origin}/api/bidbox/ai"`,
            `payload = json.dumps(${compactPayload}).encode("utf-8")`,
            'req = urllib.request.Request(url, data=payload, headers={"Content-Type": "application/json"})',
            "",
            "with urllib.request.urlopen(req) as resp:",
            '    data = json.loads(resp.read().decode("utf-8"))',
            "",
            "print(data)",
          ],
        },
        ".env.local": {
          hl: [1, 2, 3],
          c: [
            "# Leave unset to run deterministic Sandbox mode without external keys",
            'GEMINI_API_KEY="$GEMINI_API_KEY"',
            'BIDBOX_API_URL="$BIDBOX_API_URL"',
          ],
        },
      } as Record<string, QuickstartFile>,
    },
    MCP: {
      files: {
        "mcp_plan.json": {
          hl: [4, 5, 6],
          c: [
            "{",
            '  "mcpServers": {',
            '    "bidbox-planned": {',
            '      "status": "planned",',
            '      "tools": ["list_cases", "verify_audit_log", "evaluate_case"],',
            `      "restBridge": "${origin}/api/bidbox/ai"`,
            "    }",
            "  }",
            "}",
          ],
        },
      } as Record<string, QuickstartFile>,
    },
  };
}

const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function parseCssColor(rootEl: HTMLElement | null, name: string): [number, number, number] {
  if (!rootEl) return [79, 93, 224];
  const v = getComputedStyle(rootEl).getPropertyValue(name).trim();
  const m6 = /^#([0-9a-f]{6})$/i.exec(v);
  if (m6) {
    return [
      parseInt(m6[1].slice(0, 2), 16),
      parseInt(m6[1].slice(2, 4), 16),
      parseInt(m6[1].slice(4, 6), 16),
    ];
  }
  const m3 = /^#([0-9a-f]{3})$/i.exec(v);
  if (m3) {
    return [
      parseInt(m3[1][0] + m3[1][0], 16),
      parseInt(m3[1][1] + m3[1][1], 16),
      parseInt(m3[1][2] + m3[1][2], 16),
    ];
  }
  const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(v);
  if (rgb) {
    return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  }
  return name === "--ac2" ? [26, 26, 36] : [79, 93, 224];
}

function renderCodeLine(line: string) {
  const tokenRegex =
    /("[^"]*"|'[^']*')|(\/\/.*|#.*)$|\b(import|from|const|export|default|await|async|def|print|curl|new|return|true|false)\b/g;
  const parts: Array<{ key: number; cls?: string; text: string }> = [];
  let lastIdx = 0;
  let k = 0;
  let match: RegExpExecArray | null;
  while ((match = tokenRegex.exec(line)) !== null) {
    if (match.index > lastIdx) {
      parts.push({ key: k++, text: line.slice(lastIdx, match.index) });
    }
    if (match[1]) {
      parts.push({ key: k++, cls: "s", text: match[1] });
    } else if (match[2]) {
      parts.push({ key: k++, cls: "c", text: match[2] });
    } else if (match[3]) {
      parts.push({ key: k++, cls: "k", text: match[3] });
    }
    lastIdx = tokenRegex.lastIndex;
  }
  if (lastIdx < line.length) {
    parts.push({ key: k++, text: line.slice(lastIdx) });
  }
  return parts.map((part) =>
    part.cls ? (
      <span key={part.key} className={part.cls}>
        {part.text}
      </span>
    ) : (
      part.text
    ),
  );
}

function buildCommitteeBriefPrompt(origin: string): string {
  return [
    "# BidBox — Public Procurement Review Assistant",
    "",
    "> Prepares a cited review file for human procurement committees. Never awards contracts, never ranks bidders, never uses accusatory language.",
    `> Base URL: ${origin}`,
    `> Full llms.txt: ${origin}/llms.txt`,
    "",
    "## Hard Safeguards",
    "1. Evidence or nothing: every finding shows document, page, and verified verbatim quote.",
    "2. Zero AI arithmetic or date logic: qty × unitPrice, totals, expiry vs deadline, and Median/MAD run in deterministic TypeScript.",
    "3. Strict 4 statuses only: Met, Not met, Missing, Unclear.",
    "4. Three named-person gates: (a) lock requirements, (b) approve clarifications, (c) finalise report.",
    "5. Tamper-evident SHA-256 hash chain across all events.",
    "",
    "## Routes",
    `- ${origin}/app/cases — Tender & post-award case list`,
    `- ${origin}/app/cases/case-et-med-2026-041 — Sample Ethiopia Medicine Tender`,
    `- ${origin}/app/audit — SHA-256 hash-chained log & tamper verification`,
    `- ${origin}/app/integrations — Live/Sandbox map, AI key config, and embed panel`,
    `- ${origin}/embed/review — Embeddable procurement review panel`,
  ].join("\n");
}

interface QuickstartCheckResult {
  status: number;
  ok: boolean;
  summary: string;
  raw: unknown;
}

export function LandingPage() {
  const router = useRouter();
  const rootRef = useRef<HTMLDivElement>(null);
  const heroCanvasRef = useRef<HTMLCanvasElement>(null);
  const ctaCanvasRef = useRef<HTMLCanvasElement>(null);
  const wmCanvasRef = useRef<HTMLCanvasElement>(null);

  const [theme, setTheme] = useState<ThemeMode>("light");
  const [origin, setOrigin] = useState("http://127.0.0.1:3000");
  const [mobMenuOpen, setMobMenuOpen] = useState(false);
  const [mobSubmenu, setMobSubmenu] = useState<NavMenuKey | null>("product");
  const [openNavMenu, setOpenNavMenu] = useState<NavMenuKey | null>(null);
  const navItemsRef = useRef<HTMLDivElement>(null);
  const productTriggerRef = useRef<HTMLAnchorElement>(null);
  const devTriggerRef = useRef<HTMLAnchorElement>(null);
  const megaPanelRef = useRef<HTMLDivElement>(null);
  const closeMenuTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [heroTab, setHeroTab] = useState<HeroCmdKey>("health");
  const [setupTab, setSetupTab] = useState<SetupCmdKey>("health");
  const [toastMsg, setToastMsg] = useState("Copied");
  const [toastOn, setToastOn] = useState(false);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [morphPortal, setMorphPortal] = useState<{
    top: number;
    right: number;
    bottom: number;
    left: number;
    expanded: boolean;
  } | null>(null);
  const morphTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [countryIdx, setCountryIdx] = useState(0);
  const [guardrailHoverIdx, setGuardrailHoverIdx] = useState(0);
  const [activeTab, setActiveTab] = useState("f1");
  const [activeGateIdx, setActiveGateIdx] = useState(0);

  const [lang, setLang] = useState<LangKey>("cURL");
  const [selectedFile, setSelectedFile] = useState<string>("health.sh");
  const [qsCheckKey, setQsCheckKey] = useState<string>("health");
  const [qsSampleText, setQsSampleText] = useState<string>(
    "Section 3.2: Bidders must hold a valid EFDA Certificate of Competence and GMP certificate valid beyond 2026-06-15.",
  );
  const [qsRunning, setQsRunning] = useState(false);
  const [qsRespView, setQsRespView] = useState<"parsed" | "json">("parsed");
  const [qsResult, setQsResult] = useState<QuickstartCheckResult | null>(null);

  const [decideWord, setDecideWord] = useState("decide.");
  const [decideHot, setDecideHot] = useState(false);
  const decideBusyRef = useRef(false);

  // Terminal animations state
  const term1ElRef = useRef<HTMLDivElement>(null);
  const term2ElRef = useRef<HTMLDivElement>(null);
  const [term1CmdLen, setTerm1CmdLen] = useState<number>(40);
  const [term1Stage, setTerm1Stage] = useState<number>(6);
  const [term1Typing, setTerm1Typing] = useState(false);

  const [term2CmdLen, setTerm2CmdLen] = useState<number>(28);
  const [term2Stage, setTerm2Stage] = useState<number>(5);
  const [term2Typing, setTerm2Typing] = useState(false);

  const say = useCallback((msg: string) => {
    setToastMsg(msg);
    setToastOn(true);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastOn(false), 1600);
  }, []);

  const copyText = useCallback(
    async (text: string) => {
      const copied = await copyToClipboard(text);
      say(copied ? "Copied" : "Select and copy manually");
    },
    [say],
  );

  // Read origin & saved theme on mount — default strictly light
  useEffect(() => {
    if (typeof window !== "undefined" && window.location?.origin) {
      setOrigin(window.location.origin);
    }
    try {
      const saved = localStorage.getItem("bb-theme");
      if (saved === "light" || saved === "dark") {
        setTheme(saved);
      }
    } catch {
      // ignore
    }
  }, []);

  const toggleTheme = useCallback(() => {
    const next: ThemeMode = theme === "dark" ? "light" : "dark";
    setTheme(next);
    try {
      localStorage.setItem("bb-theme", next);
    } catch {
      // ignore
    }
  }, [theme]);

  // Global Cmd+K / Ctrl+K shortcut -> /app/cases, dropdown dismissal & prefetch /app
  useEffect(() => {
    router.prefetch("/app");
    router.prefetch("/app/cases");
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        router.push("/app/cases");
      } else if (e.key === "Escape" && openNavMenu) {
        const prev = openNavMenu;
        setOpenNavMenu(null);
        requestAnimationFrame(() => {
          if (prev === "product") productTriggerRef.current?.focus();
          else devTriggerRef.current?.focus();
        });
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      if (!openNavMenu) return;
      const target = e.target as Node | null;
      if (navItemsRef.current && target && !navItemsRef.current.contains(target)) {
        setOpenNavMenu(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
      if (morphTimerRef.current) clearTimeout(morphTimerRef.current);
      if (closeMenuTimerRef.current) clearTimeout(closeMenuTimerRef.current);
    };
  }, [router, openNavMenu]);

  const cancelCloseNavMenu = useCallback(() => {
    if (closeMenuTimerRef.current) {
      clearTimeout(closeMenuTimerRef.current);
      closeMenuTimerRef.current = null;
    }
  }, []);

  const openDropdownMenu = useCallback(
    (menu: NavMenuKey) => {
      cancelCloseNavMenu();
      setOpenNavMenu(menu);
    },
    [cancelCloseNavMenu],
  );

  const scheduleCloseNavMenu = useCallback(() => {
    cancelCloseNavMenu();
    closeMenuTimerRef.current = setTimeout(() => {
      setOpenNavMenu(null);
    }, 150);
  }, [cancelCloseNavMenu]);

  const handleNavTriggerKeyDown = useCallback(
    (menu: NavMenuKey, e: React.KeyboardEvent<HTMLAnchorElement>) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        openDropdownMenu(menu);
        requestAnimationFrame(() => {
          const firstLink = megaPanelRef.current?.querySelector<HTMLAnchorElement>("a[href]");
          firstLink?.focus();
        });
      } else if (e.key === "ArrowRight") {
        if (menu === "product" && openNavMenu === "product") {
          setOpenNavMenu("governance");
          devTriggerRef.current?.focus();
        }
      } else if (e.key === "ArrowLeft") {
        if (menu === "governance" && openNavMenu === "governance") {
          setOpenNavMenu("product");
          productTriggerRef.current?.focus();
        }
      }
    },
    [openDropdownMenu, openNavMenu],
  );

  const handleMegaPanelKeyDown = useCallback(
    (menu: NavMenuKey, e: React.KeyboardEvent<HTMLDivElement>) => {
      const links = Array.from(
        megaPanelRef.current?.querySelectorAll<HTMLAnchorElement>("a[href]") ?? [],
      );
      if (links.length === 0) return;
      const idx = links.indexOf(document.activeElement as HTMLAnchorElement);
      if (e.key === "ArrowDown") {
        e.preventDefault();
        links[(idx + 1 + links.length) % links.length]?.focus();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        links[(idx - 1 + links.length) % links.length]?.focus();
      } else if (e.key === "Home") {
        e.preventDefault();
        links[0]?.focus();
      } else if (e.key === "End") {
        e.preventDefault();
        links[links.length - 1]?.focus();
      } else if (e.key === "Escape") {
        e.preventDefault();
        setOpenNavMenu(null);
        if (menu === "product") productTriggerRef.current?.focus();
        else devTriggerRef.current?.focus();
      }
    },
    [],
  );

  const handleLaunchMorph = useCallback(
    (e: React.MouseEvent<HTMLAnchorElement>, targetHref = "/app") => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
        return;
      }
      const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
      if (reduce || morphPortal) {
        return;
      }
      e.preventDefault();
      setMobMenuOpen(false);
      const rect = e.currentTarget.getBoundingClientRect();
      setMorphPortal({
        top: Math.max(0, rect.top),
        right: Math.max(0, window.innerWidth - rect.right),
        bottom: Math.max(0, window.innerHeight - rect.bottom),
        left: Math.max(0, rect.left),
        expanded: false,
      });
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setMorphPortal((prev) => (prev ? { ...prev, expanded: true } : prev));
        });
      });
      try {
        sessionStorage.setItem("pl-morph-enter", "1");
      } catch {
        // ignore
      }
      morphTimerRef.current = setTimeout(() => {
        router.push(targetHref);
      }, 340);
    },
    [morphPortal, router],
  );

  // Dither canvas setup for Hero (#hd) and CTA (#cd)
  useEffect(() => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
    const cleanups: Array<() => void> = [];

    function setupDither(
      cv: HTMLCanvasElement | null,
      cell: number,
      field: (u: number, v: number, t: number, a: number) => number,
      alpha: number,
    ) {
      if (!cv) return;
      const ctx = cv.getContext("2d");
      if (!ctx) return;

      let cols = 1;
      let rows = 1;
      let img: ImageData | null = null;
      const col = parseCssColor(rootRef.current, "--ac");
      let vis = true;
      const t0 = performance.now();
      let raf = 0;

      const size = () => {
        const r = cv.getBoundingClientRect();
        cols = Math.max(1, Math.ceil(r.width / cell));
        rows = Math.max(1, Math.ceil(r.height / cell));
        cv.width = cols;
        cv.height = rows;
        img = ctx.createImageData(cols, rows);
      };

      const frame = (now: number) => {
        if (!img) return;
        const t = reduce ? 4 : (now - t0) / 1000;
        const d = img.data;
        const aspect = cols / rows;
        for (let y = 0; y < rows; y++) {
          for (let x = 0; x < cols; x++) {
            const v = field(x / cols, y / rows, t, aspect);
            const th = (BAY[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
            const i = (y * cols + x) * 4;
            if (v > th) {
              d[i] = col[0];
              d[i + 1] = col[1];
              d[i + 2] = col[2];
              d[i + 3] = alpha;
            } else {
              d[i + 3] = 0;
            }
          }
        }
        ctx.putImageData(img, 0, 0);
      };

      const loop = (now: number) => {
        if (vis) frame(now);
        raf = requestAnimationFrame(loop);
      };

      size();
      frame(performance.now());
      if (!reduce) raf = requestAnimationFrame(loop);

      const io = new IntersectionObserver((es) => {
        vis = es[0]?.isIntersecting ?? true;
      });
      io.observe(cv);

      const onResize = () => {
        size();
        frame(performance.now());
      };
      window.addEventListener("resize", onResize);

      cleanups.push(() => {
        if (raf) cancelAnimationFrame(raf);
        io.disconnect();
        window.removeEventListener("resize", onResize);
      });
    }

    setupDither(
      heroCanvasRef.current,
      5,
      (u, v, t, a) => {
        const x = u * a * 7;
        const y = v * 7;
        let w = Math.sin(x * 1.15 + t * 0.55 + Math.sin(y * 1.2 - t * 0.35) * 1.7) + 0.7 * Math.sin(y * 1.9 - t * 0.45 + x * 0.5);
        w = (w + 1.7) / 3.4;
        const side = smoothstep(0.38, 1, Math.abs(u - 0.5) * 2);
        const top = Math.pow(1 - v, 2.2);
        const m = Math.min(1, side * 0.9 + top * 0.14) * smoothstep(1, 0.1, v);
        return w * m * 0.85;
      },
      105,
    );

    setupDither(
      ctaCanvasRef.current,
      5,
      (u, v, t, a) => {
        const x = u * a * 6;
        const y = v * 5;
        const w = (Math.sin(x * 1.4 - t * 0.6 + Math.sin(y * 2 + t * 0.4) * 1.4) + 1) / 2;
        const m = Math.pow(v, 1.6) * (0.55 + 0.45 * smoothstep(0, 0.5, Math.abs(u - 0.5) * 2 + 0.15));
        return w * m * 0.95;
      },
      115,
    );

    return () => {
      cleanups.forEach((fn) => fn());
    };
  }, [theme]);

  // Footer wordmark dithered canvas (#wm) drawing BIDBOX
  const drawWordmark = useCallback(() => {
    try {
      const cv = wmCanvasRef.current;
      if (!cv) return;
      const COLS = 212;
      const ROWS = 36;
      const off = document.createElement("canvas");
      off.width = COLS;
      off.height = ROWS;
      const o = off.getContext("2d", { willReadFrequently: true });
      if (!o) return;
      o.clearRect(0, 0, COLS, ROWS);

      const txt = "BIDBOX";
      let fs = ROWS / 0.72;
      let widths: number[] = [];
      let totalW = 0;
      for (let attempt = 0; attempt < 8; attempt++) {
        o.font = `600 ${fs}px "Geist", "Inter", "Helvetica Neue", Arial, sans-serif`;
        widths = Array.from(txt).map((ch) => o.measureText(ch).width);
        totalW = widths.reduce((sum, w) => sum + w, 0);
        if (totalW <= COLS - 16) break;
        fs *= 0.93;
      }

      o.textBaseline = "alphabetic";
      o.fillStyle = "#000";
      const ls = (COLS - totalW) / (txt.length - 1);
      let xCursor = 0;
      for (let i = 0; i < txt.length; i++) {
        o.fillText(txt[i], xCursor, ROWS - 1);
        xCursor += (widths[i] ?? 0) + ls;
      }

      const src = o.getImageData(0, 0, COLS, ROWS).data;
      cv.width = COLS;
      cv.height = ROWS;
      const c = cv.getContext("2d");
      if (!c) return;
      const img = c.createImageData(COLS, ROWS);
      const d = img.data;
      const c1 = parseCssColor(rootRef.current, "--ac");
      const c2 = parseCssColor(rootRef.current, "--ac2");
      for (let y = 0; y < ROWS; y++) {
        const t = y / (ROWS - 1);
        const dens = t < 0.12 ? 1 : t < 0.58 ? 0.75 : 0.5;
        for (let x = 0; x < COLS; x++) {
          const i = (y * COLS + x) * 4;
          if (src[i + 3] < 90) continue;
          const th = [0, 0.5, 0.75, 0.25][(y & 1) * 2 + (x & 1)];
          if (th < dens || dens >= 1) {
            d[i] = c1[0] + (c2[0] - c1[0]) * t;
            d[i + 1] = c1[1] + (c2[1] - c1[1]) * t;
            d[i + 2] = c1[2] + (c2[2] - c1[2]) * t;
            d[i + 3] = 255;
          }
        }
      }
      c.putImageData(img, 0, 0);
    } catch {
      // ignore if canvas context unavailable
    }
  }, []);

  useEffect(() => {
    let active = true;
    const paint = () => {
      if (active) drawWordmark();
    };
    paint();
    const raf = requestAnimationFrame(paint);
    const t1 = setTimeout(paint, 120);
    const t2 = setTimeout(paint, 500);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(paint);
    }
    let io: IntersectionObserver | null = null;
    if (wmCanvasRef.current && typeof IntersectionObserver !== "undefined") {
      io = new IntersectionObserver(
        (entries) => {
          if (entries[0]?.isIntersecting) paint();
        },
        { threshold: 0.05 },
      );
      io.observe(wmCanvasRef.current);
    }
    return () => {
      active = false;
      cancelAnimationFrame(raf);
      clearTimeout(t1);
      clearTimeout(t2);
      io?.disconnect();
    };
  }, [drawWordmark, theme]);

  // "decide." word scramble
  const triggerScramble = useCallback(() => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
    if (decideBusyRef.current || reduce) return;
    decideBusyRef.current = true;
    const finalWord = "decide.";
    const chars = "01✓§▯◇+*/<>";
    const steps = finalWord.length * 3;
    let n = 0;

    const tick = () => {
      let out = "";
      for (let i = 0; i < finalWord.length; i++) {
        out += i < n / 3 ? finalWord[i] : chars[Math.floor(Math.random() * chars.length)];
      }
      setDecideWord(out);
      n++;
      if (n <= steps) {
        setTimeout(tick, 38);
      } else {
        setDecideWord(finalWord);
        decideBusyRef.current = false;
        setDecideHot(false);
        requestAnimationFrame(() => setDecideHot(true));
      }
    };
    tick();
  }, []);

  useEffect(() => {
    const t0 = setTimeout(triggerScramble, 500);
    const iv = setInterval(triggerScramble, 7000);
    return () => {
      clearTimeout(t0);
      clearInterval(iv);
    };
  }, [triggerScramble]);

  // Terminal typers (#term1 deterministic math check, #term2 health/sandbox)
  useEffect(() => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
    if (reduce) {
      setTerm1CmdLen(40);
      setTerm1Stage(6);
      setTerm1Typing(false);
      setTerm2CmdLen(28);
      setTerm2Stage(5);
      setTerm2Typing(false);
      return;
    }

    const timers: Array<ReturnType<typeof setTimeout>> = [];
    let term1Started = false;
    let term2Started = false;
    let alive = true;

    const runTerm1 = () => {
      const cmd = "bidbox check --math --mad MOH-ET-2026-041";
      setTerm1CmdLen(0);
      setTerm1Stage(0);
      setTerm1Typing(true);
      let n = 0;
      const typeChar = () => {
        if (!alive) return;
        n++;
        setTerm1CmdLen(n);
        if (n < cmd.length) {
          timers.push(setTimeout(typeChar, 24));
        } else {
          setTerm1Typing(false);
          timers.push(
            setTimeout(() => {
              let s = 1;
              const advance = () => {
                if (!alive) return;
                setTerm1Stage(s);
                s++;
                if (s <= 6) {
                  timers.push(setTimeout(advance, s === 2 ? 90 : s === 6 ? 80 : 120));
                }
              };
              advance();
            }, 220),
          );
        }
      };
      typeChar();
    };

    const runTerm2 = () => {
      const cmd = "curl -sS /api/health";
      setTerm2CmdLen(0);
      setTerm2Stage(0);
      setTerm2Typing(true);
      let n = 0;
      const typeChar = () => {
        if (!alive) return;
        n++;
        setTerm2CmdLen(n);
        if (n < cmd.length) {
          timers.push(setTimeout(typeChar, 28));
        } else {
          setTerm2Typing(false);
          timers.push(
            setTimeout(() => {
              let s = 1;
              const advance = () => {
                if (!alive) return;
                setTerm2Stage(s);
                s++;
                if (s <= 5) {
                  timers.push(setTimeout(advance, s === 5 ? 200 : 380));
                } else {
                  timers.push(setTimeout(runTerm2, 3400));
                }
              };
              advance();
            }, 240),
          );
        }
      };
      typeChar();
    };

    const io1 = new IntersectionObserver(
      (es) => {
        if (es[0]?.isIntersecting && !term1Started) {
          term1Started = true;
          runTerm1();
          io1.disconnect();
        }
      },
      { threshold: 0.3 },
    );
    if (term1ElRef.current) io1.observe(term1ElRef.current);

    const io2 = new IntersectionObserver(
      (es) => {
        if (es[0]?.isIntersecting && !term2Started) {
          term2Started = true;
          runTerm2();
          io2.disconnect();
        }
      },
      { threshold: 0.3 },
    );
    if (term2ElRef.current) io2.observe(term2ElRef.current);

    return () => {
      alive = false;
      timers.forEach(clearTimeout);
      io1.disconnect();
      io2.disconnect();
    };
  }, []);

  // Sticky feature tabs active highlight via IntersectionObserver
  useEffect(() => {
    const cards = Array.from(document.querySelectorAll<HTMLElement>(".pl-landing .fc"));
    if (cards.length === 0) return;
    const io = new IntersectionObserver(
      (es) => {
        es.forEach((e) => {
          if (e.isIntersecting && e.target.id) {
            setActiveTab(e.target.id);
          }
        });
      },
      { rootMargin: "-30% 0px -55% 0px" },
    );
    cards.forEach((c) => io.observe(c));
    return () => io.disconnect();
  }, []);

  const auditBars = useMemo(
    () =>
      Array.from({ length: 28 }, (_, i) => ({
        dim: i > 23,
        height: `${44 + Math.round(52 * Math.abs(Math.sin(i * 1.15 + 1.8)))}%`,
      })),
    [],
  );

  const selectedCheck = useMemo(
    () => QUICKSTART_CHECKS.find((c) => c.key === qsCheckKey) ?? QUICKSTART_CHECKS[0],
    [qsCheckKey],
  );

  const qsData = useMemo(
    () => buildQuickstartData(origin, qsSampleText),
    [origin, qsSampleText],
  );

  const langFiles = Object.keys(qsData[lang].files);
  const currentFileName = langFiles.includes(selectedFile) ? selectedFile : langFiles[0];
  const currentFileData = qsData[lang].files[currentFileName];

  const themeIcon =
    theme === "dark" ? (
      <svg viewBox="0 0 16 16" strokeWidth="1.3" strokeLinecap="round">
        <circle cx="8" cy="8" r="3" />
        <path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1" />
      </svg>
    ) : (
      <svg viewBox="0 0 16 16" strokeWidth="1.3" strokeLinejoin="round">
        <path d="M13.5 9.5A5.5 5.5 0 0 1 6.5 2.5a5.5 5.5 0 1 0 7 7z" />
      </svg>
    );

  const themeTitle = theme === "dark" ? "Switch to light mode" : "Switch to dark mode";
  const heroCmdText = useMemo(() => getHeroCmd(heroTab, origin), [heroTab, origin]);
  const setupCmdText = useMemo(() => getSetupCmd(setupTab, origin), [setupTab, origin]);

  const runQuickstartCheck = useCallback(async () => {
    setQsRunning(true);
    try {
      const safeSample =
        qsSampleText.trim() ||
        "Section 3.2: Bidders must hold a valid EFDA Certificate of Competence and GMP certificate valid beyond 2026-06-15.";
      const response =
        selectedCheck.method === "GET"
          ? await fetch(selectedCheck.endpoint, { cache: "no-store" })
          : await fetch(selectedCheck.endpoint, {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({
                task: "extract_requirements",
                tenderDocument: {
                  id: "doc_qs_1",
                  role: "tender",
                  filename: "moh-et-2026-041.txt",
                  mimeType: "text/plain",
                  uploadedAt: "2026-06-01T00:00:00Z",
                  redactedCount: 0,
                  redactionSummary: { emails: 0, phones: 0, ids: 0, names: 0 },
                  pages: [
                    {
                      pageNumber: 1,
                      text: safeSample,
                      readability: "Readable",
                      charCount: safeSample.length,
                    },
                  ],
                },
              }),
            });

      const payload = (await response.json().catch(() => null)) as Record<string, unknown> | null;
      if (response.ok && payload) {
        setQsResult({
          status: response.status,
          ok: true,
          summary:
            selectedCheck.method === "GET"
              ? `Service: ${String(payload.service ?? "bidbox-web")} · Mode: ${payload.geminiConfigured ? "Live Gemini AI + Deterministic Core" : "Sandbox Deterministic Core (GEMINI_API_KEY unset)"}`
              : `Extracted ${Array.isArray(payload.requirements) ? payload.requirements.length : 0} tender requirement(s) verified verbatim on page 1.`,
          raw: payload,
        });
      } else {
        setQsResult({
          status: response.status,
          ok: false,
          summary:
            payload && typeof payload.error === "string"
              ? payload.error
              : `HTTP ${response.status} — deterministic engine remains available in /app/cases`,
          raw: payload ?? { error: `HTTP ${response.status}` },
        });
      }
    } catch (err) {
      setQsResult({
        status: 0,
        ok: false,
        summary: err instanceof Error ? err.message : "Network error",
        raw: { error: err instanceof Error ? err.message : String(err) },
      });
    } finally {
      setQsRunning(false);
    }
  }, [qsSampleText, selectedCheck.endpoint, selectedCheck.method]);

  const scrollToQuickstart = useCallback(
    (e?: React.MouseEvent<HTMLElement>, autoRun = false) => {
      if (e) e.preventDefault();
      const el = document.getElementById("quickstart");
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
        if (typeof window !== "undefined" && window.history?.replaceState) {
          window.history.replaceState(null, "", "#quickstart");
        }
      }
      if (autoRun) {
        void runQuickstartCheck();
      }
    },
    [runQuickstartCheck],
  );

  return (
    <div className="pl-landing" ref={rootRef} data-pl-theme={theme}>
      {/* SVG sprite definitions */}
      <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
        <defs>
          <symbol id="i-arrow" viewBox="0 0 16 16" fill="none" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 8h10M9 4l4 4-4 4" />
          </symbol>
          <symbol id="i-ext" viewBox="0 0 12 12" fill="none" strokeWidth="1.2" strokeLinecap="round">
            <path d="M3.5 8.5l5-5M4 3.5h4.5V8" />
          </symbol>
          <symbol id="i-copy" viewBox="0 0 16 16" fill="none" strokeWidth="1.3" strokeLinejoin="round">
            <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" />
            <path d="M10.5 5.5V3.5a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2" />
          </symbol>
          <symbol id="i-search" viewBox="0 0 16 16" fill="none" strokeWidth="1.3" strokeLinecap="round">
            <circle cx="7" cy="7" r="4.5" />
            <path d="M10.5 10.5L14 14" />
          </symbol>
          <symbol id="i-book" viewBox="0 0 16 16" fill="none" strokeWidth="1.2" strokeLinejoin="round">
            <path d="M2 3.5C2 3 2.5 2.5 3 2.5h3.5A1.5 1.5 0 0 1 8 4v9.5a1 1 0 0 0-1-1H3c-.5 0-1-.5-1-1zM14 3.5c0-.5-.5-1-1-1H9.5A1.5 1.5 0 0 0 8 4v9.5a1 1 0 0 1 1-1h4c.5 0 1-.5 1-1z" />
          </symbol>
          <symbol id="i-flow" viewBox="0 0 16 16" fill="none" strokeWidth="1.2" strokeLinejoin="round">
            <rect x="1.5" y="2" width="4" height="4" rx=".8" />
            <rect x="10.5" y="1.5" width="4" height="4" rx=".8" />
            <rect x="10.5" y="10.5" width="4" height="4" rx=".8" />
            <path d="M5.5 4h2.5v8h2.5M8 4h2.5" />
          </symbol>
          <symbol id="i-coin" viewBox="0 0 16 16" fill="none" strokeWidth="1.2">
            <circle cx="8" cy="8" r="6" />
            <path d="M8 4.5v7M5.5 8h5" strokeLinecap="round" />
          </symbol>
          <symbol id="i-plug" viewBox="0 0 16 16" fill="none" strokeWidth="1.2" strokeLinecap="round">
            <path d="M5.5 2v3M10.5 2v3M4 5h8v2.5a4 4 0 0 1-8 0zM8 11.5V14" />
          </symbol>
          <symbol id="i-term" viewBox="0 0 16 16" fill="none" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 4.5l3.5 3.5L3 11.5M8 12h5" />
          </symbol>
          <symbol id="i-check" viewBox="0 0 16 16" fill="none" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3.5 8.5l3 3 6-7" />
          </symbol>
          <symbol id="i-warn" viewBox="0 0 16 16" fill="none" strokeWidth="1.3" strokeLinejoin="round" strokeLinecap="round">
            <path d="M8 2.2l6.2 11H1.8zM8 6.5v3M8 11.5v.01" />
          </symbol>
          <symbol id="i-lock" viewBox="0 0 12 12" fill="none" strokeWidth="1.1">
            <rect x="2.5" y="5.5" width="7" height="5" rx="1" />
            <path d="M4 5.5V4a2 2 0 0 1 4 0v1.5" />
          </symbol>
          <symbol id="i-panel" viewBox="0 0 16 16" fill="none" strokeWidth="1.2">
            <rect x="2" y="3" width="12" height="10" rx="1.5" />
            <path d="M6.5 3v10" />
          </symbol>
          <symbol id="i-spark" viewBox="0 0 16 16" fill="none" strokeWidth="1.2" strokeLinejoin="round">
            <path d="M8 1.8l1.4 3.9 3.9 1.4-3.9 1.4L8 12.4 6.6 8.5 2.7 7.1l3.9-1.4z" />
          </symbol>
          <symbol id="i-chev" viewBox="0 0 16 16" fill="none" strokeWidth="1.4" strokeLinecap="round">
            <path d="M4 6l4 4 4-4" />
          </symbol>
          <symbol id="i-grid" viewBox="0 0 16 16" fill="none" strokeWidth="1.2">
            <rect x="2" y="2" width="5" height="5" rx="1" />
            <rect x="9" y="2" width="5" height="5" rx="1" />
            <rect x="2" y="9" width="5" height="5" rx="1" />
            <rect x="9" y="9" width="5" height="5" rx="1" />
          </symbol>
          <symbol id="logo" viewBox="0 0 26 26" fill="none">
            <rect x="1" y="1" width="24" height="24" stroke="currentColor" strokeWidth="1.5" />
            <rect x="6" y="6" width="14" height="14" stroke="currentColor" strokeWidth="1.35" />
            <path d="M9.5 13.2 12 15.6 16.8 10.4" stroke="#4f5de0" strokeWidth="1.8" strokeLinecap="square" />
          </symbol>
        </defs>
      </svg>

      <div className="wrap">
        <div className="banner">
          <span className="tag">SANDBOX</span>
          <b>Public Procurement Assistant</b>
          <span>Evidence or nothing · Zero AI math · Human committees decide</span>
        </div>

        <header className="nav">
          <Link className="logo" href="/">
            <svg className="mark">
              <use href="#logo" />
            </svg>
            <span className="slash">/</span>
            <span>
              bidbox<span>/review-desk</span>
            </span>
          </Link>
          <div
            className="items"
            ref={navItemsRef}
            onMouseLeave={scheduleCloseNavMenu}
            onMouseEnter={cancelCloseNavMenu}
          >
            <div className="nav-dd" onMouseEnter={() => openDropdownMenu("product")}>
              <Link
                ref={productTriggerRef}
                href="/app/cases"
                prefetch={false}
                className="nav-dd-trigger"
                aria-expanded={openNavMenu === "product"}
                aria-haspopup="true"
                aria-controls="nav-mega-product"
                onFocus={() => openDropdownMenu("product")}
                onClick={() => setOpenNavMenu(null)}
                onKeyDown={(e) => handleNavTriggerKeyDown("product", e)}
              >
                <i>01 /</i>
                <svg fill="none">
                  <use href="#i-flow" />
                </svg>
                Cases
                <ChevronDown className="nav-dd-chev" aria-hidden="true" />
              </Link>
            </div>

            <Link href="/how-it-works" onMouseEnter={() => setOpenNavMenu(null)}>
              <i>02 /</i>
              <svg fill="none">
                <use href="#i-book" />
              </svg>
              How it works
            </Link>

            <div className="nav-dd" onMouseEnter={() => openDropdownMenu("governance")}>
              <Link
                ref={devTriggerRef}
                href="/docs"
                className="nav-dd-trigger"
                aria-expanded={openNavMenu === "governance"}
                aria-haspopup="true"
                aria-controls="nav-mega-governance"
                onFocus={() => openDropdownMenu("governance")}
                onClick={() => setOpenNavMenu(null)}
                onKeyDown={(e) => handleNavTriggerKeyDown("governance", e)}
              >
                <i>03 /</i>
                <svg fill="none">
                  <use href="#i-term" />
                </svg>
                Governance
                <ChevronDown className="nav-dd-chev" aria-hidden="true" />
              </Link>
            </div>

            <Link href="/docs" onMouseEnter={() => setOpenNavMenu(null)}>
              <i>04 /</i>
              <svg fill="none">
                <use href="#i-plug" />
              </svg>
              Docs
            </Link>

            {openNavMenu === "product" ? (
              <div
                id="nav-mega-product"
                ref={megaPanelRef}
                className="nav-mega"
                role="region"
                aria-label="Review workspace navigation"
                onMouseEnter={cancelCloseNavMenu}
                onKeyDown={(e) => handleMegaPanelKeyDown("product", e)}
              >
                <div className="nav-mega-col">
                  <div className="nav-mega-label">
                    <span>Committee Workspace</span>
                    <span>4 Views</span>
                  </div>
                  <div className="nav-mega-grid">
                    {PRODUCT_MENU_ITEMS.map((item) => (
                      <Link
                        key={item.href}
                        href={item.href}
                        prefetch={item.prefetch}
                        className="nav-mega-item"
                        onClick={() => setOpenNavMenu(null)}
                      >
                        <span className="nav-mega-icon" aria-hidden="true">
                          {item.icon}
                        </span>
                        <span className="nav-mega-copy">
                          <span className="nav-mega-title-row">
                            <span className="nav-mega-title">{item.label}</span>
                            <ArrowUpRight size={13} className="nav-mega-arrow" aria-hidden="true" />
                          </span>
                          <span className="nav-mega-desc">{item.description}</span>
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>

                <div className="nav-mega-spotlight">
                  <div className="nav-mega-spot-top">
                    <span className="nav-mega-spot-kicker">Synthetic Sample</span>
                    <div className="nav-mega-spot-title">
                      Ethiopia Medicine Tender (MOH-ET-2026-041)
                    </div>
                    <p className="nav-mega-spot-desc">
                      Inspect 5 submission-ordered bids with verified quotes, expiry checks, arithmetic verification, and 3 human gates.
                    </p>
                  </div>
                  <div className="nav-mega-spot-preview">
                    <div>
                      <b>GATES</b> (a) Criteria · (b) Clarifications · (c) Report
                    </div>
                    <div>
                      <b>LOG</b> SHA-256 hash chain verified
                    </div>
                  </div>
                  <Link
                    href="/app/cases/case-et-med-2026-041"
                    prefetch={false}
                    className="nav-mega-spot-cta"
                    onClick={() => setOpenNavMenu(null)}
                  >
                    <span>Open Sample Case</span>
                    <ArrowRight size={13} aria-hidden="true" />
                  </Link>
                </div>
              </div>
            ) : null}

            {openNavMenu === "governance" ? (
              <div
                id="nav-mega-governance"
                ref={megaPanelRef}
                className="nav-mega is-dev"
                role="region"
                aria-label="Governance and developer navigation"
                onMouseEnter={cancelCloseNavMenu}
                onKeyDown={(e) => handleMegaPanelKeyDown("governance", e)}
              >
                <div className="nav-mega-col">
                  <div className="nav-mega-label">
                    <span>Rules, Glossary &amp; API</span>
                    <span>Docs · Audit · Embed</span>
                  </div>
                  <div className="nav-mega-grid">
                    {GOVERNANCE_MENU_ITEMS.map((item) => (
                      <Link
                        key={item.href}
                        href={item.href}
                        prefetch={item.prefetch}
                        className="nav-mega-item"
                        onClick={() => setOpenNavMenu(null)}
                      >
                        <span className="nav-mega-icon" aria-hidden="true">
                          {item.icon}
                        </span>
                        <span className="nav-mega-copy">
                          <span className="nav-mega-title-row">
                            <span className="nav-mega-title">{item.label}</span>
                            <ArrowUpRight size={13} className="nav-mega-arrow" aria-hidden="true" />
                          </span>
                          <span className="nav-mega-desc">{item.description}</span>
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>

                <div className="nav-mega-spotlight">
                  <div className="nav-mega-spot-top">
                    <span className="nav-mega-spot-kicker">Embeddable Surface</span>
                    <div className="nav-mega-spot-title">Agency Portal Iframe</div>
                    <p className="nav-mega-spot-desc">
                      Embed BidBox&apos;s evidence review panel inside existing e-GP portals with strict read-only status discipline.
                    </p>
                  </div>
                  <div className="nav-mega-spot-preview">
                    <div>
                      <b>EMBED</b> /embed/review
                    </div>
                    <div>Zero AI math · Verbatim quote checks</div>
                  </div>
                  <Link
                    href="/embed/review"
                    prefetch={false}
                    className="nav-mega-spot-cta"
                    onClick={() => setOpenNavMenu(null)}
                  >
                    <span>Preview Embed Panel</span>
                    <ArrowRight size={13} aria-hidden="true" />
                  </Link>
                </div>
              </div>
            ) : null}
          </div>
          <div className="grow" />
          <button
            type="button"
            className="tg"
            data-theme-toggle
            onClick={toggleTheme}
            title={themeTitle}
            aria-label="Toggle light and dark mode"
            suppressHydrationWarning
          >
            {themeIcon}
          </button>
          <Link className="btn o nav-signin" href="/login">
            Sign In
          </Link>
          <Link
            className="btn w nav-cta"
            href="/app"
            prefetch={false}
            onClick={(e) => handleLaunchMorph(e, "/app")}
          >
            Open Review Desk{" "}
            <svg fill="none">
              <use href="#i-arrow" />
            </svg>
          </Link>
          <button
            type="button"
            className="nav-mob-btn"
            onClick={() => setMobMenuOpen((prev) => !prev)}
            aria-expanded={mobMenuOpen}
            aria-label={mobMenuOpen ? "Close menu" : "Open menu"}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
              {mobMenuOpen ? (
                <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />
              ) : (
                <path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11" />
              )}
            </svg>
          </button>
        </header>

        <div className={`mob-drawer${mobMenuOpen ? " open" : ""}`}>
          <button
            type="button"
            className="mob-dd-btn"
            aria-expanded={mobSubmenu === "product"}
            onClick={() => setMobSubmenu((cur) => (cur === "product" ? null : "product"))}
          >
            <span>Cases &amp; Workspace</span>
            <ChevronDown size={14} aria-hidden="true" />
          </button>
          {mobSubmenu === "product" ? (
            <div className="mob-dd-panel">
              {PRODUCT_MENU_ITEMS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={item.prefetch}
                  className="mob-dd-item"
                  onClick={() => setMobMenuOpen(false)}
                >
                  <span className="mob-dd-item-icon" aria-hidden="true">
                    {item.icon}
                  </span>
                  <span>
                    <div className="mob-dd-item-title">{item.label}</div>
                    <div className="mob-dd-item-desc">{item.description}</div>
                  </span>
                </Link>
              ))}
            </div>
          ) : null}

          <Link href="/how-it-works" onClick={() => setMobMenuOpen(false)}>
            How it works
          </Link>

          <button
            type="button"
            className="mob-dd-btn"
            aria-expanded={mobSubmenu === "governance"}
            onClick={() => setMobSubmenu((cur) => (cur === "governance" ? null : "governance"))}
          >
            <span>Governance &amp; Docs</span>
            <ChevronDown size={14} aria-hidden="true" />
          </button>
          {mobSubmenu === "governance" ? (
            <div className="mob-dd-panel">
              {GOVERNANCE_MENU_ITEMS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={item.prefetch}
                  className="mob-dd-item"
                  onClick={() => setMobMenuOpen(false)}
                >
                  <span className="mob-dd-item-icon" aria-hidden="true">
                    {item.icon}
                  </span>
                  <span>
                    <div className="mob-dd-item-title">{item.label}</div>
                    <div className="mob-dd-item-desc">{item.description}</div>
                  </span>
                </Link>
              ))}
            </div>
          ) : null}

          <Link href="/docs" onClick={() => setMobMenuOpen(false)}>
            Documentation
          </Link>
          <div className="mob-drawer-actions">
            <Link className="btn o" href="/login" onClick={() => setMobMenuOpen(false)}>
              Sign In
            </Link>
            <Link
              className="btn w"
              href="/app"
              prefetch={false}
              onClick={(e) => handleLaunchMorph(e, "/app")}
            >
              Open Review Desk
            </Link>
          </div>
        </div>

        <section className="hero" id="top">
          <canvas className="dcv" id="hd" ref={heroCanvasRef} aria-hidden="true" />
          <h1>
            <span className="rb ic" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M7 3h7l5 5v13H7z" />
                <path className="pin" d="M14 3v5h5M10 13h6M10 17h4" />
              </svg>
            </span>
            Cited tender review.
            <br />
            <span className="rb coin" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="8.5" />
                <path d="M9 12.2l2 2 4-4.2" />
              </svg>
            </span>
            People{" "}
            <span className={`sel${decideHot ? " hot" : ""}`} id="solsel" onMouseEnter={triggerScramble}>
              <span className="solw" id="solw">
                {decideWord}
              </span>
            </span>
          </h1>
          <p className="sub">
            BidBox reads procurement documents, checks bids strictly against locked tender rules with verbatim page quotes,
            runs price math in code, and prepares a review file. <b>Never awards a contract.</b>
          </p>
          <div className="ctas">
            <Link
              className="btn w"
              href="/app/cases/case-et-med-2026-041"
              prefetch={false}
              onClick={(e) => handleLaunchMorph(e, "/app/cases/case-et-med-2026-041")}
            >
              Open sample tender{" "}
              <svg fill="none">
                <use href="#i-arrow" />
              </svg>
            </Link>
            <button type="button" className="agent" onClick={() => copyText(buildCommitteeBriefPrompt(origin))}>
              <span className="ic">
                <span>
                  <svg viewBox="0 0 16 16">
                    <use href="#i-book" />
                  </svg>
                </span>
                <span>
                  <svg viewBox="0 0 16 16">
                    <use href="#i-check" />
                  </svg>
                </span>
                <span>
                  <svg viewBox="0 0 16 16">
                    <use href="#i-lock" />
                  </svg>
                </span>
              </span>
              <span className="t">
                Copy committee brief{" "}
                <svg viewBox="0 0 16 16" fill="none">
                  <use href="#i-copy" />
                </svg>
              </span>
            </button>
          </div>
          <div className="install" data-install>
            <div className="pm">
              {(["health", "ai", "embed"] as HeroCmdKey[]).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  className={heroTab === tab ? "on" : ""}
                  onClick={() => setHeroTab(tab)}
                >
                  {HERO_CMD_LABELS[tab]}
                </button>
              ))}
              <button
                type="button"
                className="pm-try"
                onClick={(e) => scrollToQuickstart(e, true)}
              >
                Run check ↓
              </button>
            </div>
            <div className="cmd">
              <span className="s">$</span>
              <span className="c">{heroCmdText}</span>
              <button
                type="button"
                className="cp"
                aria-label="Copy command"
                onClick={() => copyText(heroCmdText)}
              >
                <svg fill="none" viewBox="0 0 16 16">
                  <use href="#i-copy" />
                </svg>
              </button>
            </div>
          </div>
          <div className="stacks">
            <span>
              <svg viewBox="0 0 16 16">
                <use href="#i-check" />
              </svg>
              Evidence or nothing
            </span>
            <span>
              <svg viewBox="0 0 16 16">
                <path d="M4 4h8M4 8h8M4 12h5" strokeLinecap="round" />
              </svg>
              Zero AI math
            </span>
            <span>
              <svg viewBox="0 0 16 16">
                <use href="#i-grid" />
              </svg>
              4 statuses only
            </span>
            <span>
              <svg viewBox="0 0 16 16">
                <use href="#i-lock" />
              </svg>
              3 human gates
            </span>
            <span>
              <svg viewBox="0 0 16 16">
                <use href="#i-flow" />
              </svg>
              SHA-256 log
            </span>
            <span>
              <svg viewBox="0 0 16 16">
                <use href="#i-panel" />
              </svg>
              Company data only
            </span>
          </div>

          <div className="shotwrap" style={{ marginTop: 0 }}>
            <div className="shot">
              <div className="chrome">
                <i />
                <i />
                <i />
                <div className="url">
                  <svg fill="none">
                    <use href="#i-lock" />
                  </svg>
                  /app/cases/case-et-med-2026-041
                </div>
              </div>
              <div className="app">
                <aside className="side">
                  <div className="crumb">
                    <span>CASES &nbsp;/&nbsp; ◫ MOH-ET-2026-041</span>
                    <svg fill="none">
                      <use href="#i-panel" />
                    </svg>
                  </div>
                  <div className="sbox">
                    <svg fill="none">
                      <use href="#i-search" />
                    </svg>
                    Jump to cases
                    <kbd>⌘</kbd>
                    <kbd>K</kbd>
                    <span className="chip" style={{ left: "160px", top: "40px" }}>
                      Sandbox · Synthetic
                    </span>
                  </div>
                  <div className="rel">
                    <b>⌥ Gate (a) · Locked</b>
                    <br />
                    Ethiopia (ETB) public medicine tender. 6 rules from tender document · Deadline 2026-06-15.
                    <div style={{ marginTop: "12px", color: "var(--t1)" }}>▦ Inspect page quotes</div>
                    <div style={{ color: "var(--t1)", marginTop: "4px" }}>∿ Verify math &amp; MAD</div>
                  </div>
                  <nav style={{ marginTop: "6px" }}>
                    <Link href="/app/cases/case-et-med-2026-041" prefetch={false} className="on">
                      <svg fill="none">
                        <use href="#i-book" />
                      </svg>
                      Evidence matrix
                    </Link>
                    <Link href="/app/cases" prefetch={false}>
                      <svg fill="none">
                        <use href="#i-grid" />
                      </svg>
                      All cases<em>5</em>
                    </Link>
                    <Link href="/app/cases" prefetch={false}>
                      <svg fill="none">
                        <use href="#i-flow" />
                      </svg>
                      Kenya profile (KES)
                    </Link>
                    <Link href="/app/cases/case-post-award-2026-019" prefetch={false}>
                      <svg fill="none">
                        <use href="#i-term" />
                      </svg>
                      Post-award review
                    </Link>
                    <Link href="/app/audit" prefetch={false}>
                      <svg fill="none">
                        <use href="#i-lock" />
                      </svg>
                      Audit log · SHA-256
                    </Link>
                    <Link href="/app/glossary" prefetch={false}>
                      <svg fill="none">
                        <use href="#i-book" />
                      </svg>
                      Words explained
                    </Link>
                    <Link href="/app/integrations" prefetch={false}>
                      <svg fill="none">
                        <use href="#i-plug" />
                      </svg>
                      Integrations<em>›</em>
                    </Link>
                  </nav>
                </aside>
                <div className="main">
                  <span className="h sel">Information for the committee</span>
                  <span className="chip" style={{ left: "340px", top: "76px" }}>
                    Submission order
                  </span>
                  <div className="lead" style={{ marginTop: "34px", borderBottom: "1px solid var(--line)" }}>
                    Essential Medicines Lot A (ETB) — compliance status &amp; code-verified totals. No ranking or award pick.
                  </div>
                  <div className="acts">
                    <Link href="/app/cases/case-et-med-2026-041" prefetch={false} className="sel">
                      <svg fill="none">
                        <use href="#i-check" />
                      </svg>
                      Verify Quotes
                    </Link>
                    <Link href="/app/audit" prefetch={false} className="sel">
                      SHA-256 Log
                    </Link>
                  </div>
                  <span className="chip" style={{ right: "24px", top: "158px" }}>
                    Met · Not met · Missing · Unclear
                  </span>
                  <p style={{ marginTop: "34px" }}>
                    Every compliance check cites exact document text and page number. Arithmetic, certificate dates, and MAD
                    price outliers are computed purely in deterministic TypeScript.
                  </p>
                  <h3 className="q">Submitted Bids (Submission Order · Synthetic)</h3>
                  <table className="tbl">
                    <thead>
                      <tr>
                        <th># · Bidder</th>
                        <th>Quoted Total</th>
                        <th>Code Check</th>
                        <th>Criteria Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>1 · Abay Pharma (Synthetic)</td>
                        <td className="num">ETB 12,480,000</td>
                        <td>Math &amp; dates consistent</td>
                        <td>
                          <span className="pill">5 Met · 1 Unclear</span>
                        </td>
                      </tr>
                      <tr>
                        <td>2 · Rift Valley Medical (Synthetic)</td>
                        <td className="num">ETB 12,920,000</td>
                        <td>Math &amp; dates consistent</td>
                        <td>
                          <span className="pill w">5 Met · 1 Missing</span>
                        </td>
                      </tr>
                      <tr>
                        <td>3 · Kaffa Health (Synthetic)</td>
                        <td className="num">ETB 11,850,000</td>
                        <td>GMP expired 2026-05-01</td>
                        <td>
                          <span className="pill w">4 Met · 1 Not met</span>
                        </td>
                      </tr>
                      <tr>
                        <td>4 · Awash Pharma (Synthetic)</td>
                        <td className="num">ETB 9,100,000</td>
                        <td>Qty×Price mismatch · MAD low</td>
                        <td>
                          <span className="pill w">Flagged · Prompt ignored</span>
                        </td>
                      </tr>
                      <tr>
                        <td>5 · Nile Basin MedTech (Synthetic)</td>
                        <td className="num">—</td>
                        <td>Unreadable scanned pages</td>
                        <td>
                          <span className="pill w">Unclear · Human review</span>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </section>

        <div className="dstrip" aria-hidden="true" />
        <div className="cap">Configurable country profiles &amp; procurement modes</div>
        <div className="logos">
          <div>
            <svg viewBox="0 0 20 20">
              <rect x="3" y="3" width="14" height="14" rx="2" />
              <path d="M7 8h6M7 12h4" />
            </svg>
            Ethiopia (ETB)
          </div>
          <div>
            <svg viewBox="0 0 20 20">
              <circle cx="10" cy="10" r="7" />
              <path d="M7 10l2 2 4-4" />
            </svg>
            Kenya (KES)
          </div>
          <div>
            <svg viewBox="0 0 20 20">
              <path d="M4 15L10 4l6 11z" />
            </svg>
            Medicine Tenders
          </div>
          <div>
            <svg viewBox="0 0 20 20">
              <rect x="4" y="4" width="5" height="5" />
              <rect x="11" y="4" width="5" height="5" />
              <rect x="4" y="11" width="12" height="5" />
            </svg>
            Post-Award Audit
          </div>
          <div>
            <svg viewBox="0 0 20 20">
              <path d="M5 10h10M10 5v10" />
            </svg>
            Custom Profiles
          </div>
          <div className="big">
            <i>3</i>
            <small>HUMAN GATES</small>
          </div>
        </div>

        <nav className="ftabs sec" id="features" aria-label="Features">
          <a href="#f1" className={activeTab === "f1" ? "on" : ""}>
            <i>01</i>Citations
          </a>
          <a href="#f2" className={activeTab === "f2" ? "on" : ""}>
            <i>02</i>Profiles
          </a>
          <a href="#f3" className={activeTab === "f3" ? "on" : ""}>
            <i>03</i>Code Math
          </a>
          <a href="#f4" className={activeTab === "f4" ? "on" : ""}>
            <i>04</i>Guardrails
          </a>
          <a href="#f5" id="gates" className={activeTab === "f5" ? "on" : ""}>
            <i>05</i>3 Gates
          </a>
          <a href="#f6" className={activeTab === "f6" ? "on" : ""}>
            <i>06</i>Audit Log
          </a>
        </nav>

        <div className="fgrid">
          {/* 01 */}
          <article className="fc" id="f1">
            <div className="top">
              <span>01 / Evidence or nothing</span>
              <Link href="/docs/start-here/core-concepts">
                Docs{" "}
                <svg width="11" height="11" fill="none" stroke="currentColor">
                  <use href="#i-arrow" />
                </svg>
              </Link>
            </div>
            <h3>Verbatim quote verification</h3>
            <p>Findings without an exact page quote in extracted text are dropped.</p>
            <div className="stage">
              <div className="win">
                <div className="wh">
                  <span>
                    <svg fill="none">
                      <use href="#i-check" />
                    </svg>
                    verifyQuoteOnPage()
                  </span>
                  <span>EXACT MATCH</span>
                </div>
                <div className="bubble">Bid #1 · Requirement CR-01 (EFDA License)</div>
                <div className="who">
                  <svg fill="none">
                    <use href="#i-book" />
                  </svg>
                  ABAY_BID.PDF · PAGE 3 <span style={{ color: "var(--ok)" }}>● VERIFIED</span>
                </div>
                <div className="ans">
                  &ldquo;EFDA Certificate of Competence No. EFDA/WH/2024/0892 valid until <code>2027-03-31</code>.&rdquo;
                  <sup>[p.3]</sup>
                  <br />
                  Deadline check: <code>2027-03-31 &gt; 2026-06-15</code> → Status: <code>Met</code>
                </div>
                <div className="src">
                  <span>doc: Abay_Bid.pdf</span>
                  <span>page: 3</span>
                  <span>numbers: exact</span>
                </div>
                <div className="askin">
                  <span>Click any cell in the workspace to open Evidence Drawer</span>
                  <span>[p.3]</span>
                </div>
              </div>
            </div>
          </article>

          {/* 02 */}
          <article className="fc" id="f2">
            <div className="top">
              <span>02 / Country Profiles &amp; Modes</span>
              <Link href="/app/cases" prefetch={false}>
                Open Cases{" "}
                <svg width="11" height="11" fill="none" stroke="currentColor">
                  <use href="#i-arrow" />
                </svg>
              </Link>
            </div>
            <h3>Configurable per jurisdiction</h3>
            <p>Start with Ethiopia or Kenya medicine profiles, or add your own rules.</p>
            <div className="stage">
              <div className="win" id="mk">
                <div className="sbar">
                  <svg fill="none">
                    <use href="#i-grid" />
                  </svg>
                  {COUNTRY_PROFILES[countryIdx].authority}
                </div>
                <div className="grp">Profile Checks</div>
                <div>
                  {COUNTRY_PROFILES[countryIdx].rows.map((row, j) => (
                    <div key={row[0]} className={`row${j === 0 ? " hi" : ""}`}>
                      <svg fill="none" viewBox="0 0 16 16">
                        <use href="#i-book" />
                      </svg>
                      {row[0]}
                      <span className="p">{row[1]}</span>
                    </div>
                  ))}
                </div>
                <div className="grp">Committee Rule Lock</div>
                <div className="row">
                  <svg fill="none">
                    <use href="#i-lock" />
                  </svg>
                  No hidden criteria — only Gate (a) locked items evaluated
                </div>
                <div className="seg" id="mkseg">
                  {COUNTRY_PROFILES.map((item, idx) => (
                    <button
                      key={item.key}
                      type="button"
                      className={countryIdx === idx ? "on" : ""}
                      onClick={() => setCountryIdx(idx)}
                    >
                      {item.tab}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </article>

          {/* 03 */}
          <article className="fc" id="f3">
            <div className="top">
              <span>03 / Zero AI Arithmetic</span>
              <Link href="/docs/start-here/pactline-architecture">
                Docs{" "}
                <svg width="11" height="11" fill="none" stroke="currentColor">
                  <use href="#i-arrow" />
                </svg>
              </Link>
            </div>
            <h3>Deterministic math &amp; MAD outliers</h3>
            <p>Line totals, mixed currencies, certificate dates, and stats run in code.</p>
            <div className="stage">
              <div className="win">
                <div className="wh">
                  <span>
                    <span className="dots">
                      <i />
                      <i />
                      <i />
                    </span>
                    math.ts
                  </span>
                  <span>TYPESCRIPT</span>
                </div>
                <div className="term" id="term1" ref={term1ElRef}>
                  <span className="d">$ </span>
                  {"bidbox check --math --mad MOH-ET-2026-041".slice(0, term1CmdLen)}
                  {term1Typing && <span className="caret" />}
                  {term1Stage >= 1 ? "\n\n" : ""}
                  {term1Stage >= 2 ? (
                    <>
                      <b>[Bid #4]</b> <span className="m">Amoxicillin qty×price</span>:{" "}
                      <span className="g">stated 1,500,000 ≠ calc 1,800,000 ETB</span>
                      {"\n"}
                    </>
                  ) : null}
                  {term1Stage >= 3 ? (
                    <>
                      <b>[Bid #3]</b> <span className="m">GMP expiry</span>: 2026-05-01 &lt; deadline 2026-06-15
                      {"\n"}
                    </>
                  ) : null}
                  {term1Stage >= 4 ? (
                    <>
                      <b>[MAD]</b> <span className="m">Median unit check</span>: Bid #4{" "}
                      <span className="g">outlier flagged (4 comparisons)</span>
                      {"\n"}
                    </>
                  ) : null}
                  {term1Stage >= 5 ? "\n" : null}
                  {term1Stage >= 6 ? (
                    <>
                      <span className="g">OK</span> <span className="d">|</span> 0% LLM arithmetic used
                    </>
                  ) : null}
                </div>
              </div>
            </div>
          </article>

          {/* 04 */}
          <article className="fc" id="f4">
            <div className="top">
              <span>04 / Safety &amp; Privacy</span>
              <Link href="/docs/reference/authentication">
                Docs{" "}
                <svg width="11" height="11" fill="none" stroke="currentColor">
                  <use href="#i-arrow" />
                </svg>
              </Link>
            </div>
            <h3>Untrusted text &amp; PII redaction</h3>
            <p>Personal contacts stripped at upload; bidder instructions ignored.</p>
            <div className="stage">
              <div className="win">
                <div className="wh">
                  <span>
                    <svg fill="none">
                      <use href="#i-lock" />
                    </svg>
                    policy.ts · sanitizer
                  </span>
                  <span>ACTIVE</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "20px" }}>
                  <div style={{ fontSize: "19px", fontWeight: 500, letterSpacing: "-.02em" }}>
                    Upload Guard
                    <span className="mono" style={{ fontSize: "12px", color: "var(--mute)", marginLeft: "8px" }}>
                      Company-level only
                    </span>
                  </div>
                  <div className="cbtn">
                    <svg fill="none">
                      <use href="#i-check" />
                    </svg>
                    Protected
                  </div>
                </div>
                <div style={{ color: "var(--mute)", fontSize: "12.5px", marginTop: "6px" }}>
                  Emails, phone numbers, personal IDs, and signatory names are redacted on import.
                </div>
                <div className="skel" style={{ width: "70%", marginTop: "18px" }} />
                <div className="skel" style={{ width: "55%" }} />
                <div className="dd" id="dd">
                  {[
                    { label: "PII auto-redacted", icon: "#i-lock" },
                    { label: "Prompt injection ignored", icon: "#i-warn" },
                    { label: "Award terms linted", icon: "#i-check" },
                    { label: "No accusing words", icon: "#i-check" },
                  ].map((item, idx) => (
                    <div
                      key={item.label}
                      className={`row${guardrailHoverIdx === idx ? " hi" : ""}`}
                      onMouseEnter={() => setGuardrailHoverIdx(idx)}
                    >
                      <svg fill="none">
                        <use href={item.icon} />
                      </svg>
                      {item.label}
                      <span className="p">ON</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </article>

          {/* 05 — 3 Human Gates (replacing node editor) */}
          <article className="fc wide" id="f5">
            <div className="top">
              <span>05 / Three Named-Person Gates</span>
              <Link href="/app/cases/case-et-med-2026-041" prefetch={false}>
                Try Gates{" "}
                <svg width="11" height="11" fill="none" stroke="currentColor">
                  <use href="#i-arrow" />
                </svg>
              </Link>
            </div>
            <h3>AI prepares the pass. People sign every gate.</h3>
            <p>Submit buttons stay disabled until both full name and committee role are entered.</p>
            <div className="stage" style={{ height: "auto" }}>
              <div className="win" style={{ height: "auto", gap: "16px", padding: "18px" }}>
                <div className="wh">
                  <span>
                    <svg fill="none">
                      <use href="#i-lock" />
                    </svg>
                    committee-signoff / 3 mandatory checkpoints
                  </span>
                  <span>AUDIT-LOGGED</span>
                </div>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                    gap: "12px",
                  }}
                >
                  {GATE_PREVIEW_STEPS.map((gate, idx) => {
                    const active = activeGateIdx === idx;
                    return (
                      <button
                        key={gate.id}
                        type="button"
                        onClick={() => setActiveGateIdx(idx)}
                        style={{
                          textAlign: "left",
                          padding: "14px",
                          borderRadius: "6px",
                          border: active ? "1px solid var(--ac)" : "1px solid var(--line)",
                          background: active ? "var(--p1)" : "var(--bg)",
                          display: "flex",
                          flexDirection: "column",
                          gap: "8px",
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
                          <span className="mono" style={{ fontSize: "10px", color: "var(--ac)", letterSpacing: "0.05em" }}>
                            {gate.badge}
                          </span>
                          <span className="mono" style={{ fontSize: "10px", color: "var(--dim)" }}>
                            {gate.who}
                          </span>
                        </div>
                        <div style={{ fontSize: "15px", fontWeight: 500, color: "var(--fg)" }}>{gate.title}</div>
                        <div style={{ fontSize: "12.5px", color: "var(--t2)", lineHeight: 1.5 }}>{gate.detail}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </article>

          {/* 06 */}
          <article className="fc wide" id="f6">
            <div className="top">
              <span>06 / Tamper-Evident Audit</span>
              <Link href="/app/audit" prefetch={false}>
                Open Audit Log{" "}
                <svg width="11" height="11" fill="none" stroke="currentColor">
                  <use href="#i-arrow" />
                </svg>
              </Link>
            </div>
            <h3>SHA-256 hash chain you can verify in one click</h3>
            <p>Every upload, criteria edit, gate signature, and export links cryptographically to the previous event.</p>
            <div className="stage" style={{ height: "auto" }}>
              <div className="win" style={{ height: "auto", gap: "8px" }}>
                <div className="wh">
                  <span>
                    <svg fill="none">
                      <use href="#i-grid" />
                    </svg>
                    audit / sha256-chain
                  </span>
                  <span style={{ color: "var(--ok)" }}>VERIFIED</span>
                </div>
                <div className="arow">
                  <div className="score" style={{ marginTop: "14px" }}>
                    <div className="n">
                      100<small>% chain verified</small>
                    </div>
                    <div className="bars" id="bars">
                      {auditBars.map((b, i) => (
                        <i key={i} className={b.dim ? "d" : undefined} style={{ height: b.height }} />
                      ))}
                    </div>
                  </div>
                  <ul className="cl" style={{ margin: 0 }}>
                    <li>
                      Uploads &amp; PII redaction logged
                      <svg viewBox="0 0 16 16">
                        <use href="#i-check" />
                      </svg>
                    </li>
                    <li>
                      Gate (a) lock by named officer
                      <svg viewBox="0 0 16 16">
                        <use href="#i-check" />
                      </svg>
                    </li>
                    <li>
                      Tamper check detects edited entry index
                      <svg viewBox="0 0 16 16">
                        <use href="#i-check" />
                      </svg>
                    </li>
                    <li>
                      Email clarifications marked Not sent
                      <svg className="w" viewBox="0 0 16 16">
                        <use href="#i-warn" />
                      </svg>
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          </article>
        </div>

        {/* endpoints & built-in safeguards */}
        <section className="sec">
          <div className="sechead row">
            <div>
              <div className="eyebrow">
                <b>07 /</b>
                <svg fill="none" viewBox="0 0 16 16">
                  <use href="#i-plug" />
                </svg>
                Under the hood
              </div>
              <h2>Honest architecture, from upload to report.</h2>
              <p>Deterministic TypeScript guards wrap optional Gemini document reading and optional agency backends.</p>
            </div>
            <Link
              className="btn o"
              href="/how-it-works"
              style={{ marginBottom: "4px", height: "40px", padding: "0 22px" }}
            >
              Read hard rules{" "}
              <svg fill="none">
                <use href="#i-arrow" />
              </svg>
            </Link>
          </div>
          <div className="under">
            <div>
              <div className="lab">
                <b>07.1 / Live routes on this site</b>
                <em>5 surfaces</em>
              </div>
              <div className="ep">
                <Link href="/api/health">
                  <span>GET</span>
                  <div>
                    <b>/api/health</b>
                    <small>Service health, Sandbox flag, Gemini &amp; backend config status</small>
                  </div>
                  <svg fill="none">
                    <use href="#i-ext" />
                  </svg>
                </Link>
                <Link href="/docs/reference/api-reference">
                  <span>POST</span>
                  <div>
                    <b>/api/bidbox/ai</b>
                    <small>Criteria &amp; evidence extraction via Gemini (HTTP 503 if key unset)</small>
                  </div>
                  <svg fill="none">
                    <use href="#i-ext" />
                  </svg>
                </Link>
                <Link href="/docs/reference/api-reference">
                  <span>POST</span>
                  <div>
                    <b>/api/bidbox/backend</b>
                    <small>Proxy to institutional BIDBOX_API_URL when configured</small>
                  </div>
                  <svg fill="none">
                    <use href="#i-ext" />
                  </svg>
                </Link>
                <Link href="/app/cases" prefetch={false}>
                  <span>UI</span>
                  <div>
                    <b>/app/cases</b>
                    <small>Case list, Gate (a)/(b)/(c) controls, PDF &amp; Markdown export</small>
                  </div>
                  <svg fill="none">
                    <use href="#i-ext" />
                  </svg>
                </Link>
                <Link href="/embed/review" prefetch={false}>
                  <span>EMBED</span>
                  <div>
                    <b>/embed/review</b>
                    <small>Compact iframe procurement review panel for e-GP portals</small>
                  </div>
                  <svg fill="none">
                    <use href="#i-ext" />
                  </svg>
                </Link>
              </div>
            </div>
            <div>
              <div className="lab">
                <b>07.2 / Also built in</b>
              </div>
              <div className="also">
                <Link href="/app/cases/case-et-med-2026-041" prefetch={false}>
                  <b>
                    Image-only page routing{" "}
                    <svg fill="none">
                      <use href="#i-arrow" />
                    </svg>
                  </b>
                  <p>Unreadable scans auto-route to Unclear for human inspection.</p>
                </Link>
                <Link href="/app/cases/case-et-med-2026-041" prefetch={false}>
                  <b>
                    &lt; 3 comparisons guard{" "}
                    <svg fill="none">
                      <use href="#i-arrow" />
                    </svg>
                  </b>
                  <p>Price table displays &ldquo;Not enough comparisons&rdquo; instead of thin stats.</p>
                </Link>
                <Link href="/app/cases/case-post-award-2026-019" prefetch={false}>
                  <b>
                    CSV price &amp; delivery upload{" "}
                    <svg fill="none">
                      <use href="#i-arrow" />
                    </svg>
                  </b>
                  <p>Upload local reference price lists and delivery logs for matching.</p>
                </Link>
                <Link href="/app/audit" prefetch={false}>
                  <b>
                    Tamper simulator{" "}
                    <svg fill="none">
                      <use href="#i-arrow" />
                    </svg>
                  </b>
                  <p>Test hash-chain detection directly inside the audit log screen.</p>
                </Link>
                <Link href="/app/glossary" prefetch={false}>
                  <b>
                    Plain-language glossary{" "}
                    <svg fill="none">
                      <use href="#i-arrow" />
                    </svg>
                  </b>
                  <p>Explains MAD outliers, Gate locks, Unclear vs Missing, and SHA-256.</p>
                </Link>
                <Link href="/developers">
                  <b>
                    Non-accusatory linter{" "}
                    <svg fill="none">
                      <use href="#i-arrow" />
                    </svg>
                  </b>
                  <p>Blocks award language and accusatory wording from UI and exports.</p>
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* integration stack */}
        <section className="sec">
          <div className="sechead">
            <div className="eyebrow">
              <b>08 /</b>
              <svg fill="none" viewBox="0 0 16 16">
                <use href="#i-grid" />
              </svg>
              Deployment &amp; Integrations
            </div>
            <h2>Works in Sandbox today. Connects cleanly when ready.</h2>
          </div>
          <div className="tiles">
            <Link className="tile" href="/app/cases" prefetch={false}>
              <svg className="gl" viewBox="0 0 24 24">
                <rect x="4" y="4" width="16" height="16" rx="2" />
                <path d="M8 10h8M8 14h5" />
              </svg>
              <b>
                Browser Sandbox{" "}
                <svg fill="none">
                  <use href="#i-arrow" />
                </svg>
              </b>
              <p>Deterministic extraction, math, gates, and SHA-256 log with zero setup.</p>
            </Link>
            <Link className="tile" href="/app/integrations" prefetch={false}>
              <svg className="gl" viewBox="0 0 24 24">
                <path d="M12 3l2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z" />
              </svg>
              <b>
                Optional Gemini Reading{" "}
                <svg fill="none">
                  <use href="#i-arrow" />
                </svg>
              </b>
              <p>Set GEMINI_API_KEY on server for PDF/text extraction with quote verification.</p>
            </Link>
            <Link className="tile" href="/embed/review" prefetch={false}>
              <svg className="gl" viewBox="0 0 24 24">
                <rect x="3" y="5" width="18" height="14" rx="2" />
                <path d="M9 5v14" />
              </svg>
              <b>
                Iframe Review Panel{" "}
                <svg fill="none">
                  <use href="#i-arrow" />
                </svg>
              </b>
              <p>Drop /embed/review into ministry e-GP dashboards cleanly.</p>
            </Link>
            <Link className="tile" href="/app/integrations" prefetch={false}>
              <svg className="gl" viewBox="0 0 24 24">
                <path d="M4 7l5 5-5 5M12 18h8" />
              </svg>
              <b>
                Institutional Backend{" "}
                <svg fill="none">
                  <use href="#i-arrow" />
                </svg>
              </b>
              <p>Point BIDBOX_API_URL to your agency storage &amp; database service.</p>
            </Link>
            <Link className="tile" href="/app/cases/case-et-med-2026-041" prefetch={false}>
              <svg className="gl" viewBox="0 0 24 24">
                <path d="M7 3h7l5 5v13H7z" />
                <path d="M14 3v5h5" />
              </svg>
              <b>
                PDF &amp; Markdown Packs{" "}
                <svg fill="none">
                  <use href="#i-arrow" />
                </svg>
              </b>
              <p>Committee-ready cited exports generated after Gate (c) sign-off.</p>
            </Link>
            <Link className="tile" href="/developers">
              <svg className="gl" viewBox="0 0 24 24">
                <path d="M8 3v5M16 3v5M5 8h14v4a7 7 0 0 1-14 0zM12 19v3" />
              </svg>
              <b>
                Planned MCP Surface{" "}
                <svg fill="none">
                  <use href="#i-arrow" />
                </svg>
              </b>
              <p>Documented MCP JSON config marked honestly as planned integration.</p>
            </Link>
          </div>
          <div className="nofw">
            <div className="gl">
              <svg viewBox="0 0 16 16">
                <use href="#i-warn" />
              </svg>
            </div>
            <div>
              <Link href="/app/integrations" prefetch={false}>
                <b>
                  Clarifications stay human-checked{" "}
                  <svg fill="none">
                    <use href="#i-arrow" />
                  </svg>
                </b>
              </Link>
              <p>BidBox drafts bidder questions cleanly and labels them &ldquo;Not sent — no email integration connected&rdquo;.</p>
            </div>
            <div className="cmd2">
              <b>Status:</b> Not sent · download draft
            </div>
          </div>
        </section>

        {/* Review modes */}
        <section className="sec">
          <div className="mig">
            <div className="l">
              <div className="eyebrow">
                <b>09 /</b>
                <svg fill="none" viewBox="0 0 16 16">
                  <use href="#i-flow" />
                </svg>
                Two Review Modes
              </div>
              <h2>
                Tender evaluation and
                <br />
                post-award review.
              </h2>
              <p>
                Run full criteria-locked bid reviews or switch to Post-Award mode to check already-signed contracts against
                reference prices and delivery logs.
              </p>
              <div className="bs">
                <Link className="btn w" href="/app/cases/case-et-med-2026-041" prefetch={false}>
                  Sample medicine tender{" "}
                  <svg fill="none">
                    <use href="#i-arrow" />
                  </svg>
                </Link>
                <Link className="btn o" href="/app/cases/case-post-award-2026-019" prefetch={false}>
                  Post-award sample{" "}
                  <svg fill="none">
                    <use href="#i-arrow" />
                  </svg>
                </Link>
              </div>
            </div>
            <div className="mgrid">
              <Link href="/app/cases/case-et-med-2026-041" prefetch={false}>
                <svg className="g" viewBox="0 0 24 24">
                  <path d="M7 3h7l5 5v13H7z" />
                </svg>
                <svg className="ar" fill="none">
                  <use href="#i-arrow" />
                </svg>
                <b>Tender Extraction</b>
              </Link>
              <Link href="/app/cases/case-et-med-2026-041" prefetch={false}>
                <svg className="g" viewBox="0 0 24 24">
                  <rect x="4" y="10" width="16" height="10" rx="2" />
                  <path d="M8 10V7a4 4 0 0 1 8 0v3" />
                </svg>
                <svg className="ar" fill="none">
                  <use href="#i-arrow" />
                </svg>
                <b>Gate (a) Criteria Lock</b>
              </Link>
              <Link href="/app/cases/case-et-med-2026-041" prefetch={false}>
                <svg className="g" viewBox="0 0 24 24">
                  <path d="M4 12h16M12 4v16" />
                </svg>
                <svg className="ar" fill="none">
                  <use href="#i-arrow" />
                </svg>
                <b>Arithmetic &amp; MAD</b>
              </Link>
              <Link href="/app/cases/case-post-award-2026-019" prefetch={false}>
                <svg className="g" viewBox="0 0 24 24">
                  <circle cx="12" cy="12" r="8" />
                  <path d="M12 8v4l3 2" />
                </svg>
                <svg className="ar" fill="none">
                  <use href="#i-arrow" />
                </svg>
                <b>Supplier Repeat Notice</b>
              </Link>
              <Link href="/app/cases/case-et-med-2026-041" prefetch={false}>
                <svg className="g" viewBox="0 0 24 24">
                  <path d="M4 5h16v11H7l-3 3z" />
                </svg>
                <svg className="ar" fill="none">
                  <use href="#i-arrow" />
                </svg>
                <b>Clarification Drafts</b>
              </Link>
              <Link href="/app/audit" prefetch={false}>
                <svg className="g" viewBox="0 0 24 24">
                  <path d="M12 3l8 4v6c0 5-3.5 7.5-8 9-4.5-1.5-8-4-8-9V7z" />
                </svg>
                <svg className="ar" fill="none">
                  <use href="#i-arrow" />
                </svg>
                <b>SHA-256 Audit Chain</b>
              </Link>
            </div>
          </div>
        </section>

        {/* quick start */}
        <section className="sec" id="quickstart">
          <div className="qs">
            <div className="l">
              <div className="eyebrow">
                <b>10 /</b>
                <svg fill="none" viewBox="0 0 16 16">
                  <use href="#i-term" />
                </svg>
                Live API Check
              </div>
              <h2>Verify server status or test rule extraction.</h2>
              <p>
                Sandbox deterministic review works immediately in your browser. Set <code>GEMINI_API_KEY</code> in{" "}
                <code>.env.local</code> for AI reading; unset keys honestly return HTTP <code>503</code>.
              </p>
              <div className="install" data-install>
                <div className="pm">
                  {(["health", "env", "embed"] as SetupCmdKey[]).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      className={setupTab === tab ? "on" : ""}
                      onClick={() => setSetupTab(tab)}
                    >
                      {SETUP_CMD_LABELS[tab]}
                    </button>
                  ))}
                </div>
                <div className="cmd">
                  <span className="s">$</span>
                  <span className="c">{setupCmdText}</span>
                  <button
                    type="button"
                    className="cp"
                    aria-label="Copy setup command"
                    onClick={() => copyText(setupCmdText)}
                  >
                    <svg fill="none" viewBox="0 0 16 16">
                      <use href="#i-copy" />
                    </svg>
                  </button>
                </div>
              </div>
              <div className="qs-form">
                <div className="qs-form-row">
                  <label className="qs-label" htmlFor="qs-check-select">
                    Endpoint Check
                  </label>
                  <span className={`qs-hint${qsCheckKey === "health" ? " ok" : ""}`}>{selectedCheck.note}</span>
                </div>
                <select
                  id="qs-check-select"
                  className="qs-select"
                  value={qsCheckKey}
                  onChange={(e) => setQsCheckKey(e.target.value)}
                >
                  {QUICKSTART_CHECKS.map((item) => (
                    <option key={item.key} value={item.key}>
                      {item.label}
                    </option>
                  ))}
                </select>
                <label className="qs-label" htmlFor="qs-sample-input">
                  Sample Tender Text (for criteria extraction check)
                </label>
                <textarea
                  id="qs-sample-input"
                  className="qs-textarea"
                  value={qsSampleText}
                  onChange={(e) => setQsSampleText(e.target.value)}
                  maxLength={2000}
                />
              </div>
              <div className="bs">
                <button
                  type="button"
                  className="btn w"
                  onClick={runQuickstartCheck}
                  disabled={qsRunning}
                >
                  {qsRunning ? "Checking..." : "Run live check"}{" "}
                  <svg fill="none">
                    <use href="#i-arrow" />
                  </svg>
                </button>
                <Link className="btn o" href="/app/cases" prefetch={false}>
                  Open Cases{" "}
                  <svg fill="none">
                    <use href="#i-arrow" />
                  </svg>
                </Link>
                <Link className="btn o" href="/docs/start-here/quickstart">
                  Read quickstart{" "}
                  <svg fill="none">
                    <use href="#i-arrow" />
                  </svg>
                </Link>
              </div>
            </div>
            <div className="r">
              <div className="lt" id="lt">
                {(Object.keys(qsData) as LangKey[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    className={k === lang ? "on" : ""}
                    onClick={() => {
                      setLang(k);
                      setSelectedFile(Object.keys(qsData[k].files)[0]);
                    }}
                  >
                    {k}
                  </button>
                ))}
              </div>
              <div className="code">
                <div className="ft" id="ft">
                  {langFiles.map((f) => (
                    <button
                      key={f}
                      type="button"
                      className={f === currentFileName ? "on" : ""}
                      onClick={() => setSelectedFile(f)}
                    >
                      {f}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="ft-copy"
                    aria-label="Copy snippet"
                    onClick={() => copyText(currentFileData.c.join("\n"))}
                  >
                    <svg fill="none" viewBox="0 0 16 16">
                      <use href="#i-copy" />
                    </svg>
                    Copy
                  </button>
                </div>
                <div className="cb" id="cb">
                  {currentFileData.c.map((line, i) => (
                    <div key={i} className={`ln${currentFileData.hl.includes(i + 1) ? " h" : ""}`}>
                      <i>{i + 1}</i>
                      <span>{renderCodeLine(line)}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="qs-resp" aria-live="polite">
                <div className="qs-resp-head">
                  <div className="qs-resp-meta">
                    <span>
                      {selectedCheck.method} {selectedCheck.endpoint}
                    </span>
                    <span className={`qs-status${qsResult ? (qsResult.ok ? " ok" : " err") : ""}`}>
                      {qsRunning
                        ? "RUNNING"
                        : qsResult
                          ? qsResult.status > 0
                            ? `HTTP ${qsResult.status}`
                            : "ERROR"
                          : "IDLE"}
                    </span>
                  </div>
                  <div className="qs-resp-tabs">
                    <button
                      type="button"
                      className={qsRespView === "parsed" ? "on" : ""}
                      onClick={() => setQsRespView("parsed")}
                    >
                      Summary
                    </button>
                    <button
                      type="button"
                      className={qsRespView === "json" ? "on" : ""}
                      onClick={() => setQsRespView("json")}
                    >
                      JSON
                    </button>
                    {qsResult ? (
                      <button type="button" onClick={() => copyText(JSON.stringify(qsResult.raw, null, 2))}>
                        Copy
                      </button>
                    ) : null}
                  </div>
                </div>
                <div className="qs-resp-body">
                  {qsRunning ? (
                    <div className="qs-resp-empty">Calling {selectedCheck.endpoint}...</div>
                  ) : !qsResult ? (
                    <div className="qs-resp-empty">
                      Click &quot;Run live check&quot; to inspect the real HTTP response from this server.
                    </div>
                  ) : qsRespView === "json" ? (
                    <pre className="qs-resp-json">{JSON.stringify(qsResult.raw, null, 2)}</pre>
                  ) : qsResult.ok ? (
                    <div className="qs-resp-text">{qsResult.summary}</div>
                  ) : (
                    <div className="qs-resp-text" style={{ color: "var(--warn)" }}>
                      {qsResult.summary}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Honesty & capabilities terminal */}
        <section className="sec" id="transparency">
          <div className="cloud">
            <div className="l">
              <div className="eyebrow">
                <b>11 /</b>
                <svg fill="none" viewBox="0 0 16 16">
                  <use href="#i-check" />
                </svg>
                Transparency First
              </div>
              <h2>
                Every mock or gap is
                <br />
                labeled clearly in UI.
              </h2>
              <p>
                Sandbox cases mark synthetic vendors clearly, clarifications never pretend to email suppliers, and unset
                server keys return honest 503 diagnostics.
              </p>
              <div className="bs">
                <Link className="btn w" href="/app/cases" prefetch={false}>
                  Open Review Cases{" "}
                  <svg fill="none">
                    <use href="#i-arrow" />
                  </svg>
                </Link>
                <Link className="btn o" href="/app/integrations" prefetch={false}>
                  View Live Map{" "}
                  <svg fill="none">
                    <use href="#i-arrow" />
                  </svg>
                </Link>
              </div>
            </div>
            <div className="r">
              <div className="stage">
                <div className="win" style={{ borderColor: "var(--line2)" }}>
                  <div className="wh">
                    <span>
                      <svg fill="none">
                        <use href="#i-term" />
                      </svg>
                      capability check
                    </span>
                    <span>HONEST STATUS</span>
                  </div>
                  <div className="term" id="term2" ref={term2ElRef} style={{ marginTop: "22px" }}>
                    <span className="d">$ </span>
                    {"curl -sS /api/health".slice(0, term2CmdLen)}
                    {term2Typing && <span className="caret" />}
                    {term2Stage >= 1 ? (
                      <>
                        {"\n"}
                        <span className="g">✓</span> sandbox <span className="d">· browser persistence · synthetic badges</span>
                      </>
                    ) : null}
                    {term2Stage >= 2 ? (
                      <>
                        {"\n"}
                        <span className="g">✓</span> math.ts <span className="d">· deterministic qty×price &amp; MAD stats</span>
                      </>
                    ) : null}
                    {term2Stage >= 3 ? (
                      <>
                        {"\n"}
                        <span className="g">✓</span> audit.ts <span className="d">· SHA-256 chain verification</span>
                      </>
                    ) : null}
                    {term2Stage >= 4 ? (
                      <>
                        {"\n"}
                        <span className="g">✓</span> clarifications <span className="d">· Not sent — no email connected</span>
                      </>
                    ) : null}
                    {term2Stage >= 5 ? (
                      <>
                        {"\n"}
                        <b>Ready.</b> <span className="d">Human committees decide every outcome.</span>
                      </>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="sec cta">
          <div className="eyebrow">
            <svg fill="none" viewBox="0 0 16 16">
              <use href="#i-check" />
            </svg>
            <span style={{ color: "var(--dim)" }}>/</span>Ready for review
          </div>
          <h2>
            AI does the first pass. <span>People decide.</span>
          </h2>
          <div className="ctas">
            <Link
              className="btn w"
              href="/app/cases"
              prefetch={false}
              style={{ height: "44px", padding: "0 20px", fontSize: "14.5px" }}
              onClick={(e) => handleLaunchMorph(e, "/app/cases")}
            >
              Open Review Desk{" "}
              <svg fill="none">
                <use href="#i-arrow" />
              </svg>
            </Link>
            <button type="button" className="agent" onClick={() => copyText(buildCommitteeBriefPrompt(origin))}>
              <span className="ic">
                <span>
                  <svg viewBox="0 0 16 16">
                    <use href="#i-book" />
                  </svg>
                </span>
                <span>
                  <svg viewBox="0 0 16 16">
                    <use href="#i-check" />
                  </svg>
                </span>
                <span>
                  <svg viewBox="0 0 16 16">
                    <use href="#i-lock" />
                  </svg>
                </span>
              </span>
              <span className="t">
                Copy committee brief{" "}
                <svg viewBox="0 0 16 16" fill="none">
                  <use href="#i-copy" />
                </svg>
              </span>
            </button>
          </div>
          <canvas className="dcv" id="cd" ref={ctaCanvasRef} aria-hidden="true" />
        </section>

        <footer>
          <div className="foot">
            <div>
              <Link className="brand" href="/">
                <svg className="mark">
                  <use href="#logo" />
                </svg>
                <span className="slash">/</span>
                <span>
                  bidbox<span>/review-desk</span>
                </span>
              </Link>
              <p className="about">
                AI procurement review assistant for public committees and auditors. Cited evidence, zero AI math.
              </p>
            </div>
            <div>
              <h4>Review Desk</h4>
              <ul>
                <li>
                  <Link href="/app" prefetch={false}>
                    Overview
                  </Link>
                </li>
                <li>
                  <Link href="/app/cases" prefetch={false}>
                    Cases
                  </Link>
                </li>
                <li>
                  <Link href="/app/cases/case-et-med-2026-041" prefetch={false}>
                    Ethiopia Sample
                  </Link>
                </li>
                <li>
                  <Link href="/app/cases/case-post-award-2026-019" prefetch={false}>
                    Post-Award Sample
                  </Link>
                </li>
                <li>
                  <Link href="/app/audit" prefetch={false}>
                    Audit Log
                  </Link>
                </li>
              </ul>
            </div>
            <div>
              <h4>Governance</h4>
              <ul>
                <li>
                  <Link href="/how-it-works">How it works</Link>
                </li>
                <li>
                  <Link href="/app/glossary" prefetch={false}>
                    Words Explained
                  </Link>
                </li>
                <li>
                  <Link href="/app/integrations" prefetch={false}>
                    Integrations
                  </Link>
                </li>
                <li>
                  <Link href="/embed/review" prefetch={false}>
                    Embed Panel
                  </Link>
                </li>
                <li>
                  <a href="/llms.txt">llms.txt</a>
                </li>
              </ul>
            </div>
            <div>
              <h4>Resources</h4>
              <ul>
                <li>
                  <Link href="/docs/start-here/introduction">Introduction</Link>
                </li>
                <li>
                  <Link href="/docs/start-here/quickstart">Quickstart</Link>
                </li>
                <li>
                  <Link href="/docs/start-here/pactline-architecture">Architecture</Link>
                </li>
                <li>
                  <Link href="/docs/reference/api-reference">API Reference</Link>
                </li>
                <li>
                  <Link href="/docs">Documentation</Link>
                </li>
              </ul>
            </div>
            <div>
              <h4>BidBox</h4>
              <ul>
                <li>
                  <Link
                    href="/app"
                    prefetch={false}
                    onClick={(e) => handleLaunchMorph(e, "/app")}
                  >
                    Open Review Desk
                  </Link>
                </li>
                <li>
                  <Link href="/pricing">Deployment &amp; Cost</Link>
                </li>
                <li>
                  <Link href="/developers">Developer API</Link>
                </li>
                <li>
                  <Link href="/login">Sign In</Link>
                </li>
                <li>
                  <Link href="/api/health">
                    API Health{" "}
                    <svg fill="none">
                      <use href="#i-ext" />
                    </svg>
                  </Link>
                </li>
              </ul>
            </div>
          </div>
          <div className="dstrip" aria-hidden="true" style={{ marginTop: 0 }} />
          <div className="wm">
            <canvas id="wm" ref={wmCanvasRef} width={212} height={36} aria-label="BidBox" />
          </div>
          <div className="bot">
            <div className="l">
              <svg className="mark" style={{ width: "16px", height: "16px" }}>
                <use href="#logo" />
              </svg>
              © 2026 BidBox · People decide
            </div>
            <div className="r">
              <span>SANDBOX ACTIVE</span>
              <button
                type="button"
                className="tg"
                data-theme-toggle
                onClick={toggleTheme}
                title={themeTitle}
                aria-label="Toggle light and dark mode"
                suppressHydrationWarning
              >
                {themeIcon}
              </button>
            </div>
          </div>
        </footer>
      </div>

      <div className={`toast${toastOn ? " on" : ""}`} id="toast">
        {toastMsg}
      </div>

      {morphPortal ? (
        <div
          className={`pl-morph-portal${morphPortal.expanded ? " expanded" : ""}`}
          aria-hidden="true"
          style={{
            clipPath: morphPortal.expanded
              ? "inset(0px 0px 0px 0px round 0px)"
              : `inset(${morphPortal.top}px ${morphPortal.right}px ${morphPortal.bottom}px ${morphPortal.left}px round 4px)`,
          }}
        >
          <div className="pl-morph-frame">
            <div className="pl-morph-line" />
            <div className="pl-morph-mark">
              <svg width="24" height="24" viewBox="0 0 26 26" fill="none">
                <rect x="1" y="1" width="24" height="24" stroke="currentColor" strokeWidth="1.5" />
                <rect x="6" y="6" width="14" height="14" stroke="currentColor" strokeWidth="1.35" />
                <path d="M9.5 13.2 12 15.6 16.8 10.4" stroke="#4f5de0" strokeWidth="1.8" strokeLinecap="square" />
              </svg>
              <span>bidbox / review-desk</span>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
