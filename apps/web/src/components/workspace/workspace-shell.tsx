"use client";

import "./workspace.css";

import Link from "next/link";
import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from "react";
import { PROVIDERS, type ProviderId, type ProviderProbe } from "@/lib/catalog";
import { createSmartInferenceRoutePreset } from "@/lib/workflow/presets";
import type {
  ExecutionLogEntry,
  ModelCandidateResult,
  ModelNodeConfig,
  NodeExecutionResult,
  WorkflowDefinition,
  WorkflowExecutionRecord,
} from "@/lib/workflow/types";

/* =====================================================================
 * Types & Constants
 * ===================================================================== */

type WsNodeType = "input" | "provider" | "compare" | "output";
type GatewayMode = "live" | "demo";
type NodeSt = "idle" | "running" | "ok" | "failed" | "waiting";
type RunState = "idle" | "validating" | "running" | "awaiting" | "completed" | "failed";
type BottomTab = "logs" | "res" | "hist";
type MobilePanel = "canvas" | "lib" | "insp" | "bp";

interface WsNodeConfig {
  label: string;
  prompt: string;
  system: string;
  provider: string;
  model: string;
  temperature: number;
  maxTokens: number;
  demoFail: string;
}

interface WsNode {
  id: string;
  type: WsNodeType;
  x: number;
  y: number;
  cfg: WsNodeConfig;
}

interface WsEdge {
  id: string;
  source: string;
  target: string;
}

interface WsGraph {
  id: string;
  name: string;
  version: number;
  updated?: number;
  nodes: WsNode[];
  edges: WsEdge[];
}

interface CatalogModel {
  provider: string;
  providerName: string;
  model: string;
  configured?: boolean;
}

interface GatewayErr {
  code: "timeout" | "rate_limit" | "auth" | "api_error" | "upstream" | "cancelled";
  message: string;
  retryAfterMs?: number;
}

interface ProviderResponseItem {
  kind: "response";
  source: GatewayMode;
  nodeId: string;
  label: string;
  provider: string;
  providerName: string;
  model: string;
  requestId: string;
  text: string;
  latency: number;
  inT?: number;
  outT?: number;
  cost?: number;
}

interface CompareResultItem {
  kind: "compare";
  items: ProviderResponseItem[];
}

interface InputResultItem {
  kind: "input";
  prompt: string;
  system: string;
}

type WsNodeRes = InputResultItem | ProviderResponseItem | CompareResultItem;

interface WsRuntime {
  st: Record<string, NodeSt>;
  res: Record<string, WsNodeRes>;
  err: Record<string, GatewayErr>;
  pick: Record<string, string>;
  t0: Record<string, number>;
}

interface WsLog {
  t: number;
  l: "info" | "ok" | "warn" | "error";
  n: string;
  m: string;
}

interface WsRunRecord {
  id: string;
  wf: string;
  name: string;
  at: number;
  mode: GatewayMode;
  state: string;
  ms: number;
  cost: number;
  tok: number;
  rt: {
    st: Record<string, NodeSt>;
    res: Record<string, WsNodeRes>;
    err: Record<string, GatewayErr>;
    pick: Record<string, string>;
  };
  logs: WsLog[];
  graph: { nodes: WsNode[]; edges: WsEdge[] };
  selectedAt: number | null;
}

interface StashState {
  id: string;
  name: string;
  nodes: WsNode[];
  edges: WsEdge[];
  dirty: boolean;
}

interface WorkspaceShellProps {
  initialWorkflow?: WorkflowDefinition;
  initialWorkflows?: WorkflowDefinition[];
}

const NODE_W = 220;
const NODE_H = 84;
const TIMEOUT_MS = 30000;
const RUNS_LS_KEY = "pactline.ws.runs";
const LAST_WF_LS_KEY = "pactline.ws.last";

const IC_PATHS: Record<WsNodeType, string> = {
  input: "M5 12h11m-4-4 4 4-4 4M20 5v14",
  provider: "M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3M7 7h10v10H7z",
  compare: "M4 7h10m0 0-3-3m3 3-3 3M20 17H10m0 0 3-3m-3 3 3 3",
  output: "M19 12H8m4-4-4 4 4 4M4 5v14",
};

const NODE_TYPES_META: Record<
  WsNodeType,
  { n: string; d: string; def: WsNodeConfig }
> = {
  input: {
    n: "Input",
    d: "Your prompt and system instructions",
    def: {
      label: "",
      prompt: "",
      system: "",
      provider: "",
      model: "",
      temperature: 0.3,
      maxTokens: 400,
      demoFail: "",
    },
  },
  provider: {
    n: "Provider",
    d: "Send the prompt to one model",
    def: {
      label: "",
      prompt: "",
      system: "",
      provider: "",
      model: "",
      temperature: 0.3,
      maxTokens: 400,
      demoFail: "",
    },
  },
  compare: {
    n: "Compare",
    d: "Compare answers and choose one",
    def: {
      label: "",
      prompt: "",
      system: "",
      provider: "",
      model: "",
      temperature: 0.3,
      maxTokens: 400,
      demoFail: "",
    },
  },
  output: {
    n: "Output",
    d: "The answer you chose",
    def: {
      label: "",
      prompt: "",
      system: "",
      provider: "",
      model: "",
      temperature: 0.3,
      maxTokens: 400,
      demoFail: "",
    },
  },
};

const NEXT_TYPE: Partial<Record<WsNodeType, WsNodeType>> = {
  input: "provider",
  provider: "compare",
  compare: "output",
};

const MAX_IN: Record<WsNodeType, number> = {
  input: 0,
  provider: 1,
  compare: 8,
  output: 1,
};

const SINGLETON_TYPES: ReadonlyArray<WsNodeType> = ["input", "compare", "output"];
const FLOW_LABEL = "Input → Provider → Compare → Output";

const ERR_LABELS: Record<string, string> = {
  timeout: "Timed out",
  rate_limit: "Rate limited",
  auth: "Auth failed",
  api_error: "Provider error",
  upstream: "Upstream failed",
};

/* =====================================================================
 * Helpers & Demo Gateway
 * ===================================================================== */

function uid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

function isFiniteNum(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function fmtMoney(c: unknown): string {
  if (!isFiniteNum(c)) return "–";
  if (c === 0) return "$0.00";
  return "$" + c.toFixed(c < 0.01 ? 5 : 4);
}

function fmtSecs(ms: unknown): string {
  return isFiniteNum(ms) ? `${(ms / 1000).toFixed(2)} s` : "–";
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function freshRuntime(): WsRuntime {
  return { st: {}, res: {}, err: {}, pick: {}, t0: {} };
}

function makeNode(
  id: string,
  type: WsNodeType,
  x: number,
  y: number,
  cfg: Partial<WsNodeConfig> = {},
): WsNode {
  return {
    id,
    type,
    x,
    y,
    cfg: { ...NODE_TYPES_META[type].def, ...cfg },
  };
}

function makeEdge(a: string, b: string): WsEdge {
  return { id: `e_${a}_${b}`, source: a, target: b };
}

function NodeIcon({ kind }: { kind: WsNodeType }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={IC_PATHS[kind]} />
    </svg>
  );
}

const DEMO_MODELS: Record<string, { n: string; m: Record<string, readonly [number, number, number]> }> = {
  pollinations: { n: "Pollinations", m: { "openai-fast": [0.1, 0.4, 0.55] } },
  openai: { n: "OpenAI", m: { "gpt-4.1": [2, 8, 1], "gpt-4.1-mini": [0.4, 1.6, 0.6] } },
  groq: {
    n: "Groq",
    m: {
      "llama-3.3-70b-versatile": [0.59, 0.79, 0.42],
      "llama-3.1-8b-instant": [0.05, 0.08, 0.3],
    },
  },
  anthropic: {
    n: "Anthropic",
    m: { "claude-sonnet": [3, 15, 1.2], "claude-haiku": [0.8, 4, 0.5] },
  },
  google: { n: "Google", m: { "gemini-pro": [1.25, 10, 1.1], "gemini-flash": [0.3, 2.5, 0.45] } },
  mistral: { n: "Mistral", m: { "mistral-large": [2, 6, 0.9] } },
};

const DEMO_POOL = [
  "Prefer REST when your clients need simple, cacheable endpoints.",
  "GraphQL lets mobile apps request exactly the fields they need.",
  "Over-fetching wastes bandwidth on slow connections.",
  "Schema tooling makes GraphQL easier to evolve safely.",
  "HTTP caching is straightforward with REST and harder with GraphQL.",
  "Start with the team’s experience, not the trend.",
  "Batching queries can cut round trips on mobile networks.",
  "Versioning is simpler when you can deprecate single fields.",
];

function waitAbortable(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((res, rej) => {
    if (signal?.aborted) {
      rej({ code: "cancelled", message: "Cancelled" });
      return;
    }
    const timer = window.setTimeout(res, ms);
    signal?.addEventListener(
      "abort",
      () => {
        window.clearTimeout(timer);
        rej({ code: "cancelled", message: "Cancelled" });
      },
      { once: true },
    );
  });
}

async function runDemoInfer(
  req: {
    provider: string;
    model: string;
    system: string;
    prompt: string;
    maxTokens: number;
    demoFail?: string;
  },
  signal?: AbortSignal,
) {
  const m = DEMO_MODELS[req.provider]?.m[req.model];
  if (!m) {
    throw { code: "api_error", message: "Model not found in demo registry" } satisfies GatewayErr;
  }
  const t0 = performance.now();
  if (req.demoFail === "timeout") {
    await waitAbortable(1500, signal);
    throw { code: "timeout", message: "No response after 30 s (simulated)" } satisfies GatewayErr;
  }
  await waitAbortable((500 + Math.random() * 1100) * m[2], signal);
  if (req.demoFail === "rate_limit") {
    throw {
      code: "rate_limit",
      message: "429 Too Many Requests (simulated)",
      retryAfterMs: 20000,
    } satisfies GatewayErr;
  }
  if (req.demoFail === "api_error") {
    throw { code: "api_error", message: "HTTP 503 from provider (simulated)" } satisfies GatewayErr;
  }
  let h = [...req.model].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  const picks: string[] = [];
  for (let i = 0; i < 3; i++) {
    picks.push(DEMO_POOL[h % DEMO_POOL.length]!);
    h = Math.floor(h / 3) + i * 5 + 1;
  }
  const inT = Math.max(4, Math.ceil((req.system + req.prompt).length / 4));
  const outT = Math.min(req.maxTokens, Math.round(70 + Math.random() * 90));
  return {
    requestId: `demo_req_${uid("").slice(1)}`,
    text: `(Demo data, not a real response.) ${Array.from(new Set(picks)).join(" ")}`,
    latencyMs: Math.round(performance.now() - t0),
    inputTokens: inT,
    outputTokens: outT,
    costUsd: (inT * m[0] + outT * m[1]) / 1_000_000,
  };
}

async function runLiveInfer(
  req: {
    provider: string;
    model: string;
    system: string;
    prompt: string;
    temperature: number;
    maxTokens: number;
  },
  signal?: AbortSignal,
) {
  const response = await fetch("/api/inference", {
    method: "POST",
    headers: { "content-type": "application/json" },
    signal,
    body: JSON.stringify({
      providerId: req.provider,
      modelId: req.model,
      prompt: req.prompt,
      systemPrompt: req.system || undefined,
      temperature: req.temperature,
      maxTokens: req.maxTokens,
    }),
  });
  const body = (await response.json()) as {
    error?: string;
    text?: string;
    latencyMs?: number;
    upstreamId?: string | null;
    usage?: { promptTokens?: number; completionTokens?: number; totalTokens?: number };
    cost?: { totalUsd?: number };
  };
  if (!response.ok || !body.text) {
    const msg = body.error || `HTTP ${response.status} from gateway`;
    let code: GatewayErr["code"] = "api_error";
    if (response.status === 429) code = "rate_limit";
    else if (response.status === 401 || response.status === 403 || /not configured/i.test(msg)) {
      code = "auth";
    } else if (response.status === 408 || response.status === 504 || /timed out/i.test(msg)) {
      code = "timeout";
    }
    throw { code, message: msg } satisfies GatewayErr;
  }
  return {
    requestId: body.upstreamId || `req_${uid("").slice(1)}`,
    text: body.text,
    latencyMs: body.latencyMs ?? 0,
    inputTokens: body.usage?.promptTokens,
    outputTokens: body.usage?.completionTokens,
    costUsd: body.cost?.totalUsd,
  };
}

/* =====================================================================
 * WorkflowDefinition <-> WsGraph Mappers
 * ===================================================================== */

function workflowDefToWsGraph(wf: WorkflowDefinition): WsGraph {
  const routerNodes = wf.nodes.filter((n) => n.type === "router");
  const routerIds = new Set(routerNodes.map((n) => n.id));
  const modelSysList = wf.nodes
    .filter((n) => n.type === "model")
    .map((n) => ((n.data.config as ModelNodeConfig | undefined)?.systemPrompt ?? "").trim());
  const sharedSystemPrompt =
    modelSysList.length > 0 && modelSysList.every((s) => s === modelSysList[0])
      ? modelSysList[0]!
      : "";

  const nodes: WsNode[] = [];
  for (const n of wf.nodes) {
    if (n.type === "router" || n.type === "mcp_tool") continue;
    if (n.type === "input") {
      const cfg = n.data.config as {
        prompt?: string;
        variables?: Array<{ key: string; value: string }>;
      };
      let prompt = cfg.prompt ?? "";
      for (const v of cfg.variables ?? []) {
        if (v.key) {
          prompt = prompt.replaceAll(`{{${v.key}}}`, v.value);
        }
      }
      nodes.push(
        makeNode(n.id, "input", n.position.x, n.position.y, {
          label: n.data.label === "Prompt Input" ? "" : n.data.label,
          prompt,
          system: sharedSystemPrompt,
        }),
      );
    } else if (n.type === "model") {
      const cfg = n.data.config as ModelNodeConfig;
      const nodeSys = (cfg.systemPrompt ?? "").trim();
      nodes.push(
        makeNode(n.id, "provider", n.position.x, n.position.y, {
          label: n.data.label,
          provider: cfg.providerId,
          model: cfg.modelId,
          system: sharedSystemPrompt && nodeSys === sharedSystemPrompt ? "" : (cfg.systemPrompt ?? ""),
          temperature: cfg.temperature ?? 0.3,
          maxTokens: cfg.maxTokens ?? 400,
        }),
      );
    } else if (n.type === "compare") {
      nodes.push(
        makeNode(n.id, "compare", n.position.x, n.position.y, {
          label: n.data.label === "Parallel Compare" ? "" : n.data.label,
        }),
      );
    } else if (n.type === "output") {
      const shiftedX =
        routerNodes.length > 0 && n.position.x > 1100 ? 940 : n.position.x;
      nodes.push(
        makeNode(n.id, "output", shiftedX, n.position.y, {
          label: n.data.label === "Routed Output" || n.data.label === "Final Output" ? "" : n.data.label,
        }),
      );
    }
  }

  // Collapse compare -> router -> output into compare -> output cleanly
  const nodeIdSet = new Set(nodes.map((n) => n.id));
  const edges: WsEdge[] = [];
  const edgePairSet = new Set<string>();

  for (const e of wf.edges) {
    if (routerIds.has(e.target)) {
      const outgoing = wf.edges.filter((x) => x.source === e.target);
      for (const outEdge of outgoing) {
        if (nodeIdSet.has(e.source) && nodeIdSet.has(outEdge.target)) {
          const key = `${e.source}->${outEdge.target}`;
          if (!edgePairSet.has(key)) {
            edgePairSet.add(key);
            edges.push(makeEdge(e.source, outEdge.target));
          }
        }
      }
      continue;
    }
    if (routerIds.has(e.source)) continue;
    if (nodeIdSet.has(e.source) && nodeIdSet.has(e.target)) {
      const key = `${e.source}->${e.target}`;
      if (!edgePairSet.has(key)) {
        edgePairSet.add(key);
        edges.push({ id: e.id, source: e.source, target: e.target });
      }
    }
  }

  return {
    id: wf.id,
    name: wf.name,
    version: 1,
    updated: wf.updatedAt ? Date.parse(wf.updatedAt) || Date.now() : Date.now(),
    nodes,
    edges,
  };
}

function wsGraphToWorkflowDef(
  g: WsGraph,
  baseMeta?: WorkflowDefinition,
): WorkflowDefinition {
  const nowIso = new Date().toISOString();
  const inputSys = g.nodes.find((n) => n.type === "input")?.cfg.system ?? "";

  return {
    id: g.id,
    name: g.name.trim() || "Untitled workflow",
    description:
      baseMeta?.description ?? "Visual AI inference workflow built in Pactline Workspace.",
    isPreset: baseMeta?.isPreset,
    createdAt: baseMeta?.createdAt ?? nowIso,
    updatedAt: nowIso,
    nodes: g.nodes.map((n) => {
      if (n.type === "input") {
        return {
          id: n.id,
          type: "input",
          position: { x: n.x, y: n.y },
          data: {
            label: n.cfg.label || "Prompt Input",
            config: { prompt: n.cfg.prompt, variables: [] },
          },
        };
      }
      if (n.type === "provider") {
        return {
          id: n.id,
          type: "model",
          position: { x: n.x, y: n.y },
          data: {
            label: n.cfg.label || n.cfg.model || "Provider",
            config: {
              providerId: (n.cfg.provider || "pollinations") as ProviderId,
              modelId: n.cfg.model || "openai-fast",
              systemPrompt: n.cfg.system || inputSys,
              temperature: n.cfg.temperature,
              maxTokens: n.cfg.maxTokens,
            },
          },
        };
      }
      if (n.type === "compare") {
        return {
          id: n.id,
          type: "compare",
          position: { x: n.x, y: n.y },
          data: {
            label: n.cfg.label || "Parallel Compare",
            config: { requireAllSuccess: false },
          },
        };
      }
      return {
        id: n.id,
        type: "output",
        position: { x: n.x, y: n.y },
        data: {
          label: n.cfg.label || "Final Output",
          config: { format: "text", includeTrace: true },
        },
      };
    }),
    edges: g.edges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
    })),
  };
}

