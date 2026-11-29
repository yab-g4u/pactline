"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Braces,
  ChevronDown,
  Coins,
  Compass,
  Plug,
  ShieldCheck,
  Terminal,
  Workflow,
  Zap,
} from "lucide-react";
import { copyToClipboard } from "@/lib/clipboard";
import "./landing.css";

type NavMenuKey = "product" | "developers";

interface NavMenuItem {
  label: string;
  description: string;
  href: string;
  prefetch?: boolean;
  icon: ReactNode;
}

const PRODUCT_MENU_ITEMS: NavMenuItem[] = [
  {
    label: "Visual Workflows",
    description: "Compose parallel AI pipelines on an interactive DAG canvas.",
    href: "/app/workspace",
    prefetch: false,
    icon: <Workflow size={15} />,
  },
  {
    label: "Inference Gateway",
    description: "Route prompts across configured providers via one HTTP endpoint.",
    href: "/app/gateway",
    prefetch: false,
    icon: <Terminal size={15} />,
  },
  {
    label: "Marketplace",
    description: "Compare measured probe latencies and catalog USD rates live.",
    href: "/app/marketplace",
    prefetch: false,
    icon: <Compass size={15} />,
  },
  {
    label: "Solana Settlement",
    description: "Verify devnet USDC transfers and on-chain balance deltas.",
    href: "/app/settlement",
    prefetch: false,
    icon: <Coins size={15} />,
  },
];

const DEVELOPER_MENU_ITEMS: NavMenuItem[] = [
  {
    label: "Documentation",
    description: "Architecture guides, core concepts, and workflow node specs.",
    href: "/docs",
    icon: <BookOpen size={15} />,
  },
  {
    label: "API Reference",
    description: "Gateway HTTP contracts, SSE streams, and error schemas.",
    href: "/docs/reference/api-reference",
    icon: <Braces size={15} />,
  },
  {
    label: "MCP Integration",
    description: "Connect Claude, Cursor, and Windsurf over Streamable HTTP.",
    href: "/app/mcp",
    prefetch: false,
    icon: <Plug size={15} />,
  },
  {
    label: "Solana Integration",
    description: "Devnet wallet signing, SPL transfers, and tx verification.",
    href: "/docs/solana-payments/solana-integration-overview",
    icon: <ShieldCheck size={15} />,
  },
  {
    label: "Quickstart",
    description: "Execute your first routed inference call in under two minutes.",
    href: "/docs/start-here/quickstart",
    icon: <Zap size={15} />,
  },
];

type HeroCmdKey = "curl" | "env" | "mcp";
type SetupCmdKey = "providers" | "env" | "mcp";
type ThemeMode = "light" | "dark";
type NodeId = "in" | "a" | "b" | "cmp" | "out";
type NodeState = "" | "run" | "ok";

interface NodeStatus {
  state: NodeState;
  win?: boolean;
  s1: string;
  s2: string;
}

const QUICKSTART_MODELS = [
  {
    key: "pollinations:openai-fast",
    providerId: "pollinations",
    modelId: "openai-fast",
    label: "Pollinations · openai-fast (keyless)",
    envKey: null as string | null,
  },
  {
    key: "openai:gpt-4.1-mini",
    providerId: "openai",
    modelId: "gpt-4.1-mini",
    label: "OpenAI · gpt-4.1-mini (OPENAI_API_KEY)",
    envKey: "OPENAI_API_KEY",
  },
  {
    key: "openai:gpt-4.1",
    providerId: "openai",
    modelId: "gpt-4.1",
    label: "OpenAI · gpt-4.1 (OPENAI_API_KEY)",
    envKey: "OPENAI_API_KEY",
  },
  {
    key: "groq:llama-3.3-70b-versatile",
    providerId: "groq",
    modelId: "llama-3.3-70b-versatile",
    label: "Groq · llama-3.3-70b-versatile (GROQ_API_KEY)",
    envKey: "GROQ_API_KEY",
  },
  {
    key: "groq:llama-3.1-8b-instant",
    providerId: "groq",
    modelId: "llama-3.1-8b-instant",
    label: "Groq · llama-3.1-8b-instant (GROQ_API_KEY)",
    envKey: "GROQ_API_KEY",
  },
] as const;

const HERO_CMD_LABELS: Record<HeroCmdKey, string> = {
  curl: "cURL",
  env: ".env.local",
  mcp: "MCP",
};

const SETUP_CMD_LABELS: Record<SetupCmdKey, string> = {
  providers: "Check providers",
  env: ".env.local",
  mcp: "MCP key",
};

function getHeroCmd(tab: HeroCmdKey, origin: string): string {
  if (tab === "curl") {
    return `curl -sS -X POST ${origin}/api/inference -H "Content-Type: application/json" -d '{"providerId":"pollinations","modelId":"openai-fast","prompt":"Hello"}'`;
  }
  if (tab === "env") {
    return 'export OPENAI_API_KEY="$OPENAI_API_KEY" GROQ_API_KEY="$GROQ_API_KEY" # optional; Pollinations is keyless';
  }
  return `curl -sS -X POST ${origin}/api/mcp -H "Authorization: Bearer $PACTLINE_API_KEY" -H "Content-Type: application/json" -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'`;
}

function getSetupCmd(tab: SetupCmdKey, origin: string): string {
  if (tab === "providers") {
    return `curl -sS ${origin}/api/providers`;
  }
  if (tab === "env") {
    return 'printf "OPENAI_API_KEY=%s\\nGROQ_API_KEY=%s\\n" "$OPENAI_API_KEY" "$GROQ_API_KEY" >> .env.local';
  }
  return 'export PACTLINE_API_KEY="<minted-key-from-/app/mcp>"';
}

interface QuickstartFile {
  hl: readonly number[];
  c: readonly string[];
}

function buildQuickstartData(
  origin: string,
  providerId: string,
  modelId: string,
  prompt: string,
) {
  const safePrompt = prompt.trim() || "Explain why measured p50 latency matters when routing LLM inference.";
  const payloadJson = JSON.stringify(
    {
      providerId,
      modelId,
      prompt: safePrompt,
      temperature: 0.6,
      maxTokens: 256,
    },
    null,
    2,
  );
  const compactPayload = JSON.stringify({
    providerId,
    modelId,
    prompt: safePrompt,
    temperature: 0.6,
    maxTokens: 256,
  });

  return {
    cURL: {
      files: {
        "inference.sh": {
          hl: [1, 2, 3],
          c: [
            `curl -sS -X POST "${origin}/api/inference" \\`,
            '  -H "Content-Type: application/json" \\',
            `  -d '${compactPayload.replace(/'/g, "'\\''")}'`,
          ],
        },
        "providers.sh": {
          hl: [1],
          c: [
            `curl -sS "${origin}/api/providers"`,
            "# Returns configured providers, models, and live probe latency",
          ],
        },
      } as Record<string, QuickstartFile>,
    },
    TypeScript: {
      files: {
        "inference.ts": {
          hl: [1, 4, 5, 6],
          c: [
            `const res = await fetch("${origin}/api/inference", {`,
            '  method: "POST",',
            '  headers: { "Content-Type": "application/json" },',
            `  body: JSON.stringify(${payloadJson.split("\n").join("\n  ")}),`,
            "});",
            "",
            "const data = await res.json();",
            "console.log(data.providerName, data.latencyMs, data.usage, data.text);",
          ],
        },
        "providers.ts": {
          hl: [1, 2],
          c: [
            `const res = await fetch("${origin}/api/providers");`,
            "const { providers } = await res.json();",
            "console.log(providers.map((p: { id: string; keyless: boolean }) => p));",
          ],
        },
      } as Record<string, QuickstartFile>,
    },
    Python: {
      files: {
        "inference.py": {
          hl: [5, 7, 10],
          c: [
            "import json, urllib.request",
            "",
            `url = "${origin}/api/inference"`,
            `payload = json.dumps(${compactPayload}).encode("utf-8")`,
            'req = urllib.request.Request(url, data=payload, headers={"Content-Type": "application/json"})',
            "",
            "with urllib.request.urlopen(req) as resp:",
            '    data = json.loads(resp.read().decode("utf-8"))',
            "",
            'print(data["providerName"], data["latencyMs"], data["text"])',
          ],
        },
        ".env.local": {
          hl: [1, 2, 3],
          c: [
            "# Optional server keys (Pollinations runs keyless without env vars)",
            'OPENAI_API_KEY="$OPENAI_API_KEY"',
            'GROQ_API_KEY="$GROQ_API_KEY"',
            'PACTLINE_API_KEY="$PACTLINE_API_KEY"  # Minted in /app/mcp for MCP clients',
          ],
        },
      } as Record<string, QuickstartFile>,
    },
    MCP: {
      files: {
        "mcp_client.json": {
          hl: [4, 5],
          c: [
            "{",
            '  "mcpServers": {',
            '    "pactline": {',
            `      "url": "${origin}/api/mcp",`,
            '      "headers": { "Authorization": "Bearer $PACTLINE_API_KEY" }',
            "    }",
            "  }",
            "}",
          ],
        },
        "tools_list.sh": {
          hl: [1, 2],
          c: [
            `curl -sS -X POST "${origin}/api/mcp" \\`,
            '  -H "Authorization: Bearer $PACTLINE_API_KEY" \\',
            '  -H "Content-Type: application/json" \\',
            '  -H "Accept: application/json, text/event-stream" \\',
            '  -d \'{"jsonrpc":"2.0","id":1,"method":"tools/list"}\'',
          ],
        },
      } as Record<string, QuickstartFile>,
    },
  };
}

type LangKey = "cURL" | "TypeScript" | "Python" | "MCP";

const INITIAL_NODES: Record<NodeId, { left: number; top: number }> = {
  in: { left: 110, top: 180 },
  a: { left: 330, top: 70 },
  b: { left: 320, top: 310 },
  cmp: { left: 590, top: 310 },
  out: { left: 730, top: 180 },
};

const INITIAL_STATUS: Record<NodeId, NodeStatus> = {
  in: { state: "", s1: "Explain the trade-offs between Rust…", s2: "Not run yet" },
  a: { state: "", s1: "OpenAI · gpt-4.1-mini", s2: "Not run yet" },
  b: { state: "", win: false, s1: "Anthropic · claude-haiku", s2: "Not run yet" },
  cmp: { state: "", s1: "2 providers connected", s2: "Not run yet" },
  out: { state: "", s1: "Final response", s2: "Not run yet" },
};

const EDGES: [NodeId, NodeId][] = [
  ["in", "a"],
  ["in", "b"],
  ["a", "cmp"],
  ["b", "cmp"],
  ["cmp", "out"],
];