function buildExampleGraph(
  catalog: Record<string, { n: string; m: Record<string, { configured: boolean }> }>,
  mode: GatewayMode,
): WsGraph {
  if (mode === "live") {
    const preset = createSmartInferenceRoutePreset();
    const mapped = workflowDefToWsGraph(preset);
    // Use compact 5-node positioning matching Pactline Inference Workspace.html
    return {
      ...mapped,
      nodes: mapped.nodes.map((n) => {
        if (n.type === "input") return { ...n, x: 40, y: 150 };
        if (n.id === "node-model-a") return { ...n, x: 340, y: 40 };
        if (n.id === "node-model-b") return { ...n, x: 340, y: 260 };
        if (n.type === "compare") return { ...n, x: 640, y: 150 };
        return { ...n, x: 940, y: 150 };
      }),
    };
  }
  const flat = Object.entries(catalog).flatMap(([p, v]) =>
    Object.keys(v.m).map((m) => ({ provider: p, model: m })),
  );
  const pickAt = (idx: number) =>
    flat.length ? flat[idx % flat.length]! : { provider: "openai", model: "gpt-4.1-mini" };
  const a = pickAt(1);
  const b = pickAt(3);
  return {
    id: "smart-inference-route",
    name: "Smart Inference Route",
    version: 1,
    nodes: [
      makeNode("n_input", "input", 40, 150, {
        prompt:
          "Explain the trade-offs between REST and GraphQL for a mobile backend in under 120 words.",
        system: "You are a concise senior backend engineer.",
      }),
      makeNode("n_prov_a", "provider", 340, 40, { label: "Provider A", ...a }),
      makeNode("n_prov_b", "provider", 340, 260, { label: "Provider B", ...b }),
      makeNode("n_compare", "compare", 640, 150),
      makeNode("n_output", "output", 940, 150),
    ],
    edges: [
      makeEdge("n_input", "n_prov_a"),
      makeEdge("n_input", "n_prov_b"),
      makeEdge("n_prov_a", "n_compare"),
      makeEdge("n_prov_b", "n_compare"),
      makeEdge("n_compare", "n_output"),
    ],
  };
}

/* =====================================================================
 * Pure Diff / Overlap Helpers
 * ===================================================================== */

function extractWords(t: string): string[] {
  return t.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
}

function jaccardSimilarity(a: string, b: string): number {
  const A = new Set(extractWords(a));
  const B = new Set(extractWords(b));
  let inter = 0;
  A.forEach((w) => {
    if (B.has(w)) inter += 1;
  });
  return Math.round((100 * inter) / (A.size + B.size - inter || 1));
}

function DiffText({ text, others }: { text: string; others: string[] }) {
  if (!others.length) return <>{text}</>;
  const otherSet = new Set(others.flatMap(extractWords));
  const parts = text.split(/(\s+)/);
  return (
    <>
      {parts.map((part, idx) => {
        const w = extractWords(part)[0];
        if (w && !otherSet.has(w)) {
          return <mark key={idx}>{part}</mark>;
        }
        return <Fragment key={idx}>{part}</Fragment>;
      })}
    </>
  );
}

/* =====================================================================
 * LocalStorage Helpers for Full Snapshot History
 * ===================================================================== */

function readLocalRuns(wfId: string): WsRunRecord[] {
  try {
    const raw = localStorage.getItem(RUNS_LS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as WsRunRecord[];
    return Array.isArray(parsed) ? parsed.filter((r) => r.wf === wfId) : [];
  } catch {
    return [];
  }
}

function writeLocalRun(rec: WsRunRecord) {
  try {
    const raw = localStorage.getItem(RUNS_LS_KEY);
    const list: WsRunRecord[] = raw ? (JSON.parse(raw) as WsRunRecord[]) : [];
    const next = [rec, ...list.filter((r) => r.id !== rec.id)].slice(0, 40);
    localStorage.setItem(RUNS_LS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota issues.
  }
}

function getLocalRun(runId: string): WsRunRecord | null {
  try {
    const raw = localStorage.getItem(RUNS_LS_KEY);
    if (!raw) return null;
    const list = JSON.parse(raw) as WsRunRecord[];
    return list.find((r) => r.id === runId) ?? null;
  } catch {
    return null;
  }
}

function serverExecToWsRun(exec: WorkflowExecutionRecord, fallbackGraph: WsGraph): WsRunRecord {
  const rt: WsRunRecord["rt"] = { st: {}, res: {}, err: {}, pick: {} };
  const comparisons = exec.finalOutput?.comparisons ?? [];
  const resMap: Record<string, WsNodeRes> = {};
  const stMap: Record<string, NodeSt> = {};
  const errMap: Record<string, GatewayErr> = {};

  for (const [nid, nr] of Object.entries(exec.nodeResults)) {
    const mappedSt: NodeSt =
      nr.status === "completed"
        ? "ok"
        : nr.status === "failed"
          ? "failed"
          : nr.status === "running"
            ? "running"
            : "idle";
    stMap[nid] = mappedSt;
    if (nr.error) {
      errMap[nid] = { code: "api_error", message: nr.error };
    }
    if (nr.nodeType === "model" && nr.status === "completed") {
      const m = nr.metrics;
      const outObj = nr.output as { text?: string; upstreamId?: string } | undefined;
      resMap[nid] = {
        kind: "response",
        source: "live",
        nodeId: nid,
        label: nr.label,
        provider: m?.providerId ?? "",
        providerName: m?.providerName ?? m?.providerId ?? "Provider",
        model: m?.modelId ?? "",
        requestId: outObj?.upstreamId ?? exec.id,
        text: outObj?.text ?? "",
        latency: m?.latencyMs ?? nr.durationMs ?? 0,
        inT: m?.promptTokens,
        outT: m?.completionTokens,
        cost: m?.costUsd,
      };
    }
  }

  const cmpNode = fallbackGraph.nodes.find((n) => n.type === "compare");
  if (cmpNode && comparisons.length > 0) {
    const items: ProviderResponseItem[] = comparisons
      .filter((c) => c.status === "completed" && c.text)
      .map((c) => ({
        kind: "response",
        source: "live",
        nodeId: c.nodeId,
        label: c.nodeLabel,
        provider: c.providerId,
        providerName: c.providerName,
        model: c.modelId,
        requestId: exec.id,
        text: c.text ?? "",
        latency: c.latencyMs,
        inT: c.usage?.promptTokens,
        outT: c.usage?.completionTokens,
        cost: c.costUsd,
      }));
    if (items.length > 0) {
      resMap[cmpNode.id] = { kind: "compare", items };
      stMap[cmpNode.id] = "ok";
    }
    if (exec.finalOutput?.selectedNodeId) {
      rt.pick[cmpNode.id] = exec.finalOutput.selectedNodeId;
    }
  }

  rt.st = stMap;
  rt.res = resMap;
  rt.err = errMap;

  return {
    id: exec.id,
    wf: exec.workflowId,
    name: exec.workflowName,
    at: Date.parse(exec.startedAt) || Date.now(),
    mode: "live",
    state: exec.status,
    ms: exec.totalDurationMs ?? 0,
    cost: exec.totalCostUsd,
    tok: exec.totalTokens,
    rt,
    logs: exec.logs.map((l) => ({
      t: Date.parse(l.timestamp) || Date.now(),
      l: l.level === "success" ? "ok" : l.level,
      n: l.nodeLabel ?? "workflow",
      m: l.message,
    })),
    graph: {
      nodes: JSON.parse(JSON.stringify(fallbackGraph.nodes)) as WsNode[],
      edges: JSON.parse(JSON.stringify(fallbackGraph.edges)) as WsEdge[],
    },
    selectedAt: exec.finalOutput?.selectedNodeId ? Date.parse(exec.completedAt || exec.startedAt) : null,
  };
}

/* =====================================================================
 * Component
 * ===================================================================== */

export function WorkspaceShell({
  initialWorkflow,
  initialWorkflows,
}: WorkspaceShellProps) {
  const cvRef = useRef<HTMLDivElement | null>(null);
  const openBtnRef = useRef<HTMLButtonElement | null>(null);

  // Preserve WorkflowDefinition metadata by ID for clean round-trip persistence
  const wfMetaMapRef = useRef<Record<string, WorkflowDefinition>>({});
  if (initialWorkflow) {
    wfMetaMapRef.current[initialWorkflow.id] = initialWorkflow;
  }
  for (const w of initialWorkflows ?? []) {
    wfMetaMapRef.current[w.id] = w;
  }

  // Catalog state (live from /api/providers or demo models)
  const [liveCatalog, setLiveCatalog] = useState<
    Record<string, { n: string; m: Record<string, { configured: boolean }> }>
  >(() => {
    const out: Record<string, { n: string; m: Record<string, { configured: boolean }> }> = {};
    for (const p of PROVIDERS) {
      out[p.id] = {
        n: p.name,
        m: Object.fromEntries(p.models.map((m) => [m.id, { configured: p.keyless }])),
      };
    }
    return out;
  });

  const demoCatalog = useMemo(() => {
    const out: Record<string, { n: string; m: Record<string, { configured: boolean }> }> = {};
    for (const [id, info] of Object.entries(DEMO_MODELS)) {
      out[id] = {
        n: info.n,
        m: Object.fromEntries(Object.keys(info.m).map((m) => [m, { configured: true }])),
      };
    }
    return out;
  }, []);

  const [mode, setMode] = useState<GatewayMode>("live");
  const CAT = mode === "demo" ? demoCatalog : liveCatalog;

  // Saved workflows list for Open dropdown
  const [savedList, setSavedList] = useState<
    Array<{ id: string; name: string; updated: number; isPreset?: boolean }>
  >(() =>
    (initialWorkflows ?? []).map((w) => ({
      id: w.id,
      name: w.name,
      updated: Date.parse(w.updatedAt) || Date.now(),
      isPreset: w.isPreset,
    })),
  );

  // Active graph & UI state
  const [graph, setGraph] = useState<WsGraph>(() => {
    const base = initialWorkflow ?? createSmartInferenceRoutePreset();
    return workflowDefToWsGraph(base);
  });
  const [view, setView] = useState<{ x: number; y: number; k: number }>({
    x: 0,
    y: 0,
    k: 1,
  });
  const [sel, setSel] = useState<{ k: "n" | "e"; id: string } | null>(null);
  const [dirty, setDirty] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(() =>
    initialWorkflow?.updatedAt ? Date.parse(initialWorkflow.updatedAt) || null : null,
  );
  const [noInsp, setNoInsp] = useState(false);

  // Runtime / execution state
  const [rt, setRt] = useState<WsRuntime>(freshRuntime);
  const [runId, setRunId] = useState<string | null>(null);
  const [logs, setLogs] = useState<WsLog[]>([]);
  const [runState, setRunState] = useState<RunState>("idle");
  const [pillNote, setPillNote] = useState("");
  const [viewing, setViewing] = useState<{ at: number } | null>(null);
  const [stash, setStash] = useState<StashState | null>(null);
  const [tot, setTot] = useState<{ ms: number; tok: number; cost: number }>({
    ms: 0,
    tok: 0,
    cost: 0,
  });
  const [tickNow, setTickNow] = useState(0);

  // Bottom console & menus
  const [bottomTab, setBottomTab] = useState<BottomTab>("logs");
  const [bpMin, setBpMin] = useState(false);
  const [bpTall, setBpTall] = useState(false);
  const [mobilePanel, setMobilePanel] = useState<MobilePanel>("canvas");
  const [libQuery, setLibQuery] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number }>({
    top: 56,
    left: 16,
  });
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [historyRuns, setHistoryRuns] = useState<WsRunRecord[]>([]);

  // Interactive drag/connect state
  const [pendingConn, setPendingConn] = useState<{ from: string; rev: boolean } | null>(null);
  const [dragState, setDragState] = useState<
    | { k: "pan"; sx: number; sy: number }
    | { k: "node"; id: string; dx: number; dy: number; moved: boolean }
    | { k: "conn"; from: string; rev: boolean; sx: number; sy: number; moved: boolean }
    | null
  >(null);
  const [mousePos, setMousePos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const spawnRef = useRef(0);
  const toastTimerRef = useRef<number>(0);
  const lockRef = useRef(false);
  const ctlRef = useRef<{
    stop: boolean;
    t0: number;
    aborts: Set<AbortController>;
  } | null>(null);

  // Keep mutable refs for async execution loop
  const graphRef = useRef(graph);
  graphRef.current = graph;
  const rtRef = useRef(rt);
  rtRef.current = rt;
  const logsRef = useRef(logs);
  logsRef.current = logs;
  const totRef = useRef(tot);
  totRef.current = tot;
  const modeRef = useRef(mode);
  modeRef.current = mode;

  const toast = useCallback((m: string) => {
    setToastMsg(m);
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 2800);
  }, []);

  const isRunning = Boolean(ctlRef.current);
  const isLocked = Boolean(ctlRef.current) || Boolean(viewing) || lockRef.current;

  /* ---- Fetch real catalog & workflows on mount ---- */
  useEffect(() => {
    let cancelled = false;
    fetch("/api/providers")
      .then((r) => r.json())
      .then(
        (body: {
          providers?: Array<{
            id: string;
            name: string;
            models: Array<{ id: string }>;
            probe: ProviderProbe;
          }>;
        }) => {
          if (cancelled || !Array.isArray(body.providers)) return;
          const next: Record<string, { n: string; m: Record<string, { configured: boolean }> }> =
            {};
          for (const p of body.providers) {
            next[p.id] = {
              n: p.name,
              m: Object.fromEntries(
                p.models.map((m) => [m.id, { configured: p.probe.configured }]),
              ),
            };
          }
          setLiveCatalog(next);
        },
      )
      .catch(() => {
        // Keep initial PROVIDERS catalog.
      });

    fetch("/api/workflows")
      .then((r) => r.json())
      .then((body: { workflows?: WorkflowDefinition[] }) => {
        if (cancelled || !Array.isArray(body.workflows)) return;
        for (const w of body.workflows) {
          wfMetaMapRef.current[w.id] = w;
        }
        setSavedList(
          body.workflows.map((w) => ({
            id: w.id,
            name: w.name,
            updated: Date.parse(w.updatedAt) || Date.now(),
            isPreset: w.isPreset,
          })),
        );
      })
      .catch(() => {
        // Ignore workflow fetch error cleanly.
      });

    return () => {
      cancelled = true;
    };
  }, []);

  /* ---- Refresh run history when workflow changes ---- */
  const refreshHistory = useCallback(async (wfId: string, curGraph: WsGraph) => {
    const local = readLocalRuns(wfId);
    try {
      const res = await fetch(`/api/executions?workflowId=${encodeURIComponent(wfId)}`);
      if (res.ok) {
        const body = (await res.json()) as { executions?: WorkflowExecutionRecord[] };
        const serverRuns = (body.executions ?? []).map((e) =>
          serverExecToWsRun(e, curGraph),
        );
        const byId = new Map<string, WsRunRecord>();
        for (const sr of serverRuns) byId.set(sr.id, sr);
        for (const lr of local) byId.set(lr.id, lr);
        const merged = Array.from(byId.values()).sort((a, b) => b.at - a.at);
        setHistoryRuns(merged);
        return;
      }
    } catch {
      // Fallback to localStorage runs.
    }
    setHistoryRuns(local.sort((a, b) => b.at - a.at));
  }, []);

  useEffect(() => {
    refreshHistory(graph.id, graph);
  }, [graph.id, refreshHistory]);

  /* ---- Live timer during execution ---- */
  useEffect(() => {
    if (runState !== "running") return;
    const id = window.setInterval(() => {
      if (!ctlRef.current) return;
      setTickNow(performance.now());
      setTot((prev) => ({
        ...prev,
        ms: performance.now() - (ctlRef.current?.t0 ?? performance.now()),
      }));
    }, 200);
    return () => window.clearInterval(id);
  }, [runState]);

  /* ---- Graph Accessors & Helpers ---- */
  const nodeMap = useMemo(() => {
    const m = new Map<string, WsNode>();
    for (const n of graph.nodes) m.set(n.id, n);
    return m;
  }, [graph.nodes]);

  const insOf = useCallback(
    (id: string) => graph.edges.filter((e) => e.target === id),
    [graph.edges],
  );
  const outsOf = useCallback(
    (id: string) => graph.edges.filter((e) => e.source === id),
    [graph.edges],
  );

  const pname = useCallback(
    (c: { provider: string }) => CAT[c.provider]?.n || c.provider || "Provider",
    [CAT],
  );

  const dname = useCallback(
    (n: WsNode) =>
      n.cfg.label ||
      (n.type === "provider"
        ? n.cfg.model
          ? `${pname(n.cfg)} · ${n.cfg.model}`
          : "Provider"
        : NODE_TYPES_META[n.type].n),
    [pname],
  );

  /* ---- View / Zoom / Fit ---- */
  const fit = useCallback(
    (targetNodes?: WsNode[]) => {
      const cv = cvRef.current;
      const list = targetNodes ?? graphRef.current.nodes;
      if (!cv || !list.length) {
        setView({ x: 0, y: 0, k: 1 });
        return;
      }
      const r = cv.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const x0 = Math.min(...list.map((n) => n.x));
      const y0 = Math.min(...list.map((n) => n.y));
      const x1 = Math.max(...list.map((n) => n.x + NODE_W));
      const y1 = Math.max(...list.map((n) => n.y + NODE_H));
      const k = Math.min(
        1.1,
        Math.max(0.35, Math.min((r.width - 100) / Math.max(1, x1 - x0), (r.height - 100) / Math.max(1, y1 - y0))),
      );
      setView({
        k,
        x: (r.width - (x1 - x0) * k) / 2 - x0 * k,
        y: (r.height - (y1 - y0) * k) / 2 - y0 * k,
      });
    },
    [],
  );

  useEffect(() => {
    const id = requestAnimationFrame(() => fit(graph.nodes));
    return () => cancelAnimationFrame(id);
    // Fit on initial mount / workflow switch / mobile canvas activation
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [graph.id, mobilePanel]);

  const zoomAt = useCallback((f: number, cx: number, cy: number) => {
    setView((prev) => {
      const k = Math.min(1.8, Math.max(0.3, prev.k * f));
      const ratio = k / prev.k;
      return {
        k,
        x: cx - (cx - prev.x) * ratio,
        y: cy - (cy - prev.y) * ratio,
      };
    });
  }, []);

  const zoomCenter = useCallback(
    (f: number) => {
      const r = cvRef.current?.getBoundingClientRect();
      if (!r) return;
      zoomAt(f, r.width / 2, r.height / 2);
    },
    [zoomAt],
  );

  const toWorld = useCallback(
    (cx: number, cy: number) => {
      const r = cvRef.current?.getBoundingClientRect();
      const left = r?.left ?? 0;
      const top = r?.top ?? 0;
      return {
        x: (cx - left - view.x) / view.k,
        y: (cy - top - view.y) / view.k,
      };
    },
    [view],
  );

  /* ---- Load Graph ---- */
  const loadGraph = useCallback(
    (next: WsGraph, saved?: boolean) => {
      const cloned: WsGraph = JSON.parse(JSON.stringify(next));
      cloned.nodes.forEach((n) => {
        n.cfg = { ...NODE_TYPES_META[n.type].def, ...n.cfg };
      });
      setGraph(cloned);
      setSel(null);
      setPendingConn(null);
      setViewing(null);
      setStash(null);
      setRt(freshRuntime());
      setRunId(null);
      setLogs([]);
      setTot({ ms: 0, tok: 0, cost: 0 });
      setRunState("idle");
      setPillNote("");
      setSavedAt(saved && cloned.updated ? cloned.updated : null);
      setDirty(false);
      requestAnimationFrame(() => fit(cloned.nodes));
    },
    [fit],
  );

  /* ---- Validation ---- */
  const activeSet = useMemo(() => {
    const f = new Set<string>();
    const b = new Set<string>();
    const dfs = (id: string, s: Set<string>, dir: "out" | "in") => {
      if (s.has(id)) return;
      s.add(id);
      const list = dir === "out" ? outsOf(id) : insOf(id);
      list.forEach((e) => dfs(e.source === id ? e.target : e.source, s, dir));
    };
    graph.nodes.filter((n) => n.type === "input").forEach((n) => dfs(n.id, f, "out"));
    graph.nodes.filter((n) => n.type === "output").forEach((n) => dfs(n.id, b, "in"));
    return new Set([...f].filter((x) => b.has(x)));
  }, [graph.nodes, insOf, outsOf]);

  const validateNode = useCallback(
    (n: WsNode, act: Set<string> = activeSet) => {
      const issues: Array<{ l: "error" | "warn"; m: string }> = [];
      const c = n.cfg;
      const inCount = insOf(n.id).length;
      if (n.type === "input" && !c.prompt.trim()) {
        issues.push({ l: "error", m: "Write a prompt to send." });
      }
      if (n.type === "provider") {
        if (!c.model || !CAT[c.provider]?.m[c.model]) {
          issues.push({
            l: "error",
            m: c.model
              ? `${c.model} isn’t in the available ${mode === "demo" ? "demo" : "gateway"} models. Choose another.`
              : "Choose a provider and model.",
          });
        }
        if (!inCount) {
          issues.push({ l: "error", m: "Connect an Input to this Provider." });
        }
      }
      if (n.type === "compare") {
        if (!inCount) {
          issues.push({ l: "error", m: "Connect at least one Provider." });
        } else if (inCount === 1) {
          issues.push({
            l: "warn",
            m: "Connect a second Provider to compare answers.",
          });
        }
      }
      if (n.type === "output" && !inCount) {
        issues.push({ l: "error", m: "Connect Compare to this Output." });
      }
      if (!act.has(n.id)) {
        issues.push({
          l: "warn",
          m: "Not on the Input → Output path. Connect it, or delete it, before running.",
        });
      }
      return issues;
    },
    [CAT, activeSet, insOf, mode],
  );

  const validateGraph = useCallback(() => {
    const issues: Array<{ m: string; id?: string }> = [];
    for (const t of SINGLETON_TYPES) {
      const count = graph.nodes.filter((n) => n.type === t).length;
      if (!count) {
        issues.push({ m: `Add an ${NODE_TYPES_META[t].n} node. Flow: ${FLOW_LABEL}.` });
      }
      if (count > 1) {
        issues.push({
          m: `A workflow has one ${NODE_TYPES_META[t].n} node; you have ${count}. Delete the extras.`,
        });
      }
    }
    if (!graph.nodes.some((n) => n.type === "provider")) {
      issues.push({ m: "Add at least one Provider node." });
    }
    graph.nodes.forEach((n) => {
      validateNode(n, activeSet).forEach((x) => {
        if (x.l === "error" || !activeSet.has(n.id)) {
          issues.push({ m: `${dname(n)}: ${x.m}`, id: n.id });
        }
      });
    });
    return issues;
  }, [activeSet, dname, graph.nodes, validateNode]);

  /* ---- Derived Status & Metrics ---- */
  const stOf = useCallback(
    (n: WsNode, curRt: WsRuntime = rt): NodeSt => {
      if (n.type === "output") {
        const c = insOf(n.id)[0]?.source;
        if (c && curRt.st[c] === "ok") {
          return curRt.pick[c] ? "ok" : "waiting";
        }
        return curRt.st[n.id] || "idle";
      }
      return curRt.st[n.id] || "idle";
    },
    [insOf, rt],
  );

  const picked = useCallback(
    (compareId: string, curRt: WsRuntime = rt): ProviderResponseItem | null => {
      const pid = curRt.pick[compareId];
      if (!pid) return null;
      const r = curRt.res[pid];
      return r?.kind === "response" ? r : null;
    },
    [rt],
  );

  const errMsg = useCallback(
    (id: string, curRt: WsRuntime = rt): string => {
      const e = curRt.err[id];
      if (!e) return "Failed";
      if (e.code === "rate_limit" && e.retryAfterMs) {
        return `${e.message}. Retry in about ${Math.ceil(e.retryAfterMs / 1000)} s.`;
      }
      return e.message || ERR_LABELS[e.code] || "Failed";
    },
    [rt],
  );

  const metricLabel = useCallback(
    (n: WsNode): string => {
      const s = stOf(n);
      const r = rt.res[n.id];
      if (s === "running") {
        const started = rt.t0[n.id];
        if (started && tickNow > started) {
          return `Running · ${((tickNow - started) / 1000).toFixed(1)} s`;
        }
        return "Running…";
      }
      if (s === "failed") return ERR_LABELS[rt.err[n.id]?.code ?? ""] || "Failed";
      if (n.type === "provider" && s === "ok" && r?.kind === "response") {
        const tokStr =
          isFiniteNum(r.inT) && isFiniteNum(r.outT) ? String(r.inT + r.outT) : "–";
        return `${fmtSecs(r.latency)} · ${tokStr} tok · ${fmtMoney(r.cost)}`;
      }
      if (n.type === "compare" && s === "ok" && r?.kind === "compare") {
        const p = picked(n.id);
        const fl = insOf(n.id).length - r.items.length;
        return p
          ? `Chosen: ${p.label}`
          : `${r.items.length} answer${r.items.length > 1 ? "s" : ""}${
              fl ? `, ${fl} failed` : ""
            } · choose one`;
      }
      if (n.type === "output") {
        if (s === "waiting") return "Waiting for your choice";
        if (s === "ok") {
          const cmpSrc = insOf(n.id)[0]?.source;
          const p = cmpSrc ? picked(cmpSrc) : null;
          if (p) return `${p.label} · ${fmtMoney(p.cost)}`;
        }
      }
      if (n.type === "input" && s === "ok") return "Prompt sent";
      return s === "idle" ? "Not run yet" : "";
    },
    [insOf, picked, rt.err, rt.res, rt.t0, stOf, tickNow],
  );

  const subtitleLabel = useCallback(
    (n: WsNode): string => {
      if (n.type === "input") return n.cfg.prompt || "No prompt yet";
      if (n.type === "provider") {
        if (n.cfg.label && n.cfg.model) return `${pname(n.cfg)} · ${n.cfg.model}`;
        return `Temp ${n.cfg.temperature} · max ${n.cfg.maxTokens} tokens`;
      }
      if (n.type === "compare") return `${insOf(n.id).length} providers connected`;
      return "Final response";
    },
    [insOf, pname],
  );

  /* ---- Reset Runtime When Graph Changes ---- */
  const resetRun = useCallback(() => {
    if (runId && !ctlRef.current) {
      setRt(freshRuntime());
      setRunId(null);
      setRunState("idle");
      setPillNote("");
      setTot({ ms: 0, tok: 0, cost: 0 });
    }
  }, [runId]);

  const guardLocked = useCallback(() => {
    if (isLocked) {
      toast(
        viewing
          ? "You’re viewing a saved run. Choose “Return to editing” first."
          : "Wait for the run to finish.",
      );
      return true;
    }
    return false;
  }, [isLocked, toast, viewing]);

  /* ---- Graph Mutation Actions ---- */
  const connectNodes = useCallback(
    (a: string, b: string, quiet = false): boolean => {
      const A = nodeMap.get(a);
      const B = nodeMap.get(b);
      if (!A || !B) return false;
      let why = "";
      if (a === b) why = "A node can’t connect to itself.";
      else if (NEXT_TYPE[A.type] !== B.type) {
        why =
          NODE_TYPES_META[A.type].n +
          (A.type === "output"
            ? " has no output."
            : ` connects to ${NODE_TYPES_META[NEXT_TYPE[A.type]!].n}, not ${
                NODE_TYPES_META[B.type].n
              }. Flow: ${FLOW_LABEL}`);
      } else if (graph.edges.some((e) => e.source === a && e.target === b)) {
        why = "Already connected.";
      }
      if (why) {
        if (!quiet) toast(why);
        return false;
      }
      setGraph((prev) => {
        const curIns = prev.edges.filter((e) => e.target === b);
        let nextEdges = [...prev.edges];
        if (curIns.length >= MAX_IN[B.type]) {
          nextEdges = nextEdges.filter((e) => e.id !== curIns[0]!.id);
        }
        nextEdges.push(makeEdge(a, b));
        return { ...prev, edges: nextEdges };
      });
      setDirty(true);
      if (!quiet) {
        resetRun();
        toast("Connected");
      }
      return true;
    },
    [graph.edges, nodeMap, resetRun, toast],
  );

  const addNode = useCallback(
    (type: WsNodeType, rawX: number, rawY: number, auto = false) => {
      if (guardLocked()) return;
      if (
        SINGLETON_TYPES.includes(type) &&
        graph.nodes.some((n) => n.type === type)
      ) {
        toast(`A workflow has one ${NODE_TYPES_META[type].n} node.`);
        return;
      }
      let x = rawX;
      let y = rawY;
      let autoFrom: WsNode | null = null;
      if (auto && sel?.k === "n") {
        const selected = nodeMap.get(sel.id);
        if (selected && NEXT_TYPE[selected.type] === type) {
          autoFrom = selected;
          x = selected.x + 280;
          y = selected.y + outsOf(selected.id).length * 110;
        }
      }
      const flat = Object.entries(CAT).flatMap(([p, v]) =>
        Object.keys(v.m).map((m) => ({ provider: p, model: m })),
      );
      const provCount = graph.nodes.filter((n) => n.type === "provider").length;
      const defaultModel = flat.length
        ? flat[(provCount * 3) % flat.length]!
        : { provider: "", model: "" };

      const newNode = makeNode(
        uid("n"),
        type,
        Math.round(x / 8) * 8,
        Math.round(y / 8) * 8,
        type === "provider" ? defaultModel : {},
      );

      setGraph((prev) => {
        const nextEdges = [...prev.edges];
        if (autoFrom) {
          const curIns = nextEdges.filter((e) => e.target === newNode.id);
          if (curIns.length >= MAX_IN[newNode.type]) {
            nextEdges.shift();
          }
          nextEdges.push(makeEdge(autoFrom.id, newNode.id));
        }
        return {
          ...prev,
          nodes: [...prev.nodes, newNode],
          edges: nextEdges,
        };
      });
      setSel({ k: "n", id: newNode.id });
      setDirty(true);
      resetRun();
      setNoInsp(false);
      setMobilePanel("canvas");
      if (autoFrom) toast(`Added and connected to ${dname(autoFrom)}`);
    },
    [CAT, dname, graph.nodes, guardLocked, nodeMap, outsOf, resetRun, sel, toast],
  );

  const deleteSelection = useCallback(() => {
    if (!sel || guardLocked()) return;
    const curSel = sel;
    setGraph((prev) => {
      if (curSel.k === "n") {
        return {
          ...prev,
          nodes: prev.nodes.filter((n) => n.id !== curSel.id),
          edges: prev.edges.filter(
            (e) => e.source !== curSel.id && e.target !== curSel.id,
          ),
        };
      }
      return {
        ...prev,
        edges: prev.edges.filter((e) => e.id !== curSel.id),
      };
    });
    setSel(null);
    setDirty(true);
    resetRun();
    toast("Deleted");
  }, [guardLocked, resetRun, sel, toast]);

  const disconnectSelected = useCallback(() => {
    if (sel?.k !== "n" || guardLocked()) return;
    const id = sel.id;
    const hadEdges = graph.edges.some((e) => e.source === id || e.target === id);
    setGraph((prev) => ({
      ...prev,
      edges: prev.edges.filter((e) => e.source !== id && e.target !== id),
    }));
    setDirty(true);
    resetRun();
    toast(hadEdges ? "Disconnected" : "Nothing to disconnect");
  }, [graph.edges, guardLocked, resetRun, sel, toast]);

  /* ---- Persistence: Save / Open / Delete / Executions ---- */
  const saveWorkflow = useCallback(async () => {
    if (viewing) {
      toast("Return to editing before saving.");
      return;
    }
    const cleanName = graph.name.trim() || "Untitled workflow";
    const now = Date.now();
    const nextGraph: WsGraph = { ...graph, name: cleanName, updated: now };
    const def = wsGraphToWorkflowDef(nextGraph, wfMetaMapRef.current[nextGraph.id]);

    try {
      const res = await fetch("/api/workflows", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(def),
      });
      if (res.ok) {
        const body = (await res.json()) as { workflow?: WorkflowDefinition };
        if (body.workflow) {
          wfMetaMapRef.current[body.workflow.id] = body.workflow;
          setSavedList((prev) => [
            {
              id: body.workflow!.id,
              name: body.workflow!.name,
              updated: Date.parse(body.workflow!.updatedAt) || now,
              isPreset: body.workflow!.isPreset,
            },
            ...prev.filter((x) => x.id !== body.workflow!.id),
          ]);
        }
      }
      try {
        localStorage.setItem(LAST_WF_LS_KEY, nextGraph.id);
        if (
          res.ok &&
          typeof window !== "undefined" &&
          window.location.pathname.startsWith("/app/workspace/")
        ) {
          window.history.replaceState(
            null,
            "",
            `/app/workspace/${encodeURIComponent(nextGraph.id)}`,
          );
        }
      } catch {
        // Ignore storage error.
      }
      setGraph(nextGraph);
      setSavedAt(now);
      setDirty(false);
      toast(`Saved “${cleanName}”`);
    } catch {
      toast("Failed to save workflow");
    }
  }, [graph, toast, viewing]);

  const persistRun = useCallback(
    async (
      curRunId: string,
      curGraph: WsGraph,
      curRt: WsRuntime,
      curLogs: WsLog[],
      curTot: { ms: number; tok: number; cost: number },
      curMode: GatewayMode,
      explicitState?: string,
    ) => {
      const outNode = curGraph.nodes.find((n) => n.type === "output");
      const outSt = outNode ? stOf(outNode, curRt) : "failed";
      const prevLocal = getLocalRun(curRunId);
      const stateMap: Record<string, string> = {
        ok: "completed",
        waiting: "awaiting selection",
        failed: "failed",
      };
      const state = explicitState || stateMap[outSt] || "failed";
      const hasPick = Object.keys(curRt.pick).length > 0;
      const wsRun: WsRunRecord = {
        id: curRunId,
        wf: curGraph.id,
        name: curGraph.name,
        at: prevLocal?.at || Date.now(),
        mode: curMode,
        state,
        ms: Math.round(curTot.ms),
        cost: curTot.cost,
        tok: curTot.tok,
        rt: {
          st: curRt.st,
          res: curRt.res,
          err: curRt.err,
          pick: curRt.pick,
        },
        logs: curLogs.slice(-100),
        graph: {
          nodes: JSON.parse(JSON.stringify(curGraph.nodes)) as WsNode[],
          edges: JSON.parse(JSON.stringify(curGraph.edges)) as WsEdge[],
        },
        selectedAt: hasPick ? prevLocal?.selectedAt || Date.now() : null,
      };
      writeLocalRun(wsRun);

      // Sync to /api/executions so /runs/[runId] and /app/activity reflect this run cleanly
      if (state !== "running") {
        const cmpNode = curGraph.nodes.find((n) => n.type === "compare");
        const cmpRes = cmpNode ? curRt.res[cmpNode.id] : undefined;
        const selectedId = cmpNode ? curRt.pick[cmpNode.id] : undefined;
        const pickedItem =
          selectedId && curRt.res[selectedId]?.kind === "response"
            ? (curRt.res[selectedId] as ProviderResponseItem)
            : null;

        const comparisons: ModelCandidateResult[] = curGraph.nodes
          .filter((n) => n.type === "provider")
          .map((pn) => {
            const pr = curRt.res[pn.id];
            const pe = curRt.err[pn.id];
            if (pr?.kind === "response") {
              return {
                nodeId: pn.id,
                nodeLabel: pr.label,
                providerId: (pr.provider || "pollinations") as ProviderId,
                providerName: pr.providerName,
                modelId: pr.model,
                status: "completed",
                text: pr.text,
                latencyMs: pr.latency,
                usage:
                  isFiniteNum(pr.inT) && isFiniteNum(pr.outT)
                    ? {
                        promptTokens: pr.inT,
                        completionTokens: pr.outT,
                        totalTokens: pr.inT + pr.outT,
                      }
                    : undefined,
                costUsd: pr.cost,
                receivedAt: new Date(wsRun.at).toISOString(),
                evidence: "measured",
              };
            }
            return {
              nodeId: pn.id,
              nodeLabel: pn.cfg.label || pn.cfg.model || "Provider",
              providerId: (pn.cfg.provider || "pollinations") as ProviderId,
              providerName: pn.cfg.provider || "Provider",
              modelId: pn.cfg.model || "",
              status: "failed",
              error: pe?.message ?? "Failed",
              latencyMs: 0,
              receivedAt: new Date(wsRun.at).toISOString(),
              evidence: "measured",
            };
          });

        const nodeResults: Record<string, NodeExecutionResult> = {};
        for (const n of curGraph.nodes) {
          const nst = curRt.st[n.id];
          const nres = curRt.res[n.id];
          const nerr = curRt.err[n.id];
          nodeResults[n.id] = {
            nodeId: n.id,
            nodeType: n.type === "provider" ? "model" : n.type,
            label: n.cfg.label || NODE_TYPES_META[n.type].n,
            status:
              nst === "ok"
                ? "completed"
                : nst === "failed"
                  ? "failed"
                  : nst === "running"
                    ? "running"
                    : "idle",
            startedAt: new Date(wsRun.at).toISOString(),
            completedAt: new Date().toISOString(),
            durationMs: nres?.kind === "response" ? nres.latency : wsRun.ms,
            error: nerr?.message,
            output: nres?.kind === "response" ? { text: nres.text, upstreamId: nres.requestId } : undefined,
            metrics:
              nres?.kind === "response"
                ? {
                    providerId: (nres.provider || "pollinations") as ProviderId,
                    providerName: nres.providerName,
                    modelId: nres.model,
                    latencyMs: nres.latency,
                    promptTokens: nres.inT,
                    completionTokens: nres.outT,
                    totalTokens:
                      isFiniteNum(nres.inT) && isFiniteNum(nres.outT)
                        ? nres.inT + nres.outT
                        : undefined,
                    costUsd: nres.cost,
                    evidence: "measured",
                  }
                : undefined,
          };
        }

        const mappedStatus: WorkflowExecutionRecord["status"] =
          state === "completed"
            ? comparisons.some((c) => c.status === "failed")
              ? "partial"
              : "completed"
            : state === "awaiting selection"
              ? "partial"
              : "failed";

        const serverRecord: WorkflowExecutionRecord = {
          id: curRunId,
          workflowId: curGraph.id,
          workflowName: curGraph.name,
          status: mappedStatus,
          startedAt: new Date(wsRun.at).toISOString(),
          completedAt: new Date().toISOString(),
          totalDurationMs: wsRun.ms,
          totalTokens: wsRun.tok,
          totalCostUsd: wsRun.cost,
          nodeResults,
          logs: curLogs.slice(-100).map((l, idx) => ({
            id: `${curRunId}-log-${idx}`,
            timestamp: new Date(l.t).toISOString(),
            level: l.l === "ok" ? "success" : l.l,
            nodeLabel: l.n,
            message: l.m,
          })),
          finalOutput: pickedItem
            ? {
                text: pickedItem.text,
                format: "text",
                selectedNodeId: pickedItem.nodeId,
                selectedProvider: pickedItem.providerName,
                selectedModel: pickedItem.model,
                policy: "manual",
                reasoning: `${curMode === "demo" ? "Demo data · " : ""}Selected ${pickedItem.label} (${pickedItem.providerName} ${pickedItem.model})`,
                comparisons,
              }
            : cmpRes?.kind === "compare" && cmpRes.items.length > 0
              ? {
                  text: cmpRes.items[0]!.text,
                  format: "text",
                  policy: "manual",
                  reasoning: "Awaiting manual response selection in Compare",
                  comparisons,
                }
              : null,
        };

        try {
          await fetch("/api/executions", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(serverRecord),
          });
        } catch {
          // Non-fatal: local snapshot still preserved.
        }
      }

      refreshHistory(curGraph.id, curGraph);
    },
    [refreshHistory, stOf],
  );

  /* ---- Execution Engine ---- */
  const appendLog = useCallback((l: WsLog["l"], n: WsNode | null, m: string) => {
    const entry: WsLog = {
      t: Date.now(),
      l,
      n: n ? dname(n) : "workflow",
      m,
    };
    logsRef.current = [...logsRef.current, entry];
    setLogs(logsRef.current);
  }, [dname]);

  const runWorkflow = useCallback(async () => {
    if (runState === "running" && ctlRef.current) {
      ctlRef.current.stop = true;
      ctlRef.current.aborts.forEach((a) => a.abort());
      appendLog("warn", null, "Stopping…");
      return;
    }
    if (lockRef.current || ctlRef.current || runState === "validating") return;
    if (viewing) {
      toast("You’re viewing a saved run. Choose “Return to editing” first.");
      return;
    }

    lockRef.current = true;
    setRunState("validating");
    setPillNote("");
    await sleep(150);

    const errs = validateGraph();
    if (errs.length) {
      lockRef.current = false;
      setRunState("idle");
      setPillNote("Fix problems first");
      appendLog(
        "error",
        null,
        `Run blocked: ${errs.length} problem${errs.length > 1 ? "s" : ""}`,
      );
      errs.forEach((x) =>
        appendLog("error", x.id ? nodeMap.get(x.id) ?? null : null, x.m),
      );
      setBottomTab("logs");
      setBpMin(false);
      setMobilePanel("insp");
      const firstNodeErr = errs.find((x) => x.id);
      setSel(firstNodeErr?.id ? { k: "n", id: firstNodeErr.id } : null);
      setNoInsp(false);
      toast("Fix the highlighted problems, then run again");
      return;
    }

    const myCtl = {
      stop: false,
      t0: performance.now(),
      aborts: new Set<AbortController>(),
    };
    ctlRef.current = myCtl;
    lockRef.current = false;

    const newRunId = uid("run");
    const initRt = freshRuntime();
    rtRef.current = initRt;
    setRt(initRt);
    totRef.current = { ms: 0, tok: 0, cost: 0 };
    setTot({ ms: 0, tok: 0, cost: 0 });
    setRunId(newRunId);
    logsRef.current = [];
    setLogs([]);
    setRunState("running");
    setPillNote("");
    setBottomTab("logs");
    setBpMin(false);

    const curGraph = graphRef.current;
    const curMode = modeRef.current;
    const nProv = curGraph.nodes.filter((n) => n.type === "provider").length;
    appendLog(
      "info",
      null,
      `Run ${newRunId} started · ${curMode === "demo" ? "Demo data" : "Gateway"} · ${nProv} provider${
        nProv > 1 ? "s in parallel" : ""
      }`,
    );
    persistRun(newRunId, curGraph, initRt, logsRef.current, totRef.current, curMode, "running");

    const normErr = (e: unknown): GatewayErr => {
      const errObj = e as Partial<GatewayErr> | undefined;
      if (errObj && errObj.code) {
        return {
          code: errObj.code,
          message: errObj.message || ERR_LABELS[errObj.code] || "Request failed",
          retryAfterMs: errObj.retryAfterMs,
        };
      }
      return {
        code: "api_error",
        message: e instanceof Error ? e.message : String(e),
      };
    };

    const setNodeSt = (id: string, st: NodeSt, err?: GatewayErr) => {
      const nextSt = { ...rtRef.current.st, [id]: st };
      const nextT0 =
        st === "running"
          ? { ...rtRef.current.t0, [id]: performance.now() }
          : rtRef.current.t0;
      const nextErr = err ? { ...rtRef.current.err, [id]: err } : rtRef.current.err;
      rtRef.current = {
        ...rtRef.current,
        st: nextSt,
        t0: nextT0,
        err: nextErr,
      };
      setRt(rtRef.current);
    };

    const memo: Record<string, Promise<void>> = {};
    const getExec = (id: string): Promise<void> => {
      if (!memo[id]) memo[id] = execNode(id);
      return memo[id]!;
    };

    async function execNode(id: string): Promise<void> {
      const n = curGraph.nodes.find((x) => x.id === id);
      if (!n) return;
      const ups = curGraph.edges.filter((e) => e.target === id).map((e) => e.source);
      await Promise.all(ups.map(getExec));
      if (myCtl.stop) return;

      const inp = ups
        .filter((u) => rtRef.current.st[u] === "ok")
        .map((u) => rtRef.current.res[u])
        .filter((x): x is WsNodeRes => Boolean(x));

      if (ups.length && !inp.length) {
        setNodeSt(id, "failed", {
          code: "upstream",
          message: "Every upstream node failed",
        });
        appendLog("error", n, "Skipped: every upstream node failed");
        return;
      }

      if (n.type === "output") {
        const cmpId = ups[0]!;
        const cmpOut = rtRef.current.res[cmpId];
        const okItems = cmpOut?.kind === "compare" ? cmpOut.items : [];
        if (okItems.length === 1) {
          rtRef.current = {
            ...rtRef.current,
            pick: { ...rtRef.current.pick, [cmpId]: okItems[0]!.nodeId },
            st: { ...rtRef.current.st, [id]: "ok" },
          };
          setRt(rtRef.current);
          appendLog(
            "info",
            n,
            "Only one provider succeeded, so its response was sent to Output",
          );
        } else {
          appendLog("warn", n, "Waiting for you to choose a response in Compare");
        }
        return;
      }

      setNodeSt(id, "running");
      appendLog(
        "info",
        n,
        n.type === "provider"
          ? `Request sent → ${pname(n.cfg)} ${n.cfg.model}`
          : "Started",
      );

      try {
        let outRes: WsNodeRes;
        if (n.type === "input") {
          outRes = { kind: "input", prompt: n.cfg.prompt, system: n.cfg.system };
        } else if (n.type === "provider") {
          const inpNode = inp[0];
          const promptText = inpNode?.kind === "input" ? inpNode.prompt : "";
          const sysText =
            n.cfg.system || (inpNode?.kind === "input" ? inpNode.system : "");

          const ac = new AbortController();
          let timedOut = false;
          const timer = window.setTimeout(() => {
            timedOut = true;
            ac.abort();
          }, TIMEOUT_MS);
          myCtl.aborts.add(ac);

          let gwResult: {
            requestId: string;
            text: string;
            latencyMs: number;
            inputTokens?: number;
            outputTokens?: number;
            costUsd?: number;
          };
          try {
            if (curMode === "demo") {
              gwResult = await runDemoInfer(
                {
                  provider: n.cfg.provider,
                  model: n.cfg.model,
                  system: sysText,
                  prompt: promptText,
                  maxTokens: n.cfg.maxTokens,
                  demoFail: n.cfg.demoFail,
                },
                ac.signal,
              );
            } else {
              gwResult = await runLiveInfer(
                {
                  provider: n.cfg.provider,
                  model: n.cfg.model,
                  system: sysText,
                  prompt: promptText,
                  temperature: n.cfg.temperature,
                  maxTokens: n.cfg.maxTokens,
                },
                ac.signal,
              );
            }
          } catch (cause) {
            if (timedOut) {
              throw {
                code: "timeout",
                message: `No response after ${TIMEOUT_MS / 1000} s`,
              } satisfies GatewayErr;
            }
            if (myCtl.stop) {
              throw { code: "cancelled", message: "Cancelled" } satisfies GatewayErr;
            }
            throw normErr(cause);
          } finally {
            window.clearTimeout(timer);
            myCtl.aborts.delete(ac);
          }

          if (!gwResult.text) {
            throw {
              code: "api_error",
              message: "The gateway returned no response text",
            } satisfies GatewayErr;
          }

          const item: ProviderResponseItem = {
            kind: "response",
            source: curMode,
            nodeId: n.id,
            label: dname(n),
            provider: n.cfg.provider,
            providerName: pname(n.cfg),
            model: n.cfg.model,
            requestId: gwResult.requestId,
            text: gwResult.text,
            latency: gwResult.latencyMs,
            inT: gwResult.inputTokens,
            outT: gwResult.outputTokens,
            cost: gwResult.costUsd,
          };

          const addTok =
            isFiniteNum(item.inT) && isFiniteNum(item.outT)
              ? item.inT + item.outT
              : 0;
          const addCost = isFiniteNum(item.cost) ? item.cost : 0;
          totRef.current = {
            ms: performance.now() - myCtl.t0,
            tok: totRef.current.tok + addTok,
            cost: totRef.current.cost + addCost,
          };
          setTot(totRef.current);
          outRes = item;
        } else {
          // compare node
          await sleep(250);
          const items = inp.filter(
            (x): x is ProviderResponseItem => x.kind === "response",
          );
          if (!items.length) {
            throw {
              code: "api_error",
              message: "No provider returned a response",
            } satisfies GatewayErr;
          }
          outRes = { kind: "compare", items };
        }

        if (myCtl.stop) throw { code: "cancelled", message: "Cancelled" };
        rtRef.current = {
          ...rtRef.current,
          res: { ...rtRef.current.res, [id]: outRes },
          st: { ...rtRef.current.st, [id]: "ok" },
        };
        setRt(rtRef.current);

        if (outRes.kind === "response") {
          appendLog(
            "ok",
            n,
            `Completed in ${fmtSecs(outRes.latency)} · ${
              isFiniteNum(outRes.inT) ? outRes.inT : "–"
            } in / ${isFiniteNum(outRes.outT) ? outRes.outT : "–"} out tokens · ${fmtMoney(
              outRes.cost,
            )}`,
          );
        } else if (outRes.kind === "compare") {
          appendLog(
            "ok",
            n,
            `${outRes.items.length} response${outRes.items.length > 1 ? "s" : ""} collected`,
          );
        } else {
          appendLog("ok", n, "Completed");
        }
      } catch (cause) {
        const er = normErr(cause);
        if (er.code === "cancelled") {
          setNodeSt(id, "idle");
          return;
        }
        setNodeSt(id, "failed", er);
        appendLog(
          "error",
          n,
          `${ERR_LABELS[er.code] || "Failed"}: ${
            er.code === "rate_limit" && er.retryAfterMs
              ? `${er.message}. Retry in about ${Math.ceil(er.retryAfterMs / 1000)} s.`
              : er.message
          }`,
        );
      }
    }

    await Promise.all(curGraph.nodes.map((n) => getExec(n.id)));

    const stopped = myCtl.stop;
    const finalWall = performance.now() - myCtl.t0;
    totRef.current = { ...totRef.current, ms: finalWall };
    setTot(totRef.current);
    ctlRef.current = null;

    const finalRt = rtRef.current;
    const outNode = curGraph.nodes.find((n) => n.type === "output");
    const outSt = outNode ? stOf(outNode, finalRt) : "failed";
    const anyFail = Object.values(finalRt.st).includes("failed");

    if (stopped) {
      setRunState("idle");
      setPillNote("Stopped");
      appendLog("warn", null, "Run stopped");
      persistRun(newRunId, curGraph, finalRt, logsRef.current, totRef.current, curMode, "stopped");
    } else if (outSt === "ok") {
      setRunState("completed");
      appendLog(
        "ok",
        null,
        `Run completed in ${fmtSecs(totRef.current.ms)}${
          anyFail ? " (some providers failed)" : ""
        }`,
      );
      persistRun(newRunId, curGraph, finalRt, logsRef.current, totRef.current, curMode);
      setBottomTab("res");
      setBpMin(false);
    } else if (outSt === "waiting") {
      setRunState("awaiting");
      appendLog(
        "ok",
        null,
        "All providers finished. Choose a response to send to Output",
      );
      persistRun(newRunId, curGraph, finalRt, logsRef.current, totRef.current, curMode);
      setBottomTab("res");
      setBpMin(false);
    } else {
      setRunState("failed");
      appendLog("error", null, "Run failed: no response reached Output");
      persistRun(newRunId, curGraph, finalRt, logsRef.current, totRef.current, curMode);
    }
  }, [appendLog, dname, nodeMap, persistRun, pname, runState, stOf, toast, validateGraph, viewing]);

  /* ---- Manual Response Selection ("Use this response") ---- */
  const pickResponse = useCallback(
    (compareId: string, providerNodeId: string) => {
      if (ctlRef.current || viewing) {
        toast("This is a saved run. Run again to choose a new response.");
        return;
      }
      const resItem = rtRef.current.res[providerNodeId];
      if (!resItem || resItem.kind !== "response") return;
      const nextRt: WsRuntime = {
        ...rtRef.current,
        pick: { ...rtRef.current.pick, [compareId]: providerNodeId },
      };
      rtRef.current = nextRt;
      setRt(nextRt);
      const cmpNode = nodeMap.get(compareId) ?? null;
      appendLog("ok", cmpNode, `Selected ${resItem.label} for Output`);
      setRunState("completed");
      if (runId) {
        persistRun(runId, graphRef.current, nextRt, logsRef.current, totRef.current, modeRef.current);
      }
    },
    [appendLog, nodeMap, persistRun, runId, toast, viewing],
  );

  /* ---- Restore / Exit Saved Run Snapshot ---- */
  const restoreRun = useCallback(
    (id: string) => {
      if (ctlRef.current) {
        toast("Wait for the run to finish");
        return;
      }
      const x = historyRuns.find((r) => r.id === id) ?? getLocalRun(id);
      if (!x) {
        toast("Run not found");
        return;
      }
      if (!viewing) {
        setStash({
          id: graph.id,
          name: graph.name,
          nodes: JSON.parse(JSON.stringify(graph.nodes)) as WsNode[],
          edges: JSON.parse(JSON.stringify(graph.edges)) as WsEdge[],
          dirty,
        });
      }
      const restoredNodes = JSON.parse(JSON.stringify(x.graph.nodes)) as WsNode[];
      const restoredEdges = JSON.parse(JSON.stringify(x.graph.edges)) as WsEdge[];
      setGraph((prev) => ({
        ...prev,
        nodes: restoredNodes,
        edges: restoredEdges,
      }));
      const nextRt: WsRuntime = { ...freshRuntime(), ...x.rt, t0: {} };
      rtRef.current = nextRt;
      setRt(nextRt);
      setRunId(x.id);
      setViewing({ at: x.at });
      setSel(null);
      setTot({ ms: x.ms, tok: x.tok, cost: x.cost });
      logsRef.current = x.logs || [];
      setLogs(logsRef.current);
      setRunState(x.state === "completed" ? "completed" : "idle");
      setPillNote("");
      setBottomTab("res");
      setBpMin(false);
      requestAnimationFrame(() => fit(restoredNodes));
    },
    [dirty, fit, graph.edges, graph.id, graph.name, graph.nodes, historyRuns, toast, viewing],
  );

  const exitView = useCallback(() => {
    if (!viewing || !stash) return;
    setGraph((prev) => ({
      ...prev,
      nodes: stash.nodes,
      edges: stash.edges,
    }));
    setViewing(null);
    const nextRt = freshRuntime();
    rtRef.current = nextRt;
    setRt(nextRt);
    setRunId(null);
    logsRef.current = [];
    setLogs([]);
    setTot({ ms: 0, tok: 0, cost: 0 });
    setDirty(stash.dirty);
    setStash(null);
    setRunState("idle");
    setPillNote("");
    requestAnimationFrame(() => fit(stash.nodes));
  }, [fit, stash, viewing]);

  /* ---- Pointer Interaction on Canvas ---- */
  const targetsOfPending = useMemo(() => {
    const c = dragState?.k === "conn" ? dragState : pendingConn;
    if (!c) return new Set<string>();
    const fromNode = nodeMap.get(c.from);
    if (!fromNode) return new Set<string>();
    return new Set(
      graph.nodes
        .filter(
          (m) =>
            m.id !== fromNode.id &&
            (c.rev
              ? NEXT_TYPE[m.type] === fromNode.type
              : NEXT_TYPE[fromNode.type] === m.type),
        )
        .map((m) => m.id),
    );
  }, [dragState, graph.nodes, nodeMap, pendingConn]);

  const finishConn = useCallback(
    (c: { from: string; rev: boolean }, targetId: string) => {
      if (c.rev) connectNodes(targetId, c.from);
      else connectNodes(c.from, targetId);
      setPendingConn(null);
    },
    [connectNodes],
  );

  const handleCanvasPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const t = e.target as HTMLElement;
    setMousePos({ x: e.clientX, y: e.clientY });

    const ex = t.closest<HTMLElement>("[data-del-edge]");
    if (ex) {
      if (guardLocked()) return;
      const eid = ex.dataset.delEdge!;
      setGraph((prev) => ({
        ...prev,
        edges: prev.edges.filter((x) => x.id !== eid),
      }));
      setSel(null);
      setDirty(true);
      resetRun();
      return;
    }

    const handleEl = t.closest<HTMLElement>(".h");
    if (handleEl) {
      if (guardLocked()) return;
      const nodeEl = handleEl.closest<HTMLElement>(".node");
      if (!nodeEl) return;
      const id = nodeEl.dataset.id!;
      setPendingConn(null);
      setDragState({
        k: "conn",
        from: id,
        rev: handleEl.classList.contains("h-in"),
        sx: e.clientX,
        sy: e.clientY,
        moved: false,
      });
      return;
    }

    const nd = t.closest<HTMLElement>(".node");
    if (pendingConn) {
      if (nd) finishConn(pendingConn, nd.dataset.id!);
      else setPendingConn(null);
      return;
    }

    if (nd) {
      const id = nd.dataset.id!;
      setSel({ k: "n", id });
      setNoInsp(false);
      if (!isLocked) {
        const n = nodeMap.get(id);
        if (n) {
          const w = toWorld(e.clientX, e.clientY);
          setDragState({
            k: "node",
            id: n.id,
            dx: w.x - n.x,
            dy: w.y - n.y,
            moved: false,
          });
        }
      }
      return;
    }

    const eh = t.closest<HTMLElement>("[data-edge-hit]");
    if (eh) {
      setSel({ k: "e", id: eh.dataset.edgeHit! });
      setNoInsp(false);
      return;
    }

    setSel(null);
    setDragState({ k: "pan", sx: e.clientX - view.x, sy: e.clientY - view.y });
  };

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      setMousePos({ x: e.clientX, y: e.clientY });
      if (!dragState) return;
      if (dragState.k === "pan") {
        setView((prev) => ({
          ...prev,
          x: e.clientX - dragState.sx,
          y: e.clientY - dragState.sy,
        }));
      } else if (dragState.k === "node") {
        const w = toWorld(e.clientX, e.clientY);
        const nx = Math.round((w.x - dragState.dx) / 8) * 8;
        const ny = Math.round((w.y - dragState.dy) / 8) * 8;
        setGraph((prev) => ({
          ...prev,
          nodes: prev.nodes.map((n) =>
            n.id === dragState.id ? { ...n, x: nx, y: ny } : n,
          ),
        }));
        if (!dragState.moved) {
          setDragState((prev) =>
            prev && prev.k === "node" ? { ...prev, moved: true } : prev,
          );
        }
      } else if (dragState.k === "conn") {
        if (!dragState.moved && Math.hypot(e.clientX - dragState.sx, e.clientY - dragState.sy) > 5) {
          setDragState((prev) =>
            prev && prev.k === "conn" ? { ...prev, moved: true } : prev,
          );
        }
      }
    };

    const onUp = (e: PointerEvent) => {
      if (!dragState) return;
      const d = dragState;
      setDragState(null);
      if (d.k === "conn") {
        const nd = document
          .elementFromPoint(e.clientX, e.clientY)
          ?.closest<HTMLElement>(".node");
        if (d.moved && nd && nd.dataset.id !== d.from) {
          finishConn(d, nd.dataset.id!);
        } else if (!d.moved) {
          setPendingConn({ from: d.from, rev: d.rev });
          toast("Now click the node to connect to");
        } else {
          toast("Drop on a highlighted node to connect");
        }
      } else if (d.k === "node" && d.moved) {
        setDirty(true);
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [dragState, finishConn, toWorld, toast]);

  /* ---- Keyboard Shortcuts & Menu Outside Click ---- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const editing = target ? /INPUT|TEXTAREA|SELECT/.test(target.tagName) : false;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "s") {
        e.preventDefault();
        saveWorkflow();
      } else if (mod && e.key === "Enter") {
        e.preventDefault();
        runWorkflow();
      } else if ((e.key === "Delete" || e.key === "Backspace") && !editing) {
        e.preventDefault();
        deleteSelection();
      } else if (e.key === "Escape") {
        setPendingConn(null);
        setDragState(null);
        setMenuOpen(false);
      }
    };
    const onDocClick = (e: globalThis.MouseEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && !t.closest(".pw2-menu") && !t.closest("[data-open-menu]")) {
        setMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("click", onDocClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("click", onDocClick);
    };
  }, [deleteSelection, runWorkflow, saveWorkflow]);

  const handleWheel = (e: ReactWheelEvent<HTMLDivElement>) => {
    const r = cvRef.current?.getBoundingClientRect();
    if (!r) return;
    zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const k = e.dataTransfer.getData("text/plain") as WsNodeType;
    if (NODE_TYPES_META[k]) {
      const w = toWorld(e.clientX, e.clientY);
      addNode(k, w.x - NODE_W / 2, w.y - NODE_H / 2);
    }
  };

  const toggleMenu = (e: ReactMouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (!menuOpen && openBtnRef.current) {
      const r = openBtnRef.current.getBoundingClientRect();
      setMenuPos({
        top: r.bottom + 6,
        left: Math.max(8, Math.min(r.left, window.innerWidth - 300)),
      });
    }
    setMenuOpen((v) => !v);
  };

  const switchMode = (nextMode: GatewayMode) => {
    if (ctlRef.current) {
      toast("Stop the run first");
      return;
    }
    setMode(nextMode);
    if (!viewing) {
      setRt(freshRuntime());
      setRunId(null);
      setRunState("idle");
      setPillNote("");
    }
    toast(
      nextMode === "demo"
        ? "Demo data: responses are simulated"
        : "Using the inference gateway",
    );
  };

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast("Copied");
    } catch {
      toast("Select the text and press Ctrl+C");
    }
  };

  /* ---- Computed Status Pill ---- */
  const pillMeta = useMemo(() => {
    if (viewing) return { text: "Viewing saved run", cls: "" };
    if (pillNote) {
      return {
        text: pillNote,
        cls: runState === "idle" ? "invalid" : "",
      };
    }
    if (runState === "validating") return { text: "Validating…", cls: "running" };
    if (runState === "running") {
      const doneCount = Object.values(rt.st).filter(
        (x) => x === "ok" || x === "failed",
      ).length;
      return {
        text: `Running · ${doneCount} of ${graph.nodes.length}`,
        cls: "running",
      };
    }
    if (runState === "awaiting") return { text: "Awaiting selection", cls: "wait" };
    if (runState === "completed") return { text: "Completed", cls: "ok" };
    if (runState === "failed") return { text: "Failed", cls: "failed" };
    return { text: "Idle", cls: "" };
  }, [graph.nodes.length, pillNote, rt.st, runState, viewing]);

  const svStatusClass = dirty ? "dirty" : savedAt ? "saved" : "";
  const svStatusText = dirty
    ? "Unsaved changes"
    : savedAt
      ? `Saved ${new Date(savedAt).toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        })}`
      : "Not saved yet";

  /* ---- Render Helpers for Cards & Inspector ---- */
  const renderOutputCard = (p: ProviderResponseItem) => (
    <>
      <h4 style={{ marginTop: 0 }}>Final response</h4>
      <div className="rc win">
        <h5>
          {p.label}
          <span className="tag p">
            {p.providerName} · {p.model}
          </span>
          {p.source === "demo" ? (
            <span className="tag am">Demo data</span>
          ) : (
            <span className="tag g">Live</span>
          )}
        </h5>
        <p>{p.text}</p>
        <div className="kv">
          <span>Latency</span>
          <span>{fmtSecs(p.latency)}</span>
          <span>Tokens</span>
          <span>
            {isFiniteNum(p.inT) ? p.inT : "–"} in / {isFiniteNum(p.outT) ? p.outT : "–"} out
          </span>
          <span>Cost</span>
          <span>{fmtMoney(p.cost)}</span>
          <span>Execution ID</span>
          <span>{runId || "–"}</span>
          <span>Request ID</span>
          <span>{p.requestId || "–"}</span>
        </div>
        <button
          type="button"
          className="sm pri"
          onClick={() => copyText(p.text)}
        >
          Copy response
        </button>
      </div>
    </>
  );

  const renderResponseCard = (
    cmpId: string | null,
    r: ProviderResponseItem,
    items: ProviderResponseItem[],
  ) => {
    const many = items.length > 1;
    const latencies = items.map((x) => x.latency).filter(isFiniteNum);
    const costs = items.map((x) => x.cost).filter(isFiniteNum);
    const fastestId =
      many && latencies.length > 1
        ? items.find((x) => x.latency === Math.min(...latencies))?.nodeId
        : "";
    const cheapestId =
      many && costs.length > 1
        ? items.find((x) => x.cost === Math.min(...costs))?.nodeId
        : "";
    const isWinner = Boolean(cmpId && rt.pick[cmpId] === r.nodeId);

    return (
      <div
        key={r.nodeId}
        className={`rc ${isWinner ? "win" : ""}`}
        style={{ marginBottom: cmpId ? 0 : 10 }}
      >
        <h5>
          {r.label}
          <span className="tag p">
            {r.providerName} · {r.model}
          </span>
          {r.nodeId === fastestId ? <span className="tag g">fastest</span> : null}
          {r.nodeId === cheapestId ? <span className="tag g">lowest cost</span> : null}
          {r.source === "demo" ? (
            <span className="tag am">Demo data</span>
          ) : (
            <span className="tag g">Live</span>
          )}
        </h5>
        <p>
          {many ? (
            <DiffText
              text={r.text}
              others={items.filter((x) => x !== r).map((x) => x.text)}
            />
          ) : (
            r.text
          )}
        </p>
        <div className="mt">
          <span>{fmtSecs(r.latency)}</span>
          <span>
            {isFiniteNum(r.inT) ? r.inT : "–"} in / {isFiniteNum(r.outT) ? r.outT : "–"} out
          </span>
          <span>{fmtMoney(r.cost)}</span>
        </div>
        {cmpId ? (
          <div style={{ display: "flex", gap: 6 }}>
            <button
              type="button"
              className={`sm ${isWinner ? "" : "pri"}`}
              disabled={Boolean(viewing)}
              onClick={() => pickResponse(cmpId, r.nodeId)}
            >
              {isWinner ? "✓ Sent to Output" : "Use this response"}
            </button>
            <button
              type="button"
              className="sm"
              title="Select the originating node"
              onClick={() => {
                setSel({ k: "n", id: r.nodeId });
                setNoInsp(false);
                setMobilePanel("insp");
              }}
            >
              Show node
            </button>
          </div>
        ) : null}
      </div>
    );
  };

  const renderFailCard = (n: WsNode) => (
    <div key={n.id} className="rc fail">
      <h5>
        {dname(n)}
        <span className="tag r">failed</span>
      </h5>
      <div className="mt" style={{ fontFamily: "inherit" }}>
        {errMsg(n.id)}
      </div>
      <div>
        <button
          type="button"
          className="sm"
          onClick={() => {
            setSel({ k: "n", id: n.id });
            setNoInsp(false);
            setMobilePanel("insp");
          }}
        >
          Show node
        </button>
      </div>
    </div>
  );

  const selectedNode = sel?.k === "n" ? nodeMap.get(sel.id) ?? null : null;
  const selectedEdge =
    sel?.k === "e" ? graph.edges.find((e) => e.id === sel.id) ?? null : null;

  const updateSelectedNodeCfg = (
    key: keyof WsNodeConfig,
    val: string | number,
  ) => {
    if (!selectedNode || isLocked) return;
    setGraph((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) => {
        if (n.id !== selectedNode.id) return n;
        const nextCfg = { ...n.cfg, [key]: val };
        if (key === "provider") {
          nextCfg.model = Object.keys(CAT[String(val)]?.m || {})[0] || "";
        }
        return { ...n, cfg: nextCfg };
      }),
    }));
    setDirty(true);
    if (runId && key !== "label") {
      resetRun();
    }
  };

  /* ---- Edge Geometry Helpers ---- */
  const edgePt = (n: WsNode, isOut: boolean) => ({
    x: n.x + (isOut ? NODE_W : 0),
    y: n.y + NODE_H / 2,
  });
  const bezierPath = (p: { x: number; y: number }, q: { x: number; y: number }) => {
    const d = Math.max(50, Math.abs(q.x - p.x) / 2);
    return `M${p.x} ${p.y}C${p.x + d} ${p.y} ${q.x - d} ${q.y} ${q.x} ${q.y}`;
  };

  const activeConn = dragState?.k === "conn" ? dragState : pendingConn;
  let tmpEdgePath = "";
  if (activeConn) {
    const fromN = nodeMap.get(activeConn.from);
    if (fromN) {
      const wPt = toWorld(mousePos.x, mousePos.y);
      const p = activeConn.rev ? wPt : edgePt(fromN, true);
      const q = activeConn.rev ? edgePt(fromN, false) : wPt;
      tmpEdgePath = bezierPath(p, q);
    }
  }

  /* ---- Bottom Results Calculation ---- */
  const compareNode = graph.nodes.find((n) => n.type === "compare") ?? null;
  const compareRes = compareNode ? rt.res[compareNode.id] : undefined;
  const compareItems =
    compareRes?.kind === "compare" ? compareRes.items : [];
  const failedProviderNodes = graph.nodes.filter(
    (n) => n.type === "provider" && rt.st[n.id] === "failed",
  );
  const finalPicked = compareNode ? picked(compareNode.id) : null;

  const filteredLibKeys = (Object.keys(NODE_TYPES_META) as WsNodeType[]).filter((k) =>
    `${NODE_TYPES_META[k].n}${NODE_TYPES_META[k].d}`
      .toLowerCase()
      .includes(libQuery.toLowerCase()),
  );

  return (
    <div className={`pw2-root ${noInsp ? "noinsp" : ""}`}>
      {/* HEADER */}
      <header className="pw2-header">
        <Link href="/app" className="brand" title="Back to Pactline Overview">
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#5a4be0"
            strokeWidth="2"
          >
            <circle cx="6" cy="12" r="3" />
            <circle cx="18" cy="6" r="3" />
            <circle cx="18" cy="18" r="3" />
            <path d="M9 11l6-4M9 13l6 4" />
          </svg>
          Pactline
        </Link>
        <div className="pw2-nav-links" aria-label="Workspace navigation">
          <Link href="/app" className="pw2-nav-link">
            Overview
          </Link>
          <Link href="/app/workspace" className="pw2-nav-link">
            Workflows
          </Link>
          <Link href="/app/settlement" className="pw2-nav-link">
            Settlement
          </Link>
        </div>
        <span className="sep">/</span>
        <input
          className="pw2-wfn"
          aria-label="Workflow name"
          value={graph.name}
          disabled={Boolean(viewing)}
          onChange={(e) => {
            if (viewing) return;
            const name = e.target.value;
            setGraph((prev) => ({ ...prev, name }));
            setDirty(true);
          }}
        />
        <span className={`sv ${svStatusClass}`}>
          <i />
          <span>{svStatusText}</span>
        </span>
        <span className="grow" />
        {mode === "demo" ? (
          <span
            className="chip"
            title="Demo data is generated locally. It is never a real provider response."
          >
            Demo data: responses are simulated
          </span>
        ) : null}
        <div className="seg" role="group" aria-label="Data source">
          <button
            type="button"
            className={mode === "demo" ? "on" : ""}
            title="Local demo data"
            onClick={() => switchMode("demo")}
          >
            Demo
          </button>
          <button
            type="button"
            className={mode === "live" ? "on" : ""}
            title="Run through the Pactline inference gateway"
            onClick={() => switchMode("live")}
          >
            Gateway
          </button>
        </div>
        <span className={`pill ${pillMeta.cls}`}>{pillMeta.text}</span>
        <div className="zg">
          <button
            type="button"
            title="Zoom out"
            aria-label="Zoom out"
            onClick={() => zoomCenter(1 / 1.2)}
          >
            −
          </button>
          <button
            type="button"
            title="Reset to 100%"
            onClick={() => {
              const r = cvRef.current?.getBoundingClientRect();
              if (r) zoomAt(1 / view.k, r.width / 2, r.height / 2);
            }}
          >
            {Math.round(view.k * 100)}%
          </button>
          <button
            type="button"
            title="Zoom in"
            aria-label="Zoom in"
            onClick={() => zoomCenter(1.2)}
          >
            +
          </button>
          <button type="button" title="Fit to screen" onClick={() => fit()}>
            Fit
          </button>
        </div>
        <button
          ref={openBtnRef}
          type="button"
          data-open-menu="1"
          onClick={toggleMenu}
        >
          Open ▾
        </button>
        <button type="button" title="Ctrl+S" onClick={saveWorkflow}>
          Save
        </button>
        <button
          type="button"
          className={`pri ${runState === "running" ? "stop" : ""}`}
          disabled={runState === "validating"}
          title="Ctrl+Enter"
          onClick={runWorkflow}
        >
          {runState === "running" ? "■ Stop" : "▶ Run"}
        </button>
      </header>

      {/* MOBILE TAB BAR (< 900px) */}
      <div className="pw2-mob-tabs" role="tablist" aria-label="Workspace panels">
        {(
          [
            ["canvas", "Canvas"],
            ["lib", "Nodes"],
            ["insp", "Inspector"],
            ["bp", `Console (${logs.length})`],
          ] as const
        ).map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={mobilePanel === k}
            className={mobilePanel === k ? "on" : ""}
            onClick={() => setMobilePanel(k)}
          >
            {lbl}
          </button>
        ))}
      </div>

      {/* LEFT LIBRARY SIDEBAR */}
      <aside className={`pw2-lib ${mobilePanel !== "lib" ? "pw2-mob-hide" : ""}`}>
        <div className="sh">
          <input
            type="search"
            placeholder="Search nodes"
            aria-label="Search nodes"
            value={libQuery}
            onChange={(e) => setLibQuery(e.target.value)}
          />
        </div>
        <div className="scroll">
          {filteredLibKeys.length ? (
            filteredLibKeys.map((k) => (
              <button
                key={k}
                type="button"
                className="li"
                draggable
                title="Drag onto the canvas, or click to add"
                onDragStart={(e) => e.dataTransfer.setData("text/plain", k)}
                onClick={() => {
                  const r = cvRef.current?.getBoundingClientRect();
                  const c = r
                    ? toWorld(r.left + r.width / 2, r.top + r.height / 2)
                    : { x: 420, y: 200 };
                  const off = (spawnRef.current++ % 6) * 28;
                  addNode(k, c.x - NODE_W / 2 + off, c.y - NODE_H / 2 + off, true);
                }}
              >
                <span className={`ni t-${k}`}>
                  <NodeIcon kind={k} />
                </span>
                <span>
                  <b>{NODE_TYPES_META[k].n}</b>
                  <small>{NODE_TYPES_META[k].d}</small>
                </span>
              </button>
            ))
          ) : (
            <div className="empt">No nodes match “{libQuery}”.</div>
          )}
        </div>
        <div className="tip">
          <b>Connect nodes</b>
          <br />
          Drag from a dot to a highlighted node, or click a dot, then click a node. Selecting
          a node and adding the next one connects them for you.
        </div>
      </aside>

      {/* CENTER CANVAS & CONSOLE */}
      <main
        className={`pw2-mid ${
          mobilePanel !== "canvas" && mobilePanel !== "bp" ? "pw2-mob-hide" : ""
        }`}
      >
        <div
          ref={cvRef}
          className={`pw2-cv ${dragState?.k === "pan" ? "pan" : ""} ${
            activeConn ? "connecting" : ""
          } ${mobilePanel !== "canvas" ? "pw2-mob-hide" : ""}`}
          style={{
            backgroundSize: `${24 * view.k}px ${24 * view.k}px`,
            backgroundPosition: `${view.x}px ${view.y}px`,
          }}
          onPointerDown={handleCanvasPointerDown}
          onWheel={handleWheel}
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
        >
          <div
            className="pw2-world"
            style={{
              transform: `translate(${view.x}px,${view.y}px) scale(${view.k})`,
            }}
          >
            <svg className="pw2-eg">
              <defs>
                <marker
                  id="pw2-ar"
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="7"
                  markerHeight="7"
                  orient="auto-start-reverse"
                >
                  <path d="M0 1l8 4-8 4z" fill="#aab1c0" />
                </marker>
              </defs>
              <g>
                {graph.edges.map((e) => {
                  const a = nodeMap.get(e.source);
                  const b = nodeMap.get(e.target);
                  if (!a || !b) return null;
                  const p = edgePt(a, true);
                  const q = edgePt(b, false);
                  const path = bezierPath(p, { x: q.x - 4, y: q.y });
                  const sa = rt.st[e.source];
                  const sb = stOf(b);
                  let cls = "";
                  if (sa === "failed") cls = "err";
                  else if (sa === "ok" && sb === "running") cls = "flow";
                  else if (sa === "ok") cls = "done";
                  const isEdgeSel = sel?.k === "e" && sel.id === e.id;

                  return (
                    <g key={e.id}>
                      <path
                        className={`e ${cls} ${isEdgeSel ? "sel" : ""}`}
                        d={path}
                        markerEnd="url(#pw2-ar)"
                      />
                      <path className="eh" data-edge-hit={e.id} d={path} />
                      {isEdgeSel && !isLocked ? (
                        <g
                          className="ex"
                          data-del-edge={e.id}
                          transform={`translate(${(p.x + q.x) / 2} ${(p.y + q.y) / 2})`}
                        >
                          <title>Delete connection</title>
                          <circle r="11" />
                          <path d="M-3.5-3.5l7 7m0-7l-7 7" />
                        </g>
                      ) : null}
                    </g>
                  );
                })}
                {tmpEdgePath ? <path className="e tmp" d={tmpEdgePath} /> : null}
              </g>
            </svg>

            <div>
              {graph.nodes.map((n) => {
                const s = stOf(n);
                const valIssues = validateNode(n);
                const warnKind = valIssues.some((x) => x.l === "error")
                  ? "error"
                  : valIssues.length
                    ? "warn"
                    : "";
                const isSelected = sel?.k === "n" && sel.id === n.id;
                const isValidTarget = activeConn ? targetsOfPending.has(n.id) : false;
                const isInvalidTarget = Boolean(
                  activeConn && !isValidTarget && activeConn.from !== n.id,
                );

                return (
                  <div
                    key={n.id}
                    data-id={n.id}
                    tabIndex={0}
                    aria-label={`${NODE_TYPES_META[n.type].n} node, ${s}`}
                    style={{ left: n.x, top: n.y }}
                    className={`node t-${n.type} ${s} ${isSelected ? "sel" : ""} ${
                      isValidTarget ? "ok-t" : ""
                    } ${isInvalidTarget ? "no-t" : ""}`}
                  >
                    {n.type !== "input" ? (
                      <i className="h h-in" title="Input: drag or click to connect" />
                    ) : null}
                    <div className="nh">
                      <span className={`ni t-${n.type}`}>
                        <NodeIcon kind={n.type} />
                      </span>
                      <b>{dname(n)}</b>
                      {warnKind && !runId ? (
                        <span
                          className={`vw ${warnKind}`}
                          title={valIssues.map((x) => x.m).join("\n")}
                        >
                          !
                        </span>
                      ) : null}
                      <span className="dot" title={`Status: ${s}`} />
                    </div>
                    <div className="ns">{subtitleLabel(n)}</div>
                    <div className="nm">{metricLabel(n)}</div>
                    {n.type !== "output" ? (
                      <i className="h h-out" title="Output: drag or click to connect" />
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>

          {viewing ? (
            <div className="pw2-vbar">
              <span>Viewing run from {new Date(viewing.at).toLocaleString()}</span>
              <button type="button" onClick={exitView}>
                Return to editing
              </button>
            </div>
          ) : null}

          <button
            type="button"
            className="sm pw2-binsp"
            title="Show or hide the inspector"
            onClick={() => setNoInsp((v) => !v)}
          >
            {noInsp ? "Inspector «" : "Inspector »"}
          </button>

          {pendingConn ? (
            <div className="pw2-banner">
              Click a highlighted node to connect · Esc to cancel
            </div>
          ) : null}

          {!graph.nodes.length ? (
            <div className="pw2-empty">
              <div>
                <p>
                  <b style={{ color: "var(--tx)" }}>This canvas is empty</b>
                </p>
                <p>Drag a node from the library, or start from the working example.</p>
                <button
                  type="button"
                  className="pri"
                  onClick={() => loadGraph(buildExampleGraph(CAT, mode))}
                >
                  Load the example workflow
                </button>
              </div>
            </div>
          ) : null}

          <div className="pw2-hint">
            Scroll to zoom · Drag the background to pan · Del removes the selection
          </div>
        </div>

        {/* BOTTOM EXECUTION PANEL */}
        <section
          className={`pw2-bp ${bpMin ? "min" : ""} ${bpTall ? "tall" : ""} ${
            mobilePanel !== "bp" ? "pw2-mob-hide" : "pw2-mob-full"
          }`}
        >
          <div className="bh">
            {(
              [
                ["logs", "Logs"],
                ["res", "Results"],
                ["hist", "History"],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                className={`tab ${bottomTab === k ? "on" : ""}`}
                onClick={() => {
                  setBottomTab(k);
                  setBpMin(false);
                }}
              >
                {lbl}
              </button>
            ))}
            <span className="grow" />
            <span className="stat">
              Wall time <b>{tot.ms ? fmtSecs(tot.ms) : "–"}</b>
            </span>
            <span className="stat">
              Tokens <b>{tot.tok ? tot.tok.toLocaleString() : "–"}</b>
            </span>
            <span className="stat">
              Cost <b>{tot.cost ? fmtMoney(tot.cost) : "–"}</b>
            </span>
            <button
              type="button"
              className="sm"
              title="Clear logs and results from the screen"
              onClick={() => {
                if (ctlRef.current) {
                  toast("Wait for the run to finish");
                  return;
                }
                if (viewing) {
                  exitView();
                  return;
                }
                logsRef.current = [];
                setLogs([]);
                const nextRt = freshRuntime();
                rtRef.current = nextRt;
                setRt(nextRt);
                setRunId(null);
                setTot({ ms: 0, tok: 0, cost: 0 });
                setRunState("idle");
                setPillNote("");
                toast("Cleared from screen. Saved history is kept");
              }}
            >
              Clear
            </button>
            <button
              type="button"
              className="sm"
              title="Make the panel taller"
              aria-label="Expand panel"
              onClick={() => {
                setBpMin(false);
                setBpTall((v) => !v);
              }}
            >
              ⤢
            </button>
            <button
              type="button"
              className="sm"
              title="Collapse or expand"
              aria-label="Toggle panel"
              onClick={() => setBpMin((v) => !v)}
            >
              {bpMin ? "▴" : "▾"}
            </button>
          </div>

          {!bpMin ? (
            <>
              {/* Logs tab */}
              {bottomTab === "logs" ? (
                <div className="bb">
                  {logs.length ? (
                    logs.map((o, idx) => {
                      const d = new Date(o.t);
                      const ts = `${d.toTimeString().slice(0, 8)}.${String(
                        d.getMilliseconds(),
                      ).padStart(3, "0")}`;
                      return (
                        <div key={`${o.t}-${idx}`} className={`ln ${o.l}`}>
                          <span className="t">{ts}</span>
                          <span className="n">{o.n}</span>
                          <span className="m">{o.m}</span>
                        </div>
                      );
                    })
                  ) : (
                    <div className="empt">
                      Logs appear here when you run the workflow.
                    </div>
                  )}
                </div>
              ) : null}

              {/* Results tab */}
              {bottomTab === "res" ? (
                <div className="bb">
                  {!compareRes && !failedProviderNodes.length ? (
                    <div className="empt">
                      Run the workflow to see each provider’s response, latency, tokens and cost
                      side by side. Then choose one for Output.
                    </div>
                  ) : (
                    <>
                      {finalPicked ? (
                        <div style={{ marginBottom: 12 }}>
                          {renderOutputCard(finalPicked)}
                        </div>
                      ) : compareRes ? (
                        <div
                          className="note"
                          style={{ background: "var(--ams)", color: "var(--am)" }}
                        >
                          {viewing
                            ? "No response was chosen in this run."
                            : "Choose the response that should reach Output."}
                        </div>
                      ) : null}

                      {compareItems.length > 1 ? (
                        <div className="note">
                          Answers share{" "}
                          <b>
                            {jaccardSimilarity(
                              compareItems[0]!.text,
                              compareItems[1]!.text,
                            )}
                            %
                          </b>{" "}
                          of their words
                          {compareItems.length > 2 ? " (first two)" : ""}. Highlighted words
                          appear in only one answer. This measures similarity, not quality.
                        </div>
                      ) : null}

                      <div className="rg2">
                        {compareItems.map((x) =>
                          renderResponseCard(compareNode?.id ?? null, x, compareItems),
                        )}
                        {failedProviderNodes.map((fn) => renderFailCard(fn))}
                      </div>
                    </>
                  )}
                </div>
              ) : null}

              {/* History tab */}
              {bottomTab === "hist" ? (
                <div className="bb">
                  {historyRuns.length ? (
                    historyRuns.map((x) => {
                      const pickedId = Object.values(x.rt.pick || {})[0];
                      const pickedRes = pickedId ? x.rt.res[pickedId] : undefined;
                      const pickedLabel =
                        pickedRes?.kind === "response" ? pickedRes.label : null;
                      return (
                        <div
                          key={x.id}
                          className={`hist ${x.id === runId ? "cur" : ""}`}
                        >
                          <b>{new Date(x.at).toLocaleString()}</b>
                          <span className={`tag ${x.mode === "demo" ? "am" : "g"}`}>
                            {x.mode === "demo" ? "Demo data" : "Live"}
                          </span>
                          <span>{x.state}</span>
                          <span>
                            {fmtSecs(x.ms)} · {x.tok} tok · {fmtMoney(x.cost)}
                          </span>
                          <span>
                            {pickedLabel ? `Chose ${pickedLabel}` : "No selection"}
                          </span>
                          <span className="grow" />
                          <span style={{ fontFamily: "var(--mono)" }}>{x.id}</span>
                          <button
                            type="button"
                            className="sm"
                            onClick={() => restoreRun(x.id)}
                          >
                            Open run
                          </button>
                          <Link
                            href={`/app/workspace/${encodeURIComponent(
                              graph.id,
                            )}/runs/${encodeURIComponent(x.id)}`}
                            className="sm"
                            style={{
                              border: "1px solid var(--bd2)",
                              borderRadius: 7,
                              padding: "3px 9px",
                              fontSize: 12,
                              textDecoration: "none",
                            }}
                          >
                            Inspect ↗
                          </Link>
                        </div>
                      );
                    })
                  ) : (
                    <div className="empt">
                      Every run is saved here with its execution ID, responses, metrics,
                      errors and chosen output.
                    </div>
                  )}
                </div>
              ) : null}
            </>
          ) : null}
        </section>
      </main>

      {/* RIGHT INSPECTOR */}
      <aside className={`pw2-insp ${mobilePanel !== "insp" ? "pw2-mob-hide" : ""}`}>
        {selectedEdge ? (
          <>
            <div className="ih">
              <div>
                <b>Connection</b>
                <small>
                  {nodeMap.get(selectedEdge.source)
                    ? dname(nodeMap.get(selectedEdge.source)!)
                    : selectedEdge.source}{" "}
                  →{" "}
                  {nodeMap.get(selectedEdge.target)
                    ? dname(nodeMap.get(selectedEdge.target)!)
                    : selectedEdge.target}
                </small>
              </div>
            </div>
            <div className="scroll">
              <div className="note">
                This line passes data from one node to the next.
              </div>
            </div>
            <div className="acts">
              <button
                type="button"
                className="dng"
                disabled={isLocked}
                onClick={deleteSelection}
              >
                Delete connection
              </button>
            </div>
          </>
        ) : !selectedNode ? (
          <>
            <div className="ih">
              <div>
                <b>Workflow</b>
                <small>Select a node to edit it</small>
              </div>
            </div>
            <div className="scroll">
              <div className="note">
                <b style={{ color: "var(--tx)" }}>Build in four steps</b>
                <br />
                1. Write your prompt in Input.
                <br />
                2. Pick models in Provider nodes.
                <br />
                3. Run, then compare answers.
                <br />
                4. Choose one: it reaches Output.
              </div>
              <h4>Checks before you run</h4>
              <ul className="vl">
                {(() => {
                  const errs = validateGraph();
                  if (!errs.length) {
                    return <li className="good">Ready to run.</li>;
                  }
                  return errs.map((x, idx) => (
                    <li key={idx} className="error">
                      {x.m}
                    </li>
                  ));
                })()}
              </ul>
            </div>
          </>
        ) : (
          <>
            <div className="ih">
              <span className={`ni t-${selectedNode.type}`}>
                <NodeIcon kind={selectedNode.type} />
              </span>
              <div>
                <b>{NODE_TYPES_META[selectedNode.type].n}</b>
                <small>{NODE_TYPES_META[selectedNode.type].d}</small>
              </div>
            </div>
            <div className="scroll">
              <div className="f">
                <label>Name</label>
                <input
                  type="text"
                  disabled={isLocked}
                  value={selectedNode.cfg.label}
                  placeholder={dname({
                    ...selectedNode,
                    cfg: { ...selectedNode.cfg, label: "" },
                  })}
                  onChange={(e) => updateSelectedNodeCfg("label", e.target.value)}
                />
              </div>

              {selectedNode.type === "input" ? (
                <>
                  <div className="f">
                    <label>Prompt</label>
                    <textarea
                      disabled={isLocked}
                      value={selectedNode.cfg.prompt}
                      placeholder="What should the model do?"
                      onChange={(e) => updateSelectedNodeCfg("prompt", e.target.value)}
                    />
                  </div>
                  <div className="f">
                    <label>System instructions (optional)</label>
                    <textarea
                      className="s"
                      disabled={isLocked}
                      value={selectedNode.cfg.system}
                      placeholder="e.g. You are a concise assistant."
                      onChange={(e) => updateSelectedNodeCfg("system", e.target.value)}
                    />
                  </div>
                </>
              ) : null}

              {selectedNode.type === "provider" ? (
                <>
                  <div className="f">
                    <label>Provider</label>
                    <select
                      disabled={isLocked}
                      value={selectedNode.cfg.provider}
                      onChange={(e) => updateSelectedNodeCfg("provider", e.target.value)}
                    >
                      {selectedNode.cfg.provider && !CAT[selectedNode.cfg.provider] ? (
                        <option value={selectedNode.cfg.provider}>
                          {selectedNode.cfg.provider} (unavailable)
                        </option>
                      ) : null}
                      {Object.entries(CAT).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v.n}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="f">
                    <label>Model</label>
                    <select
                      disabled={isLocked}
                      value={selectedNode.cfg.model}
                      onChange={(e) => updateSelectedNodeCfg("model", e.target.value)}
                    >
                      {selectedNode.cfg.model &&
                      !CAT[selectedNode.cfg.provider]?.m[selectedNode.cfg.model] ? (
                        <option value={selectedNode.cfg.model}>
                          {selectedNode.cfg.model} (unavailable)
                        </option>
                      ) : null}
                      {Object.entries(CAT[selectedNode.cfg.provider]?.m || {}).map(
                        ([mId, meta]) => (
                          <option key={mId} value={mId}>
                            {mId}
                            {mode === "live" && !meta.configured ? " (key required)" : ""}
                          </option>
                        ),
                      )}
                    </select>
                  </div>

                  <div className="f">
                    <div className="r2">
                      <div>
                        <label>Temperature</label>
                        <input
                          type="number"
                          disabled={isLocked}
                          value={selectedNode.cfg.temperature}
                          min={0}
                          max={2}
                          step={0.1}
                          onChange={(e) =>
                            updateSelectedNodeCfg(
                              "temperature",
                              parseFloat(e.target.value) || 0,
                            )
                          }
                        />
                      </div>
                      <div>
                        <label>Max output tokens</label>
                        <input
                          type="number"
                          disabled={isLocked}
                          value={selectedNode.cfg.maxTokens}
                          min={16}
                          max={8192}
                          step={16}
                          onChange={(e) =>
                            updateSelectedNodeCfg(
                              "maxTokens",
                              parseFloat(e.target.value) || 16,
                            )
                          }
                        />
                      </div>
                    </div>
                  </div>

                  {mode === "demo" ? (
                    <div className="f">
                      <label>Demo only: simulate an error</label>
                      <select
                        disabled={isLocked}
                        value={selectedNode.cfg.demoFail}
                        onChange={(e) =>
                          updateSelectedNodeCfg("demoFail", e.target.value)
                        }
                      >
                        <option value="">None</option>
                        <option value="rate_limit">Rate limit</option>
                        <option value="timeout">Timeout</option>
                        <option value="api_error">Provider error</option>
                      </select>
                      <div className="hintx">
                        Lets you see how failures look. Not available with the gateway.
                      </div>
                    </div>
                  ) : null}
                </>
              ) : null}

              {selectedNode.type === "compare" ? (
                rt.st[selectedNode.id] === "ok" &&
                rt.res[selectedNode.id]?.kind === "compare" ? (
                  <>
                    <h4>
                      {viewing ? "Responses" : "Choose which response reaches Output"}
                    </h4>
                    {(() => {
                      const items = (rt.res[selectedNode.id] as CompareResultItem).items;
                      const fails = insOf(selectedNode.id)
                        .map((e) => nodeMap.get(e.source))
                        .filter(
                          (pn): pn is WsNode =>
                            Boolean(pn && rt.st[pn.id] === "failed"),
                        );
                      return (
                        <>
                          {items.length > 1 ? (
                            <div className="note">
                              Answers share{" "}
                              <b>
                                {jaccardSimilarity(items[0]!.text, items[1]!.text)}%
                              </b>{" "}
                              of their words
                              {items.length > 2 ? " (first two)" : ""}. Highlighted words
                              appear in only one answer. This measures similarity, not quality.
                            </div>
                          ) : null}
                          {items.map((x) => (
                            <div key={x.nodeId} style={{ marginBottom: 10 }}>
                              {renderResponseCard(selectedNode.id, x, items)}
                            </div>
                          ))}
                          {fails.map((fn) => (
                            <div key={fn.id} style={{ marginBottom: 10 }}>
                              {renderFailCard(fn)}
                            </div>
                          ))}
                          <div style={{ marginTop: 10 }}>
                            <button
                              type="button"
                              className="sm"
                              onClick={() => {
                                setBottomTab("res");
                                setBpMin(false);
                                setMobilePanel("bp");
                              }}
                            >
                              Open side by side
                            </button>
                          </div>
                        </>
                      );
                    })()}
                  </>
                ) : (
                  <div className="note">
                    Collects answers from every connected Provider and shows them side by side
                    with latency, tokens and cost. You choose which one reaches Output. Nothing
                    is scored automatically.
                    <br />
                    <br />
                    Connected:{" "}
                    <b>
                      {insOf(selectedNode.id).length
                        ? insOf(selectedNode.id)
                            .map((e) => nodeMap.get(e.source))
                            .filter((x): x is WsNode => Boolean(x))
                            .map(dname)
                            .join(", ")
                        : "none yet"}
                    </b>
                  </div>
                )
              ) : null}

              {selectedNode.type === "output" ? (
                stOf(selectedNode) === "ok" ? (
                  (() => {
                    const cmpId = insOf(selectedNode.id)[0]?.source;
                    const p = cmpId ? picked(cmpId) : null;
                    return p ? renderOutputCard(p) : null;
                  })()
                ) : stOf(selectedNode) === "waiting" ? (
                  <div
                    className="note"
                    style={{ background: "var(--ams)", color: "var(--am)" }}
                  >
                    Choose a response in Compare (or the Results tab) to send it here.
                  </div>
                ) : (
                  <div className="note">
                    Shows the response you choose in Compare, with its provider, model,
                    latency, tokens, cost and execution ID.
                  </div>
                )
              ) : null}

              <h4>Checks</h4>
              <ul className="vl">
                {(() => {
                  const v = validateNode(selectedNode);
                  if (!v.length) {
                    return <li className="good">Configuration looks good.</li>;
                  }
                  return v.map((x, idx) => (
                    <li key={idx} className={x.l}>
                      {x.m}
                    </li>
                  ));
                })()}
              </ul>

              {selectedNode.type === "provider" &&
              stOf(selectedNode) === "ok" &&
              rt.res[selectedNode.id]?.kind === "response" ? (
                <>
                  <h4>Last response</h4>
                  {renderResponseCard(
                    null,
                    rt.res[selectedNode.id] as ProviderResponseItem,
                    [rt.res[selectedNode.id] as ProviderResponseItem],
                  )}
                </>
              ) : null}

              {stOf(selectedNode) === "failed" ? (
                <div
                  className="note"
                  style={{ color: "var(--er)", background: "var(--ers)" }}
                >
                  {errMsg(selectedNode.id)}
                </div>
              ) : null}
            </div>
            <div className="acts">
              <button
                type="button"
                disabled={isLocked}
                onClick={disconnectSelected}
              >
                Disconnect
              </button>
              <button
                type="button"
                className="dng"
                disabled={isLocked}
                onClick={deleteSelection}
              >
                Delete node
              </button>
            </div>
          </>
        )}
      </aside>

      {/* OPEN WORKFLOW MENU */}
      {menuOpen ? (
        <div
          className="pw2-menu"
          style={{ top: menuPos.top, left: menuPos.left }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="mi"
            onClick={() => {
              if (ctlRef.current) return toast("Stop the run first");
              loadGraph({
                id: uid("wf"),
                name: "Untitled workflow",
                version: 1,
                nodes: [],
                edges: [],
              });
              setMenuOpen(false);
            }}
          >
            New blank workflow
          </button>
          <button
            type="button"
            className="mi"
            onClick={() => {
              if (ctlRef.current) return toast("Stop the run first");
              loadGraph(buildExampleGraph(CAT, mode));
              setMenuOpen(false);
            }}
          >
            <span>Smart Inference Route</span>
            <small>default</small>
          </button>
          <hr />
          {savedList.length ? (
            savedList.map((w) => (
              <button
                key={w.id}
                type="button"
                className="mi"
                onClick={async () => {
                  if (ctlRef.current) return toast("Stop the run first");
                  try {
                    const res = await fetch(
                      `/api/workflows/${encodeURIComponent(w.id)}`,
                    );
                    if (res.ok) {
                      const body = (await res.json()) as {
                        workflow?: WorkflowDefinition;
                      };
                      if (body.workflow) {
                        wfMetaMapRef.current[body.workflow.id] = body.workflow;
                        loadGraph(workflowDefToWsGraph(body.workflow), true);
                        if (
                          typeof window !== "undefined" &&
                          window.location.pathname.startsWith("/app/workspace/")
                        ) {
                          window.history.replaceState(
                            null,
                            "",
                            `/app/workspace/${encodeURIComponent(body.workflow.id)}`,
                          );
                        }
                        setMenuOpen(false);
                        return;
                      }
                    }
                  } catch {
                    // Fallback to cached metadata
                  }
                  const cached = wfMetaMapRef.current[w.id];
                  if (cached) {
                    loadGraph(workflowDefToWsGraph(cached), true);
                    if (
                      typeof window !== "undefined" &&
                      window.location.pathname.startsWith("/app/workspace/")
                    ) {
                      window.history.replaceState(
                        null,
                        "",
                        `/app/workspace/${encodeURIComponent(cached.id)}`,
                      );
                    }
                  }
                  setMenuOpen(false);
                }}
              >
                <span>
                  {w.name}
                  <br />
                  <small>Saved {new Date(w.updated).toLocaleString()}</small>
                </span>
                <span
                  title={w.isPreset ? "Reset preset" : "Delete saved workflow"}
                  style={{ padding: "2px 6px" }}
                  onClick={async (ev) => {
                    ev.stopPropagation();
                    try {
                      const res = await fetch(
                        `/api/workflows/${encodeURIComponent(w.id)}`,
                        { method: "DELETE" },
                      );
                      const data = (await res.json()) as {
                        deleted?: boolean;
                        reset?: boolean;
                        workflow?: WorkflowDefinition;
                      };
                      if (data.reset && data.workflow) {
                        wfMetaMapRef.current[w.id] = data.workflow;
                        toast("Reset default workflow");
                        if (graph.id === w.id) {
                          loadGraph(workflowDefToWsGraph(data.workflow), true);
                        }
                      } else if (data.deleted) {
                        setSavedList((prev) => prev.filter((x) => x.id !== w.id));
                        toast("Deleted saved workflow");
                      }
                    } catch {
                      toast("Failed to delete workflow");
                    }
                  }}
                >
                  ✕
                </span>
              </button>
            ))
          ) : (
            <div className="empt" style={{ padding: "6px 9px" }}>
              No saved workflows yet. Press Save.
            </div>
          )}
        </div>
      ) : null}

      {/* TOAST */}
      <div className={`pw2-toast ${toastMsg ? "on" : ""}`} role="status">
        {toastMsg || ""}
      </div>
    </div>
  );
}