const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function parseCssColor(rootEl: HTMLElement | null, name: string): [number, number, number] {
  if (!rootEl) return [116, 128, 255];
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
  return name === "--ac2" ? [220, 220, 232] : [116, 128, 255];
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

const MK_DATA = [
  {
    k: "p50 ms",
    r: [
      ["Meridian GPU", "/providers/meridian", "312 ms"],
      ["Tessera", "/providers/tessera", "297 ms"],
      ["Halcyon Compute", "/providers/halcyon", "388 ms"],
    ],
  },
  {
    k: "USDC",
    r: [
      ["Halcyon Compute", "/providers/halcyon", "0.54 / 1M"],
      ["Meridian GPU", "/providers/meridian", "0.62 / 1M"],
      ["Tessera", "/providers/tessera", "0.68 / 1M"],
    ],
  },
  {
    k: "uptime",
    r: [
      ["Meridian GPU", "/providers/meridian", "99.98%"],
      ["Tessera", "/providers/tessera", "99.95%"],
      ["Halcyon Compute", "/providers/halcyon", "99.91%"],
    ],
  },
  {
    k: "tok/s",
    r: [
      ["Tessera", "/providers/tessera", "118 tok/s"],
      ["Meridian GPU", "/providers/meridian", "104 tok/s"],
      ["Halcyon Compute", "/providers/halcyon", "86 tok/s"],
    ],
  },
] as const;

function buildAgentPrompt(origin: string): string {
  return [
    "# Pactline",
    "",
    "> Inference routing, parallel workflow execution, live provider probing, and Solana devnet USDC settlement.",
    `> Base URL: ${origin}`,
    `> Full llms.txt: ${origin}/llms.txt`,
    "",
    "## Key Web Routes",
    `- ${origin}/ — Product overview and architecture preview`,
    `- ${origin}/how-it-works — Architecture, parallel execution, and honest failure boundaries`,
    `- ${origin}/marketplace — Public inference provider catalog and live endpoint probe snapshots`,
    `- ${origin}/developers — Gateway HTTP, SSE workflow, and MCP integration reference`,
    `- ${origin}/pricing — Token catalog pricing and Solana USDC settlement structure`,
    `- ${origin}/docs — Full documentation`,
    `- ${origin}/login — Sign in to access the authenticated workspace`,
    `- ${origin}/app — Authenticated Pactline control plane`,
    `- ${origin}/app/mcp — MCP integration console and API key management`,
    "",
    "## API Endpoints",
    `- \`GET ${origin}/api/health\` — Service health status`,
    `- \`GET ${origin}/api/providers\` — Catalog providers and live health/latency probe snapshots`,
    `- \`POST ${origin}/api/inference\` — Execute inference against a provider/model (JSON: \`{"providerId":"pollinations","modelId":"openai-fast","prompt":"..."}\`)`,
    `- \`GET ${origin}/api/workflows\` — List saved visual workflows`,
    `- \`POST ${origin}/api/workflows/validate\` — Validate a DAG workflow graph`,
    `- \`POST ${origin}/api/workflows/execute\` — Execute a workflow graph (JSON or \`text/event-stream\`)`,
    `- \`GET ${origin}/api/payments/config\` — Solana devnet cluster, USDC mint, and treasury wallet status`,
    `- \`POST ${origin}/api/payments/verify\` — Verify an on-chain Solana devnet USDC settlement signature`,
    `- \`GET ${origin}/api/payments\` — List verified Solana devnet settlement receipts`,
    `- \`POST ${origin}/api/mcp\` — Model Context Protocol endpoint (\`Authorization: Bearer $PACTLINE_API_KEY\`)`,
    "",
    "## MCP Tools",
    "- `search_providers` — Filter providers and models by provider ID or capability",
    "- `compare_models` — Compare catalog token rates and measured execution statistics",
    "- `run_inference` — Run inference through the Pactline gateway",
    "- `get_usage` — Inspect recorded request usage and spend for the authenticated key owner",
  ].join("\n");
}

interface QuickstartExecutionResult {
  status: number;
  ok: boolean;
  latencyMs?: number;
  text?: string;
  error?: string;
  providerName?: string;
  modelId?: string;
  usage?: { promptTokens: number; completionTokens: number; totalTokens: number };
  cost?: { totalUsd: number };
  raw: unknown;
}

export function LandingPage() {
  const router = useRouter();
  const rootRef = useRef<HTMLDivElement>(null);
  const heroCanvasRef = useRef<HTMLCanvasElement>(null);
  const ctaCanvasRef = useRef<HTMLCanvasElement>(null);
  const wmCanvasRef = useRef<HTMLCanvasElement>(null);

  const [theme, setTheme] = useState<ThemeMode | null>(null);
  const [sysLight, setSysLight] = useState(false);
  const [origin, setOrigin] = useState("http://127.0.0.1:3000");
  const [mobMenuOpen, setMobMenuOpen] = useState(false);
  const [mobSubmenu, setMobSubmenu] = useState<NavMenuKey | null>("product");
  const [openNavMenu, setOpenNavMenu] = useState<NavMenuKey | null>(null);
  const navItemsRef = useRef<HTMLDivElement>(null);
  const productTriggerRef = useRef<HTMLAnchorElement>(null);
  const devTriggerRef = useRef<HTMLAnchorElement>(null);
  const megaPanelRef = useRef<HTMLDivElement>(null);
  const closeMenuTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [heroTab, setHeroTab] = useState<HeroCmdKey>("curl");
  const [setupTab, setSetupTab] = useState<SetupCmdKey>("providers");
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

  const [mkIdx, setMkIdx] = useState(0);
  const [ddHoverIdx, setDdHoverIdx] = useState(1);
  const [activeTab, setActiveTab] = useState("f1");

  const [lang, setLang] = useState<LangKey>("cURL");
  const [selectedFile, setSelectedFile] = useState<string>("inference.sh");
  const [qsModelKey, setQsModelKey] = useState<string>("pollinations:openai-fast");
  const [qsPrompt, setQsPrompt] = useState<string>(
    "Explain in two concise sentences why measured p50 latency matters when routing LLM inference.",
  );
  const [qsRunning, setQsRunning] = useState(false);
  const [qsRespView, setQsRespView] = useState<"parsed" | "json">("parsed");
  const [qsResult, setQsResult] = useState<QuickstartExecutionResult | null>(null);

  const [solWord, setSolWord] = useState("Solana.");
  const [solHot, setSolHot] = useState(false);
  const solBusyRef = useRef(false);

  // Terminal animations state
  const term1ElRef = useRef<HTMLDivElement>(null);
  const term2ElRef = useRef<HTMLDivElement>(null);
  const [term1CmdLen, setTerm1CmdLen] = useState<number>(44);
  const [term1Stage, setTerm1Stage] = useState<number>(6);
  const [term1Typing, setTerm1Typing] = useState(false);

  const [term2CmdLen, setTerm2CmdLen] = useState<number>(41);
  const [term2Stage, setTerm2Stage] = useState<number>(6);
  const [term2Typing, setTerm2Typing] = useState(false);

  // Node editor state & refs
  const nedWrapRef = useRef<HTMLDivElement>(null);
  const nedRef = useRef<HTMLDivElement>(null);
  const wiresSvgRef = useRef<SVGSVGElement>(null);
  const nodeRefs = useRef<Record<NodeId, HTMLDivElement | null>>({
    in: null,
    a: null,
    b: null,
    cmp: null,
    out: null,
  });
  const pathRefs = useRef<(SVGPathElement | null)[]>([]);
  const scaleRef = useRef(1);
  const [nodePos, setNodePos] = useState<Record<NodeId, { left: number; top: number }>>(INITIAL_NODES);
  const [draggingId, setDraggingId] = useState<NodeId | null>(null);
  const [nodeStatus, setNodeStatus] = useState<Record<NodeId, NodeStatus>>(INITIAL_STATUS);
  const [edgeStates, setEdgeStates] = useState<Array<"" | "on" | "done">>(["", "", "", "", ""]);
  const runGenRef = useRef(0);
  const runCycleRef = useRef<(() => void) | null>(null);

  const effectiveTheme: ThemeMode = theme ?? (sysLight ? "light" : "dark");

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

  // Read origin, saved theme & system preference on mount
  useEffect(() => {
    if (typeof window !== "undefined" && window.location?.origin) {
      setOrigin(window.location.origin);
    }
    try {
      const saved = localStorage.getItem("pl-theme");
      if (saved === "light" || saved === "dark") {
        setTheme(saved);
      }
    } catch {
      // ignore
    }
    const mq = window.matchMedia?.("(prefers-color-scheme: light)");
    if (mq) {
      setSysLight(mq.matches);
      const onChange = (e: MediaQueryListEvent) => setSysLight(e.matches);
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    }
  }, []);

  const toggleTheme = useCallback(() => {
    const next: ThemeMode = effectiveTheme === "dark" ? "light" : "dark";
    setTheme(next);
    try {
      localStorage.setItem("pl-theme", next);
    } catch {
      // ignore
    }
  }, [effectiveTheme]);

  // Global Cmd+K / Ctrl+K shortcut, dropdown dismissal & prefetch /app for morph transition
  useEffect(() => {
    router.prefetch("/app");
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        router.push("/app/marketplace");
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
          setOpenNavMenu("developers");
          devTriggerRef.current?.focus();
        }
      } else if (e.key === "ArrowLeft") {
        if (menu === "developers" && openNavMenu === "developers") {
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
        return w * m * 0.9;
      },
      125,
    );

    setupDither(
      ctaCanvasRef.current,
      5,
      (u, v, t, a) => {
        const x = u * a * 6;
        const y = v * 5;
        const w = (Math.sin(x * 1.4 - t * 0.6 + Math.sin(y * 2 + t * 0.4) * 1.4) + 1) / 2;
        const m = Math.pow(v, 1.6) * (0.55 + 0.45 * smoothstep(0, 0.5, Math.abs(u - 0.5) * 2 + 0.15));
        return w * m * 1.05;
      },
      140,
    );

    return () => {
      cleanups.forEach((fn) => fn());
    };
  }, [effectiveTheme]);

  // Footer wordmark dithered canvas (#wm)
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

      const txt = "PACTLINE";
      let fs = ROWS / 0.72;
      let widths: number[] = [];
      let totalW = 0;
      for (let attempt = 0; attempt < 8; attempt++) {
        o.font = `600 ${fs}px "Geist", "Inter", "Helvetica Neue", Arial, sans-serif`;
        widths = Array.from(txt).map((ch) => o.measureText(ch).width);
        totalW = widths.reduce((sum, w) => sum + w, 0);
        if (totalW <= COLS - 10) break;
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
      // Keep canvas clean if font or 2d context is temporarily unavailable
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
  }, [drawWordmark, effectiveTheme]);

  // Solana word scramble + shimmer
  const triggerScramble = useCallback(() => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
    if (solBusyRef.current || reduce) return;
    solBusyRef.current = true;
    const finalWord = "Solana.";
    const chars = "01$#▯◇+*/<>";
    const steps = finalWord.length * 3;
    let n = 0;

    const tick = () => {
      let out = "";
      for (let i = 0; i < finalWord.length; i++) {
        out += i < n / 3 ? finalWord[i] : chars[Math.floor(Math.random() * chars.length)];
      }
      setSolWord(out);
      n++;
      if (n <= steps) {
        setTimeout(tick, 38);
      } else {
        setSolWord(finalWord);
        solBusyRef.current = false;
        setSolHot(false);
        requestAnimationFrame(() => setSolHot(true));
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

  // Terminal typers (#term1 once, #term2 loop)
  useEffect(() => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
    if (reduce) {
      setTerm1CmdLen(44);
      setTerm1Stage(6);
      setTerm1Typing(false);
      setTerm2CmdLen(41);
      setTerm2Stage(6);
      setTerm2Typing(false);
      return;
    }

    const timers: Array<ReturnType<typeof setTimeout>> = [];
    let term1Started = false;
    let term2Started = false;
    let alive = true;

    const runTerm1 = () => {
      const cmd = "curl -sS -X POST /api/inference -d @run.json";
      setTerm1CmdLen(0);
      setTerm1Stage(0);
      setTerm1Typing(true);
      let n = 0;
      const typeChar = () => {
        if (!alive) return;
        n++;
        setTerm1CmdLen(n);
        if (n < cmd.length) {
          timers.push(setTimeout(typeChar, 26));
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
                  timers.push(setTimeout(advance, s === 2 ? 80 : s === 6 ? 60 : 110));
                }
              };
              advance();
            }, 260),
          );
        }
      };
      typeChar();
    };

    const runTerm2 = () => {
      const cmd = "curl -sS -X POST /api/marketplace/ingest";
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
                  timers.push(setTimeout(advance, s === 5 ? 200 : 420));
                } else {
                  timers.push(setTimeout(runTerm2, 3200));
                }
              };
              advance();
            }, 260),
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

  // Edge path helper for Node Editor
  const getEdgePaths = useCallback(() => {
    return EDGES.map(([fromId, toId]) => {
      const aEl = nodeRefs.current[fromId];
      const bEl = nodeRefs.current[toId];
      const aW = aEl ? aEl.offsetWidth : 168;
      const aH = aEl ? aEl.offsetHeight : 80;
      const bH = bEl ? bEl.offsetHeight : 80;
      const x1 = nodePos[fromId].left + aW;
      const y1 = nodePos[fromId].top + aH / 2;
      const x2 = nodePos[toId].left - 1;
      const y2 = nodePos[toId].top + bH / 2;
      const dx = Math.max(70, Math.abs(x2 - x1) * 0.5);
      return `M${x1} ${y1} C${x1 + dx} ${y1} ${x2 - dx} ${y2} ${x2} ${y2}`;
    });
  }, [nodePos]);

  const edgePaths = useMemo(() => getEdgePaths(), [getEdgePaths]);

  // Fit scale-to-width on nedwrap
  useEffect(() => {
    const wrap = nedWrapRef.current;
    const ned = nedRef.current;
    if (!wrap || !ned) return;
    let raf = 0;
    const fit = () => {
      const width = wrap.clientWidth || wrap.getBoundingClientRect().width;
      if (width <= 0) {
        raf = requestAnimationFrame(fit);
        return;
      }
      const scale = width / 1000;
      scaleRef.current = scale;
      ned.style.transform = `scale(${scale})`;
      wrap.style.height = `${470 * scale}px`;
    };
    fit();
    window.addEventListener("resize", fit);
    const ro = new ResizeObserver(fit);
    ro.observe(wrap);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", fit);
      ro.disconnect();
    };
  }, []);

  // Pointer drag for nodes
  const dragInfoRef = useRef<{
    id: NodeId;
    sx: number;
    sy: number;
    ox: number;
    oy: number;
  } | null>(null);

  const handleNodePointerDown = (id: NodeId, e: React.PointerEvent<HTMLDivElement>) => {
    const el = nodeRefs.current[id];
    if (!el) return;
    el.setPointerCapture(e.pointerId);
    setDraggingId(id);
    dragInfoRef.current = {
      id,
      sx: e.clientX,
      sy: e.clientY,
      ox: nodePos[id].left,
      oy: nodePos[id].top,
    };
  };

  const handleNodePointerMove = (id: NodeId, e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragInfoRef.current;
    if (!d || d.id !== id) return;
    const el = nodeRefs.current[id];
    const w = el ? el.offsetWidth : 168;
    const h = el ? el.offsetHeight : 80;
    const scale = scaleRef.current || 1;
    const x = d.ox + (e.clientX - d.sx) / scale;
    const y = d.oy + (e.clientY - d.sy) / scale;
    setNodePos((prev) => ({
      ...prev,
      [id]: {
        left: Math.max(8, Math.min(1000 - w - 8, x)),
        top: Math.max(8, Math.min(470 - h - 8, y)),
      },
    }));
  };

  const handleNodePointerUp = () => {
    dragInfoRef.current = null;
    setDraggingId(null);
  };

  // Node pipeline execution timeline
  useEffect(() => {
    const wrap = nedWrapRef.current;
    const svg = wiresSvgRef.current;
    if (!wrap || !svg) return;
    const NS = "http://www.w3.org/2000/svg";
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

    const timers: Array<ReturnType<typeof setTimeout>> = [];
    const wait = (ms: number, g: number) =>
      new Promise<boolean>((res) => {
        timers.push(setTimeout(() => res(g === runGenRef.current), ms));
      });

    const clearPackets = () => {
      svg.querySelectorAll(".pk").forEach((c) => c.remove());
    };

    const packet = (edgeIdx: number, dur: number, g: number) =>
      new Promise<boolean>((res) => {
        const p = pathRefs.current[edgeIdx];
        if (!p) {
          res(false);
          return;
        }
        const L = p.getTotalLength();
        const c = document.createElementNS(NS, "circle");
        c.setAttribute("r", "4.5");
        c.setAttribute("class", "pk");
        svg.appendChild(c);
        setEdgeStates((prev) => prev.map((v, idx) => (idx === edgeIdx ? "on" : v)));
        const t0 = performance.now();
        const frame = (t: number) => {
          if (g !== runGenRef.current) {
            c.remove();
            res(false);
            return;
          }
          const k = Math.min(1, (t - t0) / dur);
          const pt = p.getPointAtLength(L * k);
          c.setAttribute("cx", String(pt.x));
          c.setAttribute("cy", String(pt.y));
          if (k < 1) {
            requestAnimationFrame(frame);
          } else {
            c.remove();
            setEdgeStates((prev) => prev.map((v, idx) => (idx === edgeIdx ? "done" : v)));
            res(true);
          }
        };
        requestAnimationFrame(frame);
      });

    const cycle = async () => {
      const g = ++runGenRef.current;
      timers.forEach(clearTimeout);
      timers.length = 0;
      clearPackets();

      if (reduce) {
        setNodeStatus({
          in: { state: "ok", s1: INITIAL_STATUS.in.s1, s2: "42 tokens" },
          a: { state: "ok", s1: INITIAL_STATUS.a.s1, s2: "388 ms · $0.0034" },
          b: { state: "ok", win: true, s1: INITIAL_STATUS.b.s1, s2: "312 ms · $0.0041" },
          cmp: { state: "ok", s1: "2 providers compared", s2: "Winner: Provider B" },
          out: { state: "ok", s1: "Final response", s2: "Ready · 312 ms" },
        });
        setEdgeStates(["done", "done", "done", "done", "done"]);
        return;
      }

      setNodeStatus(INITIAL_STATUS);
      setEdgeStates(["", "", "", "", ""]);

      if (!(await wait(1000, g))) return;
      setNodeStatus((prev) => ({
        ...prev,
        in: { ...prev.in, state: "run", s2: "Reading prompt…" },
      }));
      if (!(await wait(600, g))) return;
      setNodeStatus((prev) => ({
        ...prev,
        in: { ...prev.in, state: "ok", s2: "42 tokens" },
      }));

      let r = await Promise.all([packet(0, 800, g), packet(1, 900, g)]);
      if (!r[0] || !r[1]) return;

      setNodeStatus((prev) => ({
        ...prev,
        a: { ...prev.a, state: "run", s2: "Running…" },
        b: { ...prev.b, state: "run", s2: "Running…" },
      }));
      if (!(await wait(1100, g))) return;

      setNodeStatus((prev) => ({
        ...prev,
        b: { ...prev.b, state: "ok", s2: "312 ms · $0.0041" },
      }));
      if (!(await wait(450, g))) return;

      setNodeStatus((prev) => ({
        ...prev,
        a: { ...prev.a, state: "ok", s2: "388 ms · $0.0034" },
      }));

      r = await Promise.all([packet(2, 800, g), packet(3, 700, g)]);
      if (!r[0] || !r[1]) return;

      setNodeStatus((prev) => ({
        ...prev,
        cmp: { state: "run", s1: "Scoring latency and cost", s2: "Comparing…" },
      }));
      if (!(await wait(1000, g))) return;

      setNodeStatus((prev) => ({
        ...prev,
        b: { ...prev.b, win: true },
        cmp: { state: "ok", s1: "2 providers compared", s2: "Winner: Provider B" },
      }));

      if (!(await packet(4, 900, g))) return;

      setNodeStatus((prev) => ({
        ...prev,
        out: { state: "ok", s1: "Final response saved", s2: "Ready · 312 ms" },
      }));

      if (!(await wait(4200, g))) return;
      cycle();
    };

    runCycleRef.current = cycle;
    let started = false;
    const io = new IntersectionObserver(
      (es) => {
        if (es[0]?.isIntersecting && !started) {
          started = true;
          cycle();
        }
      },
      { threshold: 0.25 },
    );
    io.observe(wrap);

    return () => {
      runGenRef.current++;
      timers.forEach(clearTimeout);
      clearPackets();
      io.disconnect();
    };
  }, []);

  const usageBars = useMemo(
    () =>
      Array.from({ length: 30 }, (_, i) => ({
        dim: i > 25,
        height: `${40 + Math.round(60 * Math.abs(Math.sin(i * 1.3 + 2)))}%`,
      })),
    [],
  );

  const selectedModel = useMemo(
    () => QUICKSTART_MODELS.find((m) => m.key === qsModelKey) ?? QUICKSTART_MODELS[0],
    [qsModelKey],
  );

  const qsData = useMemo(
    () => buildQuickstartData(origin, selectedModel.providerId, selectedModel.modelId, qsPrompt),
    [origin, selectedModel.providerId, selectedModel.modelId, qsPrompt],
  );

  const langFiles = Object.keys(qsData[lang].files);
  const currentFileName = langFiles.includes(selectedFile) ? selectedFile : langFiles[0];
  const currentFileData = qsData[lang].files[currentFileName];

  const themeIcon =
    effectiveTheme === "dark" ? (
      <svg viewBox="0 0 16 16" strokeWidth="1.3" strokeLinecap="round">
        <circle cx="8" cy="8" r="3" />
        <path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1" />
      </svg>
    ) : (
      <svg viewBox="0 0 16 16" strokeWidth="1.3" strokeLinejoin="round">
        <path d="M13.5 9.5A5.5 5.5 0 0 1 6.5 2.5a5.5 5.5 0 1 0 7 7z" />
      </svg>
    );

  const themeTitle = effectiveTheme === "dark" ? "Switch to light mode" : "Switch to dark mode";

  const heroCmdText = useMemo(() => getHeroCmd(heroTab, origin), [heroTab, origin]);
  const setupCmdText = useMemo(() => getSetupCmd(setupTab, origin), [setupTab, origin]);

  const copyHeroCmd = () => {
    copyText(heroCmdText);
  };

  const copySetupCmd = () => {
    copyText(setupCmdText);
  };

  const runQuickstartInference = useCallback(async () => {
    const trimmedPrompt = qsPrompt.trim();
    if (!trimmedPrompt) {
      say("Enter a prompt first");
      return;
    }
    setQsRunning(true);
    try {
      const response = await fetch("/api/inference", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          providerId: selectedModel.providerId,
          modelId: selectedModel.modelId,
          prompt: trimmedPrompt,
          temperature: 0.6,
          maxTokens: 256,
        }),
      });
      const payload = (await response.json().catch(() => null)) as Record<string, unknown> | null;
      if (response.ok && payload) {
        setQsResult({
          status: response.status,
          ok: true,
          latencyMs: typeof payload.latencyMs === "number" ? payload.latencyMs : undefined,
          text: typeof payload.text === "string" ? payload.text : "",
          providerName: typeof payload.providerName === "string" ? payload.providerName : selectedModel.providerId,
          modelId: typeof payload.modelId === "string" ? payload.modelId : selectedModel.modelId,
          usage:
            payload.usage && typeof payload.usage === "object"
              ? (payload.usage as { promptTokens: number; completionTokens: number; totalTokens: number })
              : undefined,
          cost:
            payload.cost && typeof payload.cost === "object"
              ? (payload.cost as { totalUsd: number })
              : undefined,
          raw: payload,
        });
      } else {
        setQsResult({
          status: response.status,
          ok: false,
          latencyMs: payload && typeof payload.latencyMs === "number" ? payload.latencyMs : undefined,
          error:
            payload && typeof payload.error === "string"
              ? payload.error
              : `Request failed with HTTP ${response.status}`,
          raw: payload ?? { error: `HTTP ${response.status}` },
        });
      }
    } catch (err) {
      setQsResult({
        status: 0,
        ok: false,
        error: err instanceof Error ? err.message : "Network error",
        raw: { error: err instanceof Error ? err.message : String(err) },
      });
    } finally {
      setQsRunning(false);
    }
  }, [qsPrompt, say, selectedModel.modelId, selectedModel.providerId]);

  const scrollToQuickstart = useCallback((e?: React.MouseEvent<HTMLElement>, autoRun = false) => {
    if (e) e.preventDefault();
    const el = document.getElementById("quickstart");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
      if (typeof window !== "undefined" && window.history?.replaceState) {
        window.history.replaceState(null, "", "#quickstart");
      }
    }
    if (autoRun) {
      void runQuickstartInference();
    }
  }, [runQuickstartInference]);

  return (
    <div className="pl-landing" ref={rootRef} data-pl-theme={theme ?? undefined}>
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
            <path
              d="M8 4.5v7M10 6.2C9.6 5.6 8.9 5.4 8 5.4c-1.1 0-1.9.5-1.9 1.3S7 7.7 8 8c1 .3 1.9.7 1.9 1.4S9.1 10.6 8 10.6c-.9 0-1.6-.3-2-.9"
              strokeLinecap="round"
            />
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
          <symbol id="i-moon" viewBox="0 0 16 16" fill="none" strokeWidth="1.3" strokeLinejoin="round">
            <path d="M13.5 9.5A5.5 5.5 0 0 1 6.5 2.5a5.5 5.5 0 1 0 7 7z" />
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
          <symbol id="i-gh" viewBox="0 0 16 16">
            <path
              fill="currentColor"
              d="M8 .2a8 8 0 0 0-2.5 15.6c.4.1.5-.2.5-.4v-1.4c-2.2.5-2.7-1-2.7-1-.4-.9-.9-1.2-.9-1.2-.7-.5.1-.5.1-.5.8.1 1.2.8 1.2.8.7 1.2 1.9.9 2.3.7.1-.5.3-.9.5-1.1-1.8-.2-3.6-.9-3.6-4 0-.9.3-1.6.8-2.1-.1-.2-.4-1 .1-2.1 0 0 .7-.2 2.2.8a7.6 7.6 0 0 1 4 0c1.5-1 2.2-.8 2.2-.8.4 1.1.2 1.9.1 2.1.5.6.8 1.3.8 2.1 0 3.1-1.9 3.8-3.6 4 .3.3.5.8.5 1.5v2.2c0 .2.1.5.5.4A8 8 0 0 0 8 .2z"
            />
          </symbol>
          <symbol id="logo" viewBox="0 0 20 20">
            <g fill="currentColor">
              <rect x="1" y="2" width="18" height="3.4" rx=".6" />
              <rect x="1" y="8.3" width="11" height="3.4" rx=".6" />
              <rect x="14" y="8.3" width="5" height="3.4" rx=".6" />
              <rect x="1" y="14.6" width="18" height="3.4" rx=".6" opacity=".55" />
            </g>
          </symbol>
        </defs>
      </svg>

      <div className="wrap">
        <div className="banner">
          <span className="tag">LATEST</span>
          <b>v0.4.2</b>
          <span>USDC settlement on Solana mainnet-beta ↗</span>
        </div>

        <header className="nav">
          <Link className="logo" href="/">
            <svg className="mark">
              <use href="#logo" />
            </svg>
            <span className="slash">/</span>
            <span>
              pactline<span>/inference</span>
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
                href="/app/workspace"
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
                Product
                <ChevronDown className="nav-dd-chev" aria-hidden="true" />
              </Link>
            </div>

            <Link
              href="/app/marketplace"
              prefetch={false}
              onMouseEnter={() => setOpenNavMenu(null)}
            >
              <i>02 /</i>
              <svg fill="none">
                <use href="#i-book" />
              </svg>
              Marketplace
            </Link>

            <div className="nav-dd" onMouseEnter={() => openDropdownMenu("developers")}>
              <Link
                ref={devTriggerRef}
                href="/docs"
                className="nav-dd-trigger"
                aria-expanded={openNavMenu === "developers"}
                aria-haspopup="true"
                aria-controls="nav-mega-developers"
                onFocus={() => openDropdownMenu("developers")}
                onClick={() => setOpenNavMenu(null)}
                onKeyDown={(e) => handleNavTriggerKeyDown("developers", e)}
              >
                <i>03 /</i>
                <svg fill="none">
                  <use href="#i-term" />
                </svg>
                Developers
                <ChevronDown className="nav-dd-chev" aria-hidden="true" />
              </Link>
            </div>

            <Link href="/docs" onMouseEnter={() => setOpenNavMenu(null)}>
              <i>04 /</i>
              <svg fill="none">
                <use href="#i-plug" />
              </svg>
              Documentation
            </Link>

            {openNavMenu === "product" ? (
              <div
                id="nav-mega-product"
                ref={megaPanelRef}
                className="nav-mega"
                role="region"
                aria-label="Product navigation"
                onMouseEnter={cancelCloseNavMenu}
                onKeyDown={(e) => handleMegaPanelKeyDown("product", e)}
              >
                <div className="nav-mega-col">
                  <div className="nav-mega-label">
                    <span>Product Suite</span>
                    <span>4 Modules</span>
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
                    <span className="nav-mega-spot-kicker">Control Plane</span>
                    <div className="nav-mega-spot-title">
                      Visual orchestration from prompt to settlement.
                    </div>
                    <p className="nav-mega-spot-desc">
                      Fan out identical prompts concurrently, score measured latency, and verify
                      devnet USDC deltas.
                    </p>
                  </div>
                  <div className="nav-mega-spot-preview">
                    <div>
                      <b>DAG</b> Prompt → Parallel → Router
                    </div>
                    <div>
                      <b>SLA</b> Verified on Solana Devnet
                    </div>
                  </div>
                  <Link
                    href="/app/workspace/smart-inference-route"
                    prefetch={false}
                    className="nav-mega-spot-cta"
                    onClick={() => setOpenNavMenu(null)}
                  >
                    <span>Open Smart Route</span>
                    <ArrowRight size={13} aria-hidden="true" />
                  </Link>
                </div>
              </div>
            ) : null}

            {openNavMenu === "developers" ? (
              <div
                id="nav-mega-developers"
                ref={megaPanelRef}
                className="nav-mega is-dev"
                role="region"
                aria-label="Developers navigation"
                onMouseEnter={cancelCloseNavMenu}
                onKeyDown={(e) => handleMegaPanelKeyDown("developers", e)}
              >
                <div className="nav-mega-col">
                  <div className="nav-mega-label">
                    <span>Developer Surface</span>
                    <span>Docs · SDK · MCP</span>
                  </div>
                  <div className="nav-mega-grid">
                    {DEVELOPER_MENU_ITEMS.map((item) => (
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
                    <span className="nav-mega-spot-kicker">Streamable HTTP</span>
                    <div className="nav-mega-spot-title">Pactline MCP Server</div>
                    <p className="nav-mega-spot-desc">
                      Connect Claude, Cursor, Windsurf, or Claude Code with scoped bearer API keys.
                    </p>
                  </div>
                  <div className="nav-mega-spot-preview">
                    <div>
                      <b>POST</b> /api/mcp
                    </div>
                    <div>search_providers · run_inference</div>
                  </div>
                  <Link
                    href="/app/mcp"
                    prefetch={false}
                    className="nav-mega-spot-cta"
                    onClick={() => setOpenNavMenu(null)}
                  >
                    <span>Open MCP Console</span>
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
            Launch App{" "}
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
            onClick={() =>
              setMobSubmenu((cur) => (cur === "product" ? null : "product"))
            }
          >
            <span>Product</span>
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

          <Link
            href="/app/marketplace"
            prefetch={false}
            onClick={() => setMobMenuOpen(false)}
          >
            Marketplace
          </Link>

          <button
            type="button"
            className="mob-dd-btn"
            aria-expanded={mobSubmenu === "developers"}
            onClick={() =>
              setMobSubmenu((cur) => (cur === "developers" ? null : "developers"))
            }
          >
            <span>Developers</span>
            <ChevronDown size={14} aria-hidden="true" />
          </button>
          {mobSubmenu === "developers" ? (
            <div className="mob-dd-panel">
              {DEVELOPER_MENU_ITEMS.map((item) => (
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
              Launch App
            </Link>
          </div>
        </div>

        <section className="hero" id="top">
          <canvas className="dcv" id="hd" ref={heroCanvasRef} aria-hidden="true" />
          <h1>
            <span className="rb ic" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <rect x="6" y="6" width="12" height="12" rx="2" />
                <path
                  className="pin"
                  d="M9 2.5v3M15 2.5v3M9 18.5v3M15 18.5v3M2.5 9h3M2.5 15h3M18.5 9h3M18.5 15h3"
                />
                <path d="M10 10h4v4h-4z" />
              </svg>
            </span>
            Inference that just
            <br />
            <span className="rb coin" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="8.5" />
                <path d="M12 7v10M14.5 9.2c-.5-.8-1.4-1.2-2.5-1.2-1.5 0-2.6.8-2.6 1.9s1.1 1.6 2.6 2 2.6.9 2.6 2-1.1 1.9-2.6 1.9c-1.2 0-2.1-.4-2.7-1.2" />
              </svg>
            </span>
            settles on{" "}
            <span className="rb sl" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path className="b1" d="M7 5h13.5l-3.5 4H3.5z" />
                <path className="b2" d="M3.5 10.2H17l3.5 4H7z" transform="translate(0 0)" />
                <path className="b3" d="M7 15.5h13.5L17 19.5H3.5z" />
              </svg>
            </span>
            <span className={`sel${solHot ? " hot" : ""}`} id="solsel" onMouseEnter={triggerScramble}>
              <span className="solw" id="solw">
                {solWord}
              </span>
            </span>
          </h1>
          <p className="sub">
            Compare providers by measured speed and price. Pay in USDC. One gateway, visual pipelines, and an{" "}
            <b>MCP server</b> built in for your agents.
          </p>
          <div className="ctas">
            <a className="btn w" href="#quickstart" onClick={(e) => scrollToQuickstart(e)}>
              Get started{" "}
              <svg fill="none">
                <use href="#i-arrow" />
              </svg>
            </a>
            <button type="button" className="agent" onClick={() => copyText(buildAgentPrompt(origin))}>
              <span className="ic">
                <span>
                  <svg viewBox="0 0 16 16">
                    <use href="#i-spark" />
                  </svg>
                </span>
                <span>
                  <svg viewBox="0 0 16 16">
                    <circle cx="8" cy="8" r="5.5" />
                    <path d="M8 2.5v11M2.5 8h11" opacity=".6" />
                  </svg>
                </span>
                <span>
                  <svg viewBox="0 0 16 16">
                    <path d="M8 1.8l5.5 3.2v6L8 14.2 2.5 11V5z M8 8v6.2M2.5 5L8 8l5.5-3" />
                  </svg>
                </span>
              </span>
              <span className="t">
                Copy agent prompt{" "}
                <svg viewBox="0 0 16 16" fill="none">
                  <use href="#i-copy" />
                </svg>
              </span>
            </button>
          </div>
          <div className="install" data-install>
            <div className="pm">
              {(["curl", "env", "mcp"] as HeroCmdKey[]).map((tab) => (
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
                Run live ↓
              </button>
            </div>
            <div className="cmd">
              <span className="s">$</span>
              <span className="c">{heroCmdText}</span>
              <button type="button" className="cp" aria-label="Copy command" onClick={copyHeroCmd}>
                <svg fill="none" viewBox="0 0 16 16">
                  <use href="#i-copy" />
                </svg>
              </button>
            </div>
          </div>
          <div className="stacks">
            <span>
              <svg viewBox="0 0 16 16">
                <path d="M3 4h10M3 8h10M3 12h10" strokeLinecap="round" />
              </svg>
              Solana
            </span>
            <span>
              <svg viewBox="0 0 16 16">
                <circle cx="8" cy="8" r="5.5" />
                <path
                  d="M8 5v6M6.2 6.5C6.5 5.9 7.1 5.7 8 5.7s1.5.4 1.5 1-.6.9-1.5 1.1-1.6.5-1.6 1.1.7 1.1 1.6 1.1c.8 0 1.4-.2 1.7-.8"
                  strokeLinecap="round"
                />
              </svg>
              USDC
            </span>
            <span>
              <svg viewBox="0 0 16 16">
                <path d="M5.5 4L2 8l3.5 4M10.5 4L14 8l-3.5 4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              TypeScript
            </span>
            <span>
              <svg viewBox="0 0 16 16">
                <path d="M8 2.5c-3 0-2.5 1.5-2.5 1.5v1.5H8v.5H3.5S2 6 2 8.5s1.3 2.5 1.3 2.5H5V9.5s0-1.5 1.5-1.5h2.5s1.5 0 1.5-1.5V4s.2-1.5-2.5-1.5z M8 13.5c3 0 2.5-1.5 2.5-1.5v-1.5H8V10h4.5S14 10 14 7.5 12.7 5 12.7 5H11v1.5s0 1.5-1.5 1.5H7s-1.5 0-1.5 1.5V12s-.2 1.5 2.5 1.5z" />
              </svg>
              Python
            </span>
            <span>
              <svg viewBox="0 0 16 16">
                <path d="M2 5l3 3-3 3M7 12h7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              REST
            </span>
            <span>
              <svg viewBox="0 0 16 16">
                <use href="#i-plug" />
              </svg>
              MCP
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
                  /app/marketplace
                </div>
              </div>
              <div className="app">
                <aside className="side">
                  <div className="crumb">
                    <span>HOME &nbsp;/&nbsp; ◫ MARKETPLACE</span>
                    <svg fill="none">
                      <use href="#i-panel" />
                    </svg>
                  </div>
                  <div className="sbox">
                    <svg fill="none">
                      <use href="#i-search" />
                    </svg>
                    Search
                    <kbd>⌘</kbd>
                    <kbd>K</kbd>
                    <span className="chip" style={{ left: "170px", top: "40px" }}>
                      ⌘K search
                    </span>
                  </div>
                  <div className="rel">
                    <b>⌥ devnet / http + mcp</b>
                    <br />
                    Compare measured provider probes, run gateway calls, and verify devnet USDC settlements.
                    <div style={{ marginTop: "12px", color: "var(--t1)" }}>▦ Open the marketplace</div>
                    <div style={{ color: "var(--t1)", marginTop: "4px" }}>∿ Score your providers</div>
                  </div>
                  <nav style={{ marginTop: "6px" }}>
                    <Link href="/app/marketplace" className="on">
                      <svg fill="none">
                        <use href="#i-book" />
                      </svg>
                      Marketplace
                    </Link>
                    <Link href="/app/gateway/playground">
                      <svg fill="none">
                        <use href="#i-spark" />
                      </svg>
                      Playground
                    </Link>
                    <Link href="/app/gateway">
                      <svg fill="none">
                        <use href="#i-term" />
                      </svg>
                      Gateway
                    </Link>
                    <Link href="/app/workspace">
                      <svg fill="none">
                        <use href="#i-flow" />
                      </svg>
                      Pipelines<em>›</em>
                    </Link>
                    <Link href="/app/settlement">
                      <svg fill="none">
                        <use href="#i-coin" />
                      </svg>
                      Settlement
                    </Link>
                    <Link href="/app/activity">
                      <svg fill="none">
                        <use href="#i-grid" />
                      </svg>
                      Usage &amp; costs
                    </Link>
                    <Link href="/app/settings">
                      <svg fill="none">
                        <use href="#i-lock" />
                      </svg>
                      API keys
                    </Link>
                    <Link href="/app/marketplace">
                      <svg fill="none">
                        <use href="#i-plug" />
                      </svg>
                      Providers<em>›</em>
                    </Link>
                  </nav>
                </aside>
                <div className="main">
                  <span className="h sel">Marketplace</span>
                  <span className="chip" style={{ left: "230px", top: "76px" }}>
                    live benchmarks
                  </span>
                  <div className="lead" style={{ marginTop: "34px", borderBottom: "1px solid var(--line)" }}>
                    Compare inference providers by measured latency, price, and uptime.
                  </div>
                  <div className="acts">
                    <button
                      type="button"
                      className="sel"
                      onClick={() => void copyText(getHeroCmd("curl", origin))}
                    >
                      <svg fill="none">
                        <use href="#i-copy" />
                      </svg>
                      Copy cURL
                    </button>
                    <span className="sel">
                      Run in{" "}
                      <svg fill="none" style={{ marginLeft: "2px" }}>
                        <use href="#i-chev" />
                      </svg>
                    </span>
                  </div>
                  <span className="chip" style={{ right: "24px", top: "158px" }}>
                    Quote · Pay · Replay
                  </span>
                  <p style={{ marginTop: "34px" }}>
                    Pick a model, see who serves it, and what each provider actually delivered in the last hour. Every
                    figure comes from live probes, not a rate card.
                  </p>
                  <h3 className="q">Why Pactline?</h3>
                  <table className="tbl">
                    <thead>
                      <tr>
                        <th>Provider</th>
                        <th>Model</th>
                        <th className="num">p50 latency</th>
                        <th className="num">USDC / 1M tok</th>
                        <th className="num">Uptime</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>Meridian GPU</td>
                        <td>llama-3.3-70b</td>
                        <td className="num">312 ms</td>
                        <td className="num">0.62</td>
                        <td className="num">99.98%</td>
                        <td>
                          <span className="pill">Live</span>
                        </td>
                      </tr>
                      <tr>
                        <td>Halcyon Compute</td>
                        <td>llama-3.3-70b</td>
                        <td className="num">388 ms</td>
                        <td className="num">0.54</td>
                        <td className="num">99.91%</td>
                        <td>
                          <span className="pill">Live</span>
                        </td>
                      </tr>
                      <tr>
                        <td>Quarry Labs</td>
                        <td>mixtral-8x22b</td>
                        <td className="num">441 ms</td>
                        <td className="num">0.71</td>
                        <td className="num">99.40%</td>
                        <td>
                          <span className="pill w">Degraded</span>
                        </td>
                      </tr>
                      <tr>
                        <td>Tessera</td>
                        <td>qwen-2.5-72b</td>
                        <td className="num">297 ms</td>
                        <td className="num">0.68</td>
                        <td className="num">99.95%</td>
                        <td>
                          <span className="pill">Live</span>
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
        <div className="cap">Powering inference for 100+ teams building with AI</div>
        <div className="logos">
          <div>
            <svg viewBox="0 0 20 20">
              <rect x="3" y="3" width="14" height="14" rx="3" />
              <path d="M7 8h6M7 12h4" />
            </svg>
            Lattice
          </div>
          <div>
            <svg viewBox="0 0 20 20">
              <path d="M10 2l7 4v8l-7 4-7-4V6z" />
            </svg>
            Hexcore
          </div>
          <div>
            <svg viewBox="0 0 20 20">
              <path d="M3 16L10 4l7 12z" />
            </svg>
            Vantage
          </div>
          <div>
            <svg viewBox="0 0 20 20">
              <circle cx="5" cy="10" r="2" />
              <circle cx="15" cy="5" r="2" />
              <circle cx="15" cy="15" r="2" />
              <path d="M7 10l6-4M7 10l6 4" />
            </svg>
            Nodeflow
          </div>
          <div>
            <svg viewBox="0 0 20 20">
              <circle cx="10" cy="10" r="3" />
              <ellipse cx="10" cy="10" rx="8" ry="3.5" />
            </svg>
            Orbit
          </div>
          <div className="big">
            <i>100+</i>
            <small>MORE TEAMS</small>
          </div>
        </div>

        <nav className="ftabs sec" id="features" aria-label="Features">
          <a href="#f1" className={activeTab === "f1" ? "on" : ""}>
            <i>01</i>MCP server
          </a>
          <a href="#f2" className={activeTab === "f2" ? "on" : ""}>
            <i>02</i>Marketplace
          </a>
          <a href="#f3" className={activeTab === "f3" ? "on" : ""}>
            <i>03</i>Gateway
          </a>
          <a href="#f4" className={activeTab === "f4" ? "on" : ""}>
            <i>04</i>Settlement
          </a>
          <a href="#f5" id="builder" className={activeTab === "f5" ? "on" : ""}>
            <i>05</i>Builder
          </a>
          <a href="#f6" className={activeTab === "f6" ? "on" : ""}>
            <i>06</i>Analytics
          </a>
        </nav>

        <div className="fgrid">
          {/* 01 */}
          <article className="fc" id="f1">
            <div className="top">
              <span>01 / MCP server</span>
              <Link href="/docs/agent-integration/mcp-overview">
                Docs{" "}
                <svg width="11" height="11" fill="none" stroke="currentColor">
                  <use href="#i-arrow" />
                </svg>
              </Link>
            </div>
            <h3>Ask Claude</h3>
            <p>Discover providers and run real inference from chat.</p>
            <div className="stage">
              <div className="win">
                <div className="wh">
                  <span>
                    <svg fill="none">
                      <use href="#i-spark" />
                    </svg>
                    Claude &nbsp; pactline-mcp
                  </span>
                  <span>CONNECTED</span>
                </div>
                <div className="bubble">Cheapest llama-3.3-70b under 400 ms?</div>
                <div className="who">
                  <svg fill="none">
                    <use href="#i-plug" />
                  </svg>
                  PACTLINE TOOLS <span style={{ color: "var(--ok)" }}>●</span>
                </div>
                <div className="ans">
                  Halcyon is cheapest at <code>0.54</code> USDC, but Meridian is faster at <code>312 ms</code>{" "}
                  <sup>[1]</sup>
                  <br />I ran both. Meridian cost <code>0.0041</code> USDC, settled <sup>[2]</sup>
                </div>
                <div className="src">
                  <span>1 · compare_models</span>
                  <span>2 · run_inference</span>
                </div>
                <div className="askin">
                  <span>Ask anything…</span>
                  <span>⌘ ↵</span>
                </div>
              </div>
            </div>
          </article>

          {/* 02 */}
          <article className="fc" id="f2">
            <div className="top">
              <span>02 / Marketplace</span>
              <Link href="/docs/marketplace/provider-discovery">
                Docs{" "}
                <svg width="11" height="11" fill="none" stroke="currentColor">
                  <use href="#i-arrow" />
                </svg>
              </Link>
            </div>
            <h3>Compare before you commit</h3>
            <p>Measured latency, price, and uptime per provider.</p>
            <div className="stage">
              <div className="win" id="mk">
                <div className="sbar">
                  <svg fill="none">
                    <use href="#i-search" />
                  </svg>
                  llama
                  <span className="caret" />
                  <span className="esc">ESC</span>
                </div>
                <div className="grp">Providers</div>
                <div id="mkrows">
                  {MK_DATA[mkIdx].r.map((row, j) => (
                    <div key={row[0]} className={`row${j === 0 ? " hi" : ""}`}>
                      <svg fill="none" viewBox="0 0 16 16">
                        <use href="#i-book" />
                      </svg>
                      {row[0]}
                      <span className="p">{row[2]}</span>
                    </div>
                  ))}
                </div>
                <div className="grp">Ask Claude</div>
                <div className="row">
                  <svg fill="none">
                    <use href="#i-spark" />
                  </svg>
                  “Fastest for 8k context?”
                </div>
                <div className="seg" id="mkseg">
                  {["LATENCY", "PRICE", "UPTIME", "TOKENS/S"].map((label, idx) => (
                    <button
                      key={label}
                      type="button"
                      className={mkIdx === idx ? "on" : ""}
                      onClick={() => setMkIdx(idx)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </article>

          {/* 03 */}
          <article className="fc" id="f3">
            <div className="top">
              <span>03 / Gateway</span>
              <Link href="/docs/inference/inference-gateway">
                Docs{" "}
                <svg width="11" height="11" fill="none" stroke="currentColor">
                  <use href="#i-arrow" />
                </svg>
              </Link>
            </div>
            <h3>One endpoint, every provider</h3>
            <p>No per-provider keys, SDKs, or billing.</p>
            <div className="stage">
              <div className="win">
                <div className="wh">
                  <span>
                    <span className="dots">
                      <i />
                      <i />
                      <i />
                    </span>
                    gateway
                  </span>
                  <span>HTTPS</span>
                </div>
                <div className="term" id="term1" ref={term1ElRef}>
                  <span className="d">$ </span>
                  {"curl -sS -X POST /api/inference -d @run.json".slice(0, term1CmdLen)}
                  {term1Typing && <span className="caret" />}
                  {term1Stage >= 1 ? "\n\n" : ""}
                  {term1Stage >= 2 ? (
                    <>
                      <b>{"{"}</b> <span className="m">{'"providerId"'}</span>: <span className="g">{'"pollinations"'}</span>,
                      {"\n"}
                    </>
                  ) : null}
                  {term1Stage >= 3 ? (
                    <>
                      {"  "}
                      <span className="m">{'"modelId"'}</span>: <span className="g">{'"openai-fast"'}</span>,{" "}
                      <span className="m">{'"latencyMs"'}</span>: 312,
                      {"\n"}
                    </>
                  ) : null}
                  {term1Stage >= 4 ? (
                    <>
                      {"  "}
                      <span className="m">{'"evidence"'}</span>: <span className="g">{'"measured"'}</span> <b>{"}"}</b>
                      {"\n"}
                    </>
                  ) : null}
                  {term1Stage >= 5 ? "\n" : null}
                  {term1Stage >= 6 ? (
                    <>
                      <span className="g">200</span> <span className="d">|</span> application/json{" "}
                      <span className="d">|</span> no-store
                    </>
                  ) : null}
                </div>
              </div>
            </div>
          </article>

          {/* 04 */}
          <article className="fc" id="f4">
            <div className="top">
              <span>04 / Settlement</span>
              <Link href="/docs/solana-payments/solana-integration-overview">
                Docs{" "}
                <svg width="11" height="11" fill="none" stroke="currentColor">
                  <use href="#i-arrow" />
                </svg>
              </Link>
            </div>
            <h3 id="settlement">Pay per run in USDC</h3>
            <p>Quote, approve in your wallet, verify on-chain.</p>
            <div className="stage">
              <div className="win">
                <div className="wh">
                  <span>
                    <svg fill="none">
                      <use href="#i-coin" />
                    </svg>
                    quote_7Hq2 / run_0412
                  </span>
                  <span>DEVNET</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "20px" }}>
                  <div style={{ fontSize: "19px", fontWeight: 500, letterSpacing: "-.02em" }}>
                    Quote{" "}
                    <span className="mono" style={{ fontSize: "13px", color: "var(--mute)", marginLeft: "6px" }}>
                      0.0041 USDC
                    </span>
                  </div>
                  <div className="cbtn">
                    <svg fill="none">
                      <use href="#i-coin" />
                    </svg>
                    Approve
                    <svg fill="none" style={{ marginLeft: "2px" }}>
                      <use href="#i-chev" />
                    </svg>
                  </div>
                </div>
                <div style={{ color: "var(--mute)", fontSize: "12.5px", marginTop: "6px" }}>
                  412 input + 188 output tokens on Meridian.
                </div>
                <div className="skel" style={{ width: "70%", marginTop: "18px" }} />
                <div className="skel" style={{ width: "55%" }} />
                <div className="dd" id="dd">
                  {[
                    { label: "Approve in Phantom", icon: "#i-lock" },
                    { label: "Approve in Solflare", icon: "#i-lock" },
                    { label: "Approve in Backpack", icon: "#i-lock" },
                    { label: "View on Explorer", icon: "#i-ext" },
                  ].map((item, idx) => (
                    <div
                      key={item.label}
                      className={`row${ddHoverIdx === idx ? " hi" : ""}`}
                      onMouseEnter={() => setDdHoverIdx(idx)}
                    >
                      <svg fill="none">
                        <use href={item.icon} />
                      </svg>
                      {item.label}
                      <span className="p">↗</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </article>

          {/* 05 */}
          <article className="fc wide" id="f5">
            <div className="top">
              <span>05 / Builder</span>
              <Link href="/docs/visual-workflows/workflow-overview">
                Docs{" "}
                <svg width="11" height="11" fill="none" stroke="currentColor">
                  <use href="#i-arrow" />
                </svg>
              </Link>
            </div>
            <h3>Pipelines, run in parallel</h3>
            <p>Input, Provider, Compare, and Output nodes. Run them side by side, then save and replay.</p>
            <div className="stage nedstage">
              <div className="win nw">
                <div className="wh">
                  <span>
                    <svg fill="none">
                      <use href="#i-flow" />
                    </svg>
                    pipeline / summarize-v2
                  </span>
                  <button
                    type="button"
                    className="rbtn"
                    id="runbtn"
                    onClick={() => runCycleRef.current?.()}
                  >
                    <svg viewBox="0 0 10 10">
                      <path d="M2 1l7 4-7 4z" />
                    </svg>
                    RUN
                  </button>
                </div>
                <div className="nedwrap" id="nedwrap" ref={nedWrapRef}>
                  <div className="insp">Inspector «</div>
                  <div className="ned" id="ned" ref={nedRef}>
                    <svg
                      className="wires"
                      id="wires"
                      ref={wiresSvgRef}
                      width="1000"
                      height="470"
                      viewBox="0 0 1000 470"
                    >
                      <defs>
                        <marker
                          id="ah"
                          viewBox="0 0 10 10"
                          refX="8"
                          refY="5"
                          markerWidth="7"
                          markerHeight="7"
                          orient="auto"
                        >
                          <path d="M0 1l9 4-9 4z" style={{ fill: "var(--t2)" }} />
                        </marker>
                      </defs>
                      {edgePaths.map((d, i) => (
                        <path
                          key={i}
                          ref={(el) => {
                            pathRefs.current[i] = el;
                          }}
                          className={`e${edgeStates[i] ? ` ${edgeStates[i]}` : ""}`}
                          markerEnd="url(#ah)"
                          d={d}
                        />
                      ))}
                    </svg>

                    {/* Input node */}
                    <div
                      ref={(el) => {
                        nodeRefs.current.in = el;
                      }}
                      className={`nd${draggingId === "in" ? " drag" : ""}${
                        nodeStatus.in.state ? ` ${nodeStatus.in.state}` : ""
                      }`}
                      data-id="in"
                      style={{ left: `${nodePos.in.left}px`, top: `${nodePos.in.top}px` }}
                      onPointerDown={(e) => handleNodePointerDown("in", e)}
                      onPointerMove={(e) => handleNodePointerMove("in", e)}
                      onPointerUp={handleNodePointerUp}
                      onPointerCancel={handleNodePointerUp}
                    >
                      <div className="nh">
                        <span className="ico i">
                          <svg viewBox="0 0 16 16">
                            <path d="M2 8h8M7 4.5L10.5 8 7 11.5M13 3v10" />
                          </svg>
                        </span>
                        Input
                        <i className="sd" />
                      </div>
                      <div className="s1">{nodeStatus.in.s1}</div>
                      <div className="s2">{nodeStatus.in.s2}</div>
                      <u className="pt r" />
                    </div>

                    {/* Provider A */}
                    <div
                      ref={(el) => {
                        nodeRefs.current.a = el;
                      }}
                      className={`nd${draggingId === "a" ? " drag" : ""}${
                        nodeStatus.a.state ? ` ${nodeStatus.a.state}` : ""
                      }`}
                      data-id="a"
                      style={{ left: `${nodePos.a.left}px`, top: `${nodePos.a.top}px` }}
                      onPointerDown={(e) => handleNodePointerDown("a", e)}
                      onPointerMove={(e) => handleNodePointerMove("a", e)}
                      onPointerUp={handleNodePointerUp}
                      onPointerCancel={handleNodePointerUp}
                    >
                      <div className="nh">
                        <span className="ico p">
                          <svg viewBox="0 0 16 16">
                            <rect x="4" y="4" width="8" height="8" rx="1.5" />
                            <path d="M6 1.5v2.5M10 1.5v2.5M6 12v2.5M10 12v2.5M1.5 6h2.5M1.5 10h2.5M12 6h2.5M12 10h2.5" />
                          </svg>
                        </span>
                        Provider A
                        <i className="sd" />
                      </div>
                      <div className="s1">{nodeStatus.a.s1}</div>
                      <div className="s2">{nodeStatus.a.s2}</div>
                      <u className="pt l" />
                      <u className="pt r" />
                    </div>

                    {/* Provider B */}
                    <div
                      ref={(el) => {
                        nodeRefs.current.b = el;
                      }}
                      className={`nd${draggingId === "b" ? " drag" : ""}${
                        nodeStatus.b.state ? ` ${nodeStatus.b.state}` : ""
                      }${nodeStatus.b.win ? " win" : ""}`}
                      data-id="b"
                      style={{ left: `${nodePos.b.left}px`, top: `${nodePos.b.top}px` }}
                      onPointerDown={(e) => handleNodePointerDown("b", e)}
                      onPointerMove={(e) => handleNodePointerMove("b", e)}
                      onPointerUp={handleNodePointerUp}
                      onPointerCancel={handleNodePointerUp}
                    >
                      <div className="nh">
                        <span className="ico p">
                          <svg viewBox="0 0 16 16">
                            <rect x="4" y="4" width="8" height="8" rx="1.5" />
                            <path d="M6 1.5v2.5M10 1.5v2.5M6 12v2.5M10 12v2.5M1.5 6h2.5M1.5 10h2.5M12 6h2.5M12 10h2.5" />
                          </svg>
                        </span>
                        Provider B
                        <i className="sd" />
                      </div>
                      <div className="s1">{nodeStatus.b.s1}</div>
                      <div className="s2">{nodeStatus.b.s2}</div>
                      <u className="pt l" />
                      <u className="pt r" />
                    </div>

                    {/* Compare */}
                    <div
                      ref={(el) => {
                        nodeRefs.current.cmp = el;
                      }}
                      className={`nd${draggingId === "cmp" ? " drag" : ""}${
                        nodeStatus.cmp.state ? ` ${nodeStatus.cmp.state}` : ""
                      }`}
                      data-id="cmp"
                      style={{ left: `${nodePos.cmp.left}px`, top: `${nodePos.cmp.top}px` }}
                      onPointerDown={(e) => handleNodePointerDown("cmp", e)}
                      onPointerMove={(e) => handleNodePointerMove("cmp", e)}
                      onPointerUp={handleNodePointerUp}
                      onPointerCancel={handleNodePointerUp}
                    >
                      <div className="nh">
                        <span className="ico c">
                          <svg viewBox="0 0 16 16">
                            <path d="M2 5h10M9 2l3 3-3 3M14 11H4M7 8l-3 3 3 3" />
                          </svg>
                        </span>
                        Compare
                        <i className="sd" />
                      </div>
                      <div className="s1">{nodeStatus.cmp.s1}</div>
                      <div className="s2">{nodeStatus.cmp.s2}</div>
                      <u className="pt l" />
                      <u className="pt r" />
                    </div>

                    {/* Output */}
                    <div
                      ref={(el) => {
                        nodeRefs.current.out = el;
                      }}
                      className={`nd${draggingId === "out" ? " drag" : ""}${
                        nodeStatus.out.state ? ` ${nodeStatus.out.state}` : ""
                      }`}
                      data-id="out"
                      style={{ left: `${nodePos.out.left}px`, top: `${nodePos.out.top}px` }}
                      onPointerDown={(e) => handleNodePointerDown("out", e)}
                      onPointerMove={(e) => handleNodePointerMove("out", e)}
                      onPointerUp={handleNodePointerUp}
                      onPointerCancel={handleNodePointerUp}
                    >
                      <div className="nh">
                        <span className="ico o">
                          <svg viewBox="0 0 16 16">
                            <path d="M14 8H6M9 4.5L5.5 8 9 11.5M2 3v10" />
                          </svg>
                        </span>
                        Output
                        <i className="sd" />
                      </div>
                      <div className="s1">{nodeStatus.out.s1}</div>
                      <div className="s2">{nodeStatus.out.s2}</div>
                      <u className="pt l" />
                    </div>
                  </div>
                  <div className="hint">Drag nodes to rearrange · RUN replays the pipeline</div>
                </div>
              </div>
            </div>
          </article>

          {/* 06 */}
          <article className="fc wide" id="f6">
            <div className="top">
              <span>06 / Analytics</span>
              <Link href="/docs/inference/execution-records">
                Docs{" "}
                <svg width="11" height="11" fill="none" stroke="currentColor">
                  <use href="#i-arrow" />
                </svg>
              </Link>
            </div>
            <h3>Spend you can read</h3>
            <p>Executions, latency, and settlements in one place.</p>
            <div className="stage" style={{ height: "auto" }}>
              <div className="win" style={{ height: "auto", gap: "8px" }}>
                <div className="wh">
                  <span>
                    <svg fill="none">
                      <use href="#i-grid" />
                    </svg>
                    usage / last 30d
                  </span>
                  <span>↗</span>
                </div>
                <div className="arow">
                  <div className="score" style={{ marginTop: "14px" }}>
                    <div className="n">
                      $42<small>.18 USDC</small>
                    </div>
                    <div className="bars" id="bars">
                      {usageBars.map((b, i) => (
                        <i key={i} className={b.dim ? "d" : undefined} style={{ height: b.height }} />
                      ))}
                    </div>
                  </div>
                  <ul className="cl" style={{ margin: 0 }}>
                    <li>
                      Executions · 1,204
                      <svg viewBox="0 0 16 16">
                        <use href="#i-check" />
                      </svg>
                    </li>
                    <li>
                      Avg latency · 341 ms
                      <svg viewBox="0 0 16 16">
                        <use href="#i-check" />
                      </svg>
                    </li>
                    <li>
                      Settled on-chain · 100%
                      <svg viewBox="0 0 16 16">
                        <use href="#i-check" />
                      </svg>
                    </li>
                    <li>
                      Failed payments · 2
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

        {/* endpoints */}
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
              <h2>One ledger, every execution.</h2>
              <p>Providers, quotes, runs, and receipts from one API and one MCP server.</p>
            </div>
            <Link
              className="btn o"
              href="/docs/agent-integration/mcp-overview"
              style={{ marginBottom: "4px", height: "40px", padding: "0 22px" }}
            >
              MCP guide{" "}
              <svg fill="none">
                <use href="#i-arrow" />
              </svg>
            </Link>
          </div>
          <div className="under">
            <div>
              <div className="lab">
                <b>07.1 / Live on this site</b>
                <em>6 endpoints</em>
              </div>
              <div className="ep">
                <Link href="/docs/reference/api-reference">
                  <span>GET</span>
                  <div>
                    <b>/api/providers</b>
                    <small>Configured providers and live probe latency</small>
                  </div>
                  <svg fill="none">
                    <use href="#i-ext" />
                  </svg>
                </Link>
                <Link href="/docs/marketplace/model-catalog">
                  <span>GET</span>
                  <div>
                    <b>/api/marketplace/catalog</b>
                    <small>Models with USD rates and measured probes</small>
                  </div>
                  <svg fill="none">
                    <use href="#i-ext" />
                  </svg>
                </Link>
                <Link href="/docs/inference/making-inference-requests">
                  <span>POST</span>
                  <div>
                    <b>/api/inference</b>
                    <small>Run a model through the gateway</small>
                  </div>
                  <svg fill="none">
                    <use href="#i-ext" />
                  </svg>
                </Link>
                <Link href="/docs/solana-payments/usdc-payments">
                  <span>GET</span>
                  <div>
                    <b>/api/payments/config</b>
                    <small>Solana devnet USDC recipient &amp; settlement fee</small>
                  </div>
                  <svg fill="none">
                    <use href="#i-ext" />
                  </svg>
                </Link>
                <Link href="/docs/inference/execution-records">
                  <span>GET</span>
                  <div>
                    <b>/api/executions</b>
                    <small>Recorded runs, token usage, cost, and latency</small>
                  </div>
                  <svg fill="none">
                    <use href="#i-ext" />
                  </svg>
                </Link>
                <Link href="/docs/agent-integration/mcp-overview">
                  <span>POST</span>
                  <div>
                    <b>/api/mcp</b>
                    <small>search_providers · compare_models · run_inference</small>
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
                <Link href="/app/marketplace">
                  <b>
                    Provider registry{" "}
                    <svg fill="none">
                      <use href="#i-arrow" />
                    </svg>
                  </b>
                  <p>Register models, pricing, and capacity.</p>
                </Link>
                <Link href="/app/settlement">
                  <b>
                    Explorer links{" "}
                    <svg fill="none">
                      <use href="#i-arrow" />
                    </svg>
                  </b>
                  <p>Every settlement, verified on-chain.</p>
                </Link>
                <Link href="/app/intelligence" prefetch={false}>
                  <b>
                    Usage analytics{" "}
                    <svg fill="none">
                      <use href="#i-arrow" />
                    </svg>
                  </b>
                  <p>Tokens, latency, and spend per key.</p>
                </Link>
                <Link href="/app/workspace" prefetch={false}>
                  <b>
                    Execution replay{" "}
                    <svg fill="none">
                      <use href="#i-arrow" />
                    </svg>
                  </b>
                  <p>Re-run any saved pipeline run.</p>
                </Link>
                <Link href="/app/settings/api-keys" prefetch={false}>
                  <b>
                    API keys{" "}
                    <svg fill="none">
                      <use href="#i-arrow" />
                    </svg>
                  </b>
                  <p>Scoped keys with spend limits.</p>
                </Link>
                <Link href="/docs/inference/token-usage-and-cost-calculation">
                  <b>
                    Cost monitoring{" "}
                    <svg fill="none">
                      <use href="#i-arrow" />
                    </svg>
                  </b>
                  <p>Budgets and alerts before you overspend.</p>
                </Link>
                <Link href="/docs/marketplace/pricing-and-performance">
                  <b>
                    Provider SLAs{" "}
                    <svg fill="none">
                      <use href="#i-arrow" />
                    </svg>
                  </b>
                  <p>Ranked on measured reliability.</p>
                </Link>
                <Link href="/docs/reference/api-reference">
                  <b>
                    Webhooks{" "}
                    <svg fill="none">
                      <use href="#i-arrow" />
                    </svg>
                  </b>
                  <p>Events for runs and payments.</p>
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* stack */}
        <section className="sec">
          <div className="sechead">
            <div className="eyebrow">
              <b>08 /</b>
              <svg fill="none" viewBox="0 0 16 16">
                <use href="#i-grid" />
              </svg>
              Integrations
            </div>
            <h2>Runs on the stack you already use.</h2>
          </div>
          <div className="tiles">
            <Link className="tile" href="/docs/start-here/quickstart">
              <svg className="gl" viewBox="0 0 24 24">
                <path d="M5 5h14v14H5zM9 10h6M12 10v6" />
              </svg>
              <b>
                TypeScript{" "}
                <svg fill="none">
                  <use href="#i-arrow" />
                </svg>
              </b>
              <p>Native fetch against POST /api/inference.</p>
            </Link>
            <Link className="tile" href="/docs/inference/making-inference-requests">
              <svg className="gl" viewBox="0 0 24 24">
                <path d="M12 3c-4 0-3.5 2-3.5 2v2H12v1H6S3 8 3 12s2.5 4 2.5 4H8v-2.5S8 11 10.5 11h3S16 11 16 8.5V5.5S16.5 3 12 3zM12 21c4 0 3.5-2 3.5-2v-2H12v-1h6s3 0 3-4-2.5-4-2.5-4H16v2.5S16 13 13.5 13h-3S8 13 8 15.5v3S7.5 21 12 21z" />
              </svg>
              <b>
                Python{" "}
                <svg fill="none">
                  <use href="#i-arrow" />
                </svg>
              </b>
              <p>Standard urllib or requests — zero SDK install.</p>
            </Link>
            <Link className="tile" href="/docs/reference/api-reference">
              <svg className="gl" viewBox="0 0 24 24">
                <path d="M4 7l5 5-5 5M12 18h8" />
              </svg>
              <b>
                REST and cURL{" "}
                <svg fill="none">
                  <use href="#i-arrow" />
                </svg>
              </b>
              <p>Unified JSON schema at POST /api/inference.</p>
            </Link>
            <Link className="tile" href="/docs/agent-integration/connecting-mcp-clients">
              <svg className="gl" viewBox="0 0 24 24">
                <path d="M8 3v5M16 3v5M5 8h14v4a7 7 0 0 1-14 0zM12 19v3" />
              </svg>
              <b>
                MCP{" "}
                <svg fill="none">
                  <use href="#i-arrow" />
                </svg>
              </b>
              <p>Claude, Cursor, and Windsurf via /api/mcp.</p>
            </Link>
            <Link className="tile" href="/docs/solana-payments/wallet-connection">
              <svg className="gl" viewBox="0 0 24 24">
                <path d="M5 6h15l-2.5 3H2.5zM2.5 10.5h15L20 13.5H5zM5 15h15l-2.5 3H2.5z" />
              </svg>
              <b>
                Wallet adapter{" "}
                <svg fill="none">
                  <use href="#i-arrow" />
                </svg>
              </b>
              <p>Approve USDC transfers from any Solana wallet.</p>
            </Link>
            <Link className="tile" href="/docs/start-here/pactline-architecture">
              <svg className="gl" viewBox="0 0 24 24">
                <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12L4 7.5" />
              </svg>
              <b>
                Self-hosted gateway{" "}
                <svg fill="none">
                  <use href="#i-arrow" />
                </svg>
              </b>
              <p>Run the Next.js router on your own infrastructure.</p>
            </Link>
          </div>
          <div className="nofw">
            <div className="gl">
              <svg viewBox="0 0 16 16">
                <path d="M4 2.5h6l3 3v8H4zM9.5 2.5v3.5h3.5" strokeWidth="1.2" />
              </svg>
            </div>
            <div>
              <Link href="/docs/inference/inference-gateway">
                <b>
                  No SDK? No problem.{" "}
                  <svg fill="none">
                    <use href="#i-arrow" />
                  </svg>
                </b>
              </Link>
              <p>Call POST /api/inference directly from any HTTP client — zero packages to install.</p>
            </div>
            <div className="cmd2">
              $ <b>curl</b> -X POST {origin}/api/inference -H &quot;Content-Type: application/json&quot;
            </div>
          </div>
        </section>

        {/* migrations */}
        <section className="sec">
          <div className="mig">
            <div className="l">
              <div className="eyebrow">
                <b>09 /</b>
                <svg fill="none" viewBox="0 0 16 16">
                  <use href="#i-flow" />
                </svg>
                Migrations
              </div>
              <h2>
                Already routing inference?
                <br />
                Bring it with you.
              </h2>
              <p>
                Move models, keys, and request logs from your current setup. Each guide is agent-readable, so your
                assistant can run it.
              </p>
              <div className="bs">
                <Link className="btn w" href="/docs/inference/making-inference-requests">
                  Migration guides{" "}
                  <svg fill="none">
                    <use href="#i-arrow" />
                  </svg>
                </Link>
                <a className="btn o" href="/llms.txt">
                  migrations.md{" "}
                  <svg fill="none">
                    <use href="#i-arrow" />
                  </svg>
                </a>
              </div>
            </div>
            <div className="mgrid">
              <Link href="/docs/inference/making-inference-requests">
                <svg className="g" viewBox="0 0 24 24">
                  <circle cx="12" cy="12" r="8" />
                  <path d="M12 4v16M4 12h16" />
                </svg>
                <svg className="ar" fill="none">
                  <use href="#i-arrow" />
                </svg>
                <b>OpenAI SDK</b>
              </Link>
              <Link href="/docs/inference/provider-and-model-selection">
                <svg className="g" viewBox="0 0 24 24">
                  <path d="M4 12h5l3-6 3 12 3-6h2" />
                </svg>
                <svg className="ar" fill="none">
                  <use href="#i-arrow" />
                </svg>
                <b>OpenRouter</b>
              </Link>
              <Link href="/docs/inference/inference-gateway">
                <svg className="g" viewBox="0 0 24 24">
                  <path d="M4 4l16 16M20 4L4 20" />
                </svg>
                <svg className="ar" fill="none">
                  <use href="#i-arrow" />
                </svg>
                <b>LiteLLM</b>
              </Link>
              <Link href="/docs/marketplace/provider-discovery">
                <svg className="g" viewBox="0 0 24 24">
                  <circle cx="12" cy="12" r="8" />
                  <path d="M12 4a8 8 0 0 0 0 16z" fill="currentColor" />
                </svg>
                <svg className="ar" fill="none">
                  <use href="#i-arrow" />
                </svg>
                <b>vLLM</b>
              </Link>
              <Link href="/docs/start-here/quickstart">
                <svg className="g" viewBox="0 0 24 24">
                  <rect x="5" y="4" width="14" height="16" rx="3" />
                  <circle cx="10" cy="10" r="1" />
                  <circle cx="14" cy="10" r="1" />
                </svg>
                <svg className="ar" fill="none">
                  <use href="#i-arrow" />
                </svg>
                <b>Ollama</b>
              </Link>
              <Link href="/docs/reference/api-reference">
                <svg className="g" viewBox="0 0 24 24">
                  <path d="M12 3l2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z" />
                </svg>
                <svg className="ar" fill="none">
                  <use href="#i-arrow" />
                </svg>
                <b>Custom HTTP</b>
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
                Quick start
              </div>
              <h2>Call the inference gateway directly.</h2>
              <p>
                No CLI or SDK install required. Pollinations runs keyless out of the box; set{" "}
                <code>OPENAI_API_KEY</code> or <code>GROQ_API_KEY</code> in <code>.env.local</code> for OpenAI and
                Groq, or mint a <code>$PACTLINE_API_KEY</code> in <Link href="/app/mcp">/app/mcp</Link>.
              </p>
              <div className="install" data-install>
                <div className="pm">
                  {(["providers", "env", "mcp"] as SetupCmdKey[]).map((tab) => (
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
                  <button type="button" className="cp" aria-label="Copy setup command" onClick={copySetupCmd}>
                    <svg fill="none" viewBox="0 0 16 16">
                      <use href="#i-copy" />
                    </svg>
                  </button>
                </div>
              </div>
              <div className="qs-form">
                <div className="qs-form-row">
                  <label className="qs-label" htmlFor="qs-model-select">
                    Provider &amp; Model
                  </label>
                  <span className={`qs-hint${selectedModel.envKey ? "" : " ok"}`}>
                    {selectedModel.envKey ? `Requires ${selectedModel.envKey} in .env.local` : "Keyless · ready now"}
                  </span>
                </div>
                <select
                  id="qs-model-select"
                  className="qs-select"
                  value={qsModelKey}
                  onChange={(e) => setQsModelKey(e.target.value)}
                >
                  {QUICKSTART_MODELS.map((m) => (
                    <option key={m.key} value={m.key}>
                      {m.label}
                    </option>
                  ))}
                </select>
                <label className="qs-label" htmlFor="qs-prompt-input">
                  Prompt
                </label>
                <textarea
                  id="qs-prompt-input"
                  className="qs-textarea"
                  value={qsPrompt}
                  onChange={(e) => setQsPrompt(e.target.value)}
                  maxLength={4000}
                />
              </div>
              <div className="bs">
                <button
                  type="button"
                  className="btn w"
                  onClick={runQuickstartInference}
                  disabled={qsRunning}
                >
                  {qsRunning ? "Running request..." : "Run live request"}{" "}
                  <svg fill="none">
                    <use href="#i-arrow" />
                  </svg>
                </button>
                <Link className="btn o" href="/docs/inference/making-inference-requests">
                  API reference{" "}
                  <svg fill="none">
                    <use href="#i-arrow" />
                  </svg>
                </Link>
                <Link className="btn o" href="/docs/start-here/quickstart">
                  Read the guide{" "}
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
                    <span>POST /api/inference</span>
                    <span
                      className={`qs-status${
                        qsResult ? (qsResult.ok ? " ok" : " err") : ""
                      }`}
                    >
                      {qsRunning
                        ? "RUNNING"
                        : qsResult
                          ? qsResult.status > 0
                            ? `HTTP ${qsResult.status}`
                            : "ERROR"
                          : "IDLE"}
                    </span>
                    {qsResult?.latencyMs !== undefined ? <span>{qsResult.latencyMs} ms</span> : null}
                    {qsResult?.usage ? <span>{qsResult.usage.totalTokens} tok</span> : null}
                    {qsResult?.cost ? <span>${qsResult.cost.totalUsd.toFixed(6)}</span> : null}
                  </div>
                  <div className="qs-resp-tabs">
                    <button
                      type="button"
                      className={qsRespView === "parsed" ? "on" : ""}
                      onClick={() => setQsRespView("parsed")}
                    >
                      Response
                    </button>
                    <button
                      type="button"
                      className={qsRespView === "json" ? "on" : ""}
                      onClick={() => setQsRespView("json")}
                    >
                      JSON
                    </button>
                    {qsResult ? (
                      <button
                        type="button"
                        onClick={() => copyText(JSON.stringify(qsResult.raw, null, 2))}
                      >
                        Copy
                      </button>
                    ) : null}
                  </div>
                </div>
                <div className="qs-resp-body">
                  {qsRunning ? (
                    <div className="qs-resp-empty">
                      Executing live request against {selectedModel.providerId} ({selectedModel.modelId})...
                    </div>
                  ) : !qsResult ? (
                    <div className="qs-resp-empty">
                      Click &quot;Run live request&quot; to execute POST /api/inference against this backend and inspect
                      the real response.
                    </div>
                  ) : qsRespView === "json" ? (
                    <pre className="qs-resp-json">{JSON.stringify(qsResult.raw, null, 2)}</pre>
                  ) : qsResult.ok ? (
                    <div className="qs-resp-text">{qsResult.text}</div>
                  ) : (
                    <div className="qs-resp-text" style={{ color: "var(--warn)" }}>
                      {qsResult.error}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* providers */}
        <section className="sec" id="providers">
          <div className="cloud">
            <div className="l">
              <div className="eyebrow">
                <b>11 /</b>
                <svg fill="none" viewBox="0 0 16 16">
                  <use href="#i-plug" />
                </svg>
                For providers
              </div>
              <h2>
                You host the models.
                <br />
                Pactline brings the workloads.
              </h2>
              <p>
                Probe active providers, compare live latency and catalog USD rates, and verify settlement flows on
                Solana devnet.
              </p>
              <div className="bs">
                <Link className="btn w" href="/app/marketplace">
                  Open marketplace{" "}
                  <svg fill="none">
                    <use href="#i-arrow" />
                  </svg>
                </Link>
                <Link className="btn o" href="/app/gateway">
                  Open gateway{" "}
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
                      catalog probe
                    </span>
                    <span>LIVE API</span>
                  </div>
                  <div className="term" id="term2" ref={term2ElRef} style={{ marginTop: "22px" }}>
                    <span className="d">$ </span>
                    {"curl -sS -X POST /api/marketplace/ingest".slice(0, term2CmdLen)}
                    {term2Typing && <span className="caret" />}
                    {term2Stage >= 1 ? (
                      <>
                        {"\n"}
                        <span className="g">✓</span> pollinations probed <span className="d">· keyless · openai-fast</span>
                      </>
                    ) : null}
                    {term2Stage >= 2 ? (
                      <>
                        {"\n"}
                        <span className="g">✓</span> openai checked <span className="d">· env OPENAI_API_KEY</span>
                      </>
                    ) : null}
                    {term2Stage >= 3 ? (
                      <>
                        {"\n"}
                        <span className="g">✓</span> groq checked <span className="d">· env GROQ_API_KEY</span>
                      </>
                    ) : null}
                    {term2Stage >= 4 ? (
                      <>
                        {"\n"}
                        <span className="g">✓</span> catalog rates indexed <span className="d">· USD / 1M tokens</span>
                      </>
                    ) : null}
                    {term2Stage >= 5 ? (
                      <>
                        {"\n"}
                        <b>Synced.</b> <span className="d">Snapshot written with measured probe latency.</span>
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
              <use href="#i-spark" />
            </svg>
            <span style={{ color: "var(--dim)" }}>/</span>Start building
          </div>
          <h2>
            Inference for developers, <span>and their agents.</span>
          </h2>
          <div className="ctas">
            <a
              className="btn w"
              href="#quickstart"
              style={{ height: "44px", padding: "0 20px", fontSize: "14.5px" }}
              onClick={(e) => scrollToQuickstart(e)}
            >
              Get started{" "}
              <svg fill="none">
                <use href="#i-arrow" />
              </svg>
            </a>
            <button type="button" className="agent" onClick={() => copyText(buildAgentPrompt(origin))}>
              <span className="ic">
                <span>
                  <svg viewBox="0 0 16 16">
                    <use href="#i-spark" />
                  </svg>
                </span>
                <span>
                  <svg viewBox="0 0 16 16">
                    <circle cx="8" cy="8" r="5.5" />
                    <path d="M8 2.5v11M2.5 8h11" opacity=".6" />
                  </svg>
                </span>
                <span>
                  <svg viewBox="0 0 16 16">
                    <path d="M8 1.8l5.5 3.2v6L8 14.2 2.5 11V5z" />
                  </svg>
                </span>
              </span>
              <span className="t">
                Copy agent prompt{" "}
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
                  pactline<span>/inference</span>
                </span>
              </Link>
              <p className="about">The inference marketplace for people and agents. Settled in USDC on Solana.</p>
            </div>
            <div>
              <h4>Platform</h4>
              <ul>
                <li>
                  <Link href="/app/marketplace" prefetch={false}>
                    Marketplace
                  </Link>
                </li>
                <li>
                  <Link href="/app/gateway/playground" prefetch={false}>
                    Playground
                  </Link>
                </li>
                <li>
                  <Link href="/app/workspace" prefetch={false}>
                    Workflows
                  </Link>
                </li>
                <li>
                  <Link href="/app/settlement" prefetch={false}>
                    USDC Settlement
                  </Link>
                </li>
                <li>
                  <Link href="/app/settlement/history" prefetch={false}>
                    Payment History
                  </Link>
                </li>
              </ul>
            </div>
            <div>
              <h4>Agents</h4>
              <ul>
                <li>
                  <Link href="/docs/agent-integration/mcp-overview">MCP Server</Link>
                </li>
                <li>
                  <a href="/llms.txt">llms.txt</a>
                </li>
                <li>
                  <Link href="/app/settings/mcp" prefetch={false}>
                    MCP Integration
                  </Link>
                </li>
                <li>
                  <Link href="/app/settings/api-keys" prefetch={false}>
                    API Keys
                  </Link>
                </li>
                <li>
                  <Link href="/app/intelligence" prefetch={false}>
                    Usage & Analytics
                  </Link>
                </li>
              </ul>
            </div>
            <div>
              <h4>Resources</h4>
              <ul>
                <li>
                  <Link href="/docs/start-here/pactline-architecture">Architecture</Link>
                </li>
                <li>
                  <Link href="/docs/reference/api-reference">API Reference</Link>
                </li>
                <li>
                  <Link href="/docs/start-here/quickstart">Quickstart</Link>
                </li>
                <li>
                  <Link href="/app/marketplace/compare" prefetch={false}>
                    Model Comparison
                  </Link>
                </li>
                <li>
                  <Link href="/docs">Documentation</Link>
                </li>
              </ul>
            </div>
            <div>
              <h4>Pactline</h4>
              <ul>
                <li>
                  <Link
                    href="/app"
                    prefetch={false}
                    onClick={(e) => handleLaunchMorph(e, "/app")}
                  >
                    Launch App
                  </Link>
                </li>
                <li>
                  <Link href="/login">Sign In</Link>
                </li>
                <li>
                  <a href="https://github.com/yab-g4u/pactline" target="_blank" rel="noreferrer">
                    GitHub{" "}
                    <svg fill="none">
                      <use href="#i-ext" />
                    </svg>
                  </a>
                </li>
                <li>
                  <a href="https://explorer.solana.com/?cluster=devnet" target="_blank" rel="noreferrer">
                    Solana Explorer{" "}
                    <svg fill="none">
                      <use href="#i-ext" />
                    </svg>
                  </a>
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
            <canvas id="wm" ref={wmCanvasRef} width={212} height={36} aria-label="Pactline" />
          </div>
          <div className="bot">
            <div className="l">
              <svg className="mark" style={{ width: "16px", height: "16px" }}>
                <use href="#logo" />
              </svg>
              © 2026 Pactline
            </div>
            <div className="r">
              <span>SYSTEM STATUS</span>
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
              <svg width="24" height="24" viewBox="0 0 20 20" fill="currentColor">
                <rect x="1" y="2" width="18" height="3.4" rx=".6" />
                <rect x="1" y="8.3" width="11" height="3.4" rx=".6" />
                <rect x="14" y="8.3" width="5" height="3.4" rx=".6" />
                <rect x="1" y="14.6" width="18" height="3.4" rx=".6" opacity=".55" />
              </svg>
              <span>pactline / control-plane</span>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
