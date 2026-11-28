"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PactlineConsole } from "@/components/pactline-console";
import { LatticeCanvas } from "./lattice-canvas";
import "./landing.css";

const BAYER_4X4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

function hexToRgb(h: string): [number, number, number] {
  return [
    parseInt(h.slice(1, 3), 16),
    parseInt(h.slice(3, 5), 16),
    parseInt(h.slice(5, 7), 16),
  ];
}

function drawDither(
  canvas: HTMLCanvasElement,
  cell: number,
  field: (u: number, v: number, x: number, y: number) => number,
  c1: string,
  c2?: string,
) {
  const cw = canvas.clientWidth || 300;
  const ch = canvas.clientHeight || 200;
  const W = Math.max(8, Math.ceil(cw / cell));
  const H = Math.max(8, Math.ceil(ch / cell));
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const img = ctx.createImageData(W, H);
  const d = img.data;
  const a = hexToRgb(c1);
  const b = hexToRgb(c2 || c1);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const v = field(x / W, y / H, x, y);
      const t = (BAYER_4X4[(y & 3) * 4 + (x & 3)]! + 0.5) / 16;
      const i = (y * W + x) * 4;
      if (v > t) {
        const m = y / H;
        d[i] = Math.round(a[0] + (b[0] - a[0]) * m);
        d[i + 1] = Math.round(a[1] + (b[1] - a[1]) * m);
        d[i + 2] = Math.round(a[2] + (b[2] - a[2]) * m);
        d[i + 3] = 255;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
}

interface SampleProvider {
  id: string;
  name: string;
  cat: string;
  score: number;
  grade: string;
  promise: number;
  obs: number;
  seed: number;
  dims: ReadonlyArray<readonly [string, number]>;
  dips: ReadonlyArray<readonly [number, number, "warn" | "bad"]>;
  inc: ReadonlyArray<readonly [string, string, string, "lo" | "md" | "hi", string]>;
  terms: ReadonlyArray<readonly [string, string, string]>;
  alts: ReadonlyArray<readonly [string, number, string, string, boolean?]>;
}

const SAMPLE_PROVIDERS: readonly SampleProvider[] = [
  {
    id: "m",
    name: "Meridian AI",
    cat: "Chat and reasoning",
    score: 83,
    grade: "B+",
    promise: 99.95,
    obs: 99.93,
    seed: 11,
    dims: [
      ["Reliability", 86],
      ["Speed", 88],
      ["Consistency", 74],
      ["Value", 83],
    ],
    dips: [
      [19, 99.4, "warn"],
      [52, 98.9, "bad"],
      [71, 99.6, "warn"],
    ],
    inc: [
      ["meridian-pro", "Reasoning, long context", "Sample $3.00 / 1M tokens", "lo", "Sample listing"],
      ["meridian-fast", "Low-latency chat", "Sample $0.80 / 1M tokens", "lo", "Sample listing"],
    ],
    terms: [
      ["Context window", "128K tokens", "Matches published docs"],
      ["Streaming", "Supported", "Matches published docs"],
      ["Tool calling", "Supported", "Matches published docs"],
    ],
    alts: [
      ["Meridian AI", 83, "99.93%", "410 ms", true],
      ["Lumen Models", 78, "99.88%", "520 ms"],
      ["Aster Inference", 74, "99.81%", "610 ms"],
    ],
  },
  {
    id: "h",
    name: "Helix Open Models",
    cat: "Open-weight models",
    score: 91,
    grade: "A-",
    promise: 99.99,
    obs: 99.98,
    seed: 23,
    dims: [
      ["Reliability", 94],
      ["Speed", 92],
      ["Consistency", 88],
      ["Value", 90],
    ],
    dips: [[33, 99.7, "warn"]],
    inc: [
      ["helix-70b", "General purpose", "Sample $0.90 / 1M tokens", "lo", "Sample listing"],
      ["helix-8b", "Fast and compact", "Sample $0.20 / 1M tokens", "lo", "Sample listing"],
    ],
    terms: [
      ["Context window", "64K tokens", "Matches published docs"],
      ["Streaming", "Supported", "Matches published docs"],
      ["Fine-tuned variants", "Listed", "Matches published docs"],
    ],
    alts: [
      ["Helix Open Models", 91, "99.98%", "280 ms", true],
      ["Stratus Models", 85, "99.95%", "340 ms"],
      ["Cobalt Inference", 79, "99.90%", "450 ms"],
    ],
  },
  {
    id: "p",
    name: "Northwind Inference",
    cat: "Multimodal",
    score: 64,
    grade: "C+",
    promise: 99.95,
    obs: 99.71,
    seed: 37,
    dims: [
      ["Reliability", 58],
      ["Speed", 71],
      ["Consistency", 49],
      ["Value", 62],
    ],
    dips: [
      [8, 99.1, "warn"],
      [24, 97.9, "bad"],
      [41, 99.3, "warn"],
      [63, 98.4, "bad"],
      [80, 99.2, "warn"],
    ],
    inc: [
      ["northwind-vision", "Image and text", "Sample $2.40 / 1M tokens", "md", "Sample listing"],
      ["northwind-chat", "Chat", "Sample $1.10 / 1M tokens", "md", "Sample listing"],
    ],
    terms: [
      ["Context window", "32K tokens", "Matches published docs"],
      ["Image input", "Supported", "Matches published docs"],
      ["Rate limits", "Strict", "Below stated level"],
    ],
    alts: [
      ["Northwind Inference", 64, "99.71%", "780 ms", true],
      ["Ledger Models", 81, "99.94%", "360 ms"],
      ["Corevia AI", 76, "99.89%", "430 ms"],
    ],
  },
];

function buildUptimeSeries(p: SampleProvider) {
  let seed = p.seed;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  const out: Array<{ v: number; k: "ok" | "warn" | "bad" }> = [];
  for (let i = 0; i < 90; i++) {
    let v = p.promise + (rng() - 0.06) * (100 - p.promise);
    if (v > 100) v = 100 - rng() * 0.004;
    out.push({ v, k: "ok" });
  }
  p.dips.forEach(([idx, val, kind]) => {
    out[idx] = { v: val, k: kind };
  });
  out.forEach((o) => {
    if (o.k === "ok" && o.v < p.promise) o.k = "warn";
  });
  return out;
}

function colorForDim(v: number) {
  return v >= 80 ? "var(--ok)" : v >= 60 ? "var(--warn)" : "var(--bad)";
}

function randomBase58Sig(short = false) {
  const alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  let s = "";
  for (let i = 0; i < 44; i++) {
    s += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return short ? `${s.slice(0, 5)}...${s.slice(-5)}` : `${s.slice(0, 6)}...${s.slice(-6)}`;
}

const TOUR_STEPS = ["Discover", "Evaluate", "Execute", "Settle"] as const;
const TOUR_QUERIES = [
  "Chat models, low latency",
  "Meridian AI performance",
  "Send a request",
  "Usage and settlement",
] as const;
const TOUR_DURATIONS = [7800, 6200, 8200, 8600] as const;

const SIM_STEPS_DEF = [
  ["Provider chosen", "Meridian AI selected from the catalog"],
  ["Requests routed", "Sent through the unified gateway"],
  ["Responses returned", "Usage recorded for every request"],
  ["Cost calculated", "Requests multiplied by the sample rate"],
  ["Settlement", "Paid in USDC on Solana (simulated)"],
] as const;

const HOW_STEPS = [
  {
    k: "01",
    title: "Choose your provider",
    body: "Compare available AI providers and select the service that fits your needs.",
    nodes: [0, 1],
  },
  {
    k: "02",
    title: "Run your request",
    body: "Send your prompt through Pactline's unified inference gateway.",
    nodes: [2, 3],
  },
  {
    k: "03",
    title: "Pay transparently",
    body: "Review your usage and settle payments using USDC on Solana.",
    nodes: [3, 4],
  },
] as const;

const FAQ_ITEMS = [
  {
    q: "What is Pactline?",
    a: "Pactline is where developers discover, compare, access and pay AI inference providers with greater transparency. You compare providers, send requests through one gateway, and settle usage in USDC on Solana.",
  },
  {
    q: "Where does performance data come from?",
    a: "The providers and figures in the landing overview are fictional samples. Pactline's live console and visual workspace measure real provider availability, latency, token usage and catalog cost directly from connected gateways.",
  },
  {
    q: "Do I need to know blockchain?",
    a: "No. Solana works in the background as the settlement layer. You review your usage and pay in USDC.",
  },
  {
    q: "Why USDC on Solana?",
    a: "USDC is a stable unit that both sides can price against, and Solana settles quickly at low cost. It lets usage and payment conditions be connected in one place.",
  },
  {
    q: "Is Pactline insurance?",
    a: "No. Pactline is a marketplace and settlement layer. It is designed to support measurable service conditions, execution evidence and conditional settlement. Features such as automatic compensation or independent verification are described only once they are operational.",
  },
  {
    q: "Which providers can I use?",
    a: "The live Pactline gateway and visual workspace connect Pollinations (keyless), OpenAI, and Groq today, alongside MCP tooling and custom workflow routing.",
  },
] as const;

export function LandingPage() {
  const [glFallback, setGlFallback] = useState(false);
  const [mobMenuOpen, setMobMenuOpen] = useState(false);

  // Hero scroll tilt & reduced motion
  const winRef = useRef<HTMLDivElement | null>(null);
  const winWrapRef = useRef<HTMLDivElement | null>(null);
  const outBgRef = useRef<HTMLCanvasElement | null>(null);
  const wordmarkRef = useRef<HTMLCanvasElement | null>(null);

  // Interactive product window state
  const [tourIdx, setTourIdx] = useState(0);
  const [tourCycle, setTourCycle] = useState(0);
  const [tourPaused, setTourPaused] = useState(false);
  const [searchTyped, setSearchTyped] = useState<string>(TOUR_QUERIES[0]);

  // Step 0 state
  const [tourRowHl, setTourRowHl] = useState(false);
  const [tourRecoIn, setTourRecoIn] = useState(false);

  // Step 1 state
  const [feedStep, setFeedStep] = useState(0);
  const [evalDone, setEvalDone] = useState(false);
  const [evalNum, setEvalNum] = useState(0);
  const [flagsShown, setFlagsShown] = useState(0);

  // Step 2 state
  const [formValues, setFormValues] = useState(["", "", "", ""]);
  const [activeField, setActiveField] = useState(-1);
  const [fundPress, setFundPress] = useState(false);
  const [tlStep, setTlStep] = useState(0);

  // Step 3 state
  const [payoutReady, setPayoutReady] = useState(false);
  const [payoutTx, setPayoutTx] = useState("");

  // Provider explorer state
  const [provIdx, setProvIdx] = useState(2);
  const [dimsGrown, setDimsGrown] = useState(true);

  // Settlement simulator state
  const [reqCount, setReqCount] = useState(200);
  const [simRunning, setSimRunning] = useState(false);
  const [simStatus, setSimStatus] = useState<{ label: string; cls: "" | "run" | "ok" }>({
    label: "Ready",
    cls: "",
  });
  const [simLitDays, setSimLitDays] = useState(0);
  const [simShownReqs, setSimShownReqs] = useState(0);
  const [simStepsDone, setSimStepsDone] = useState(1);
  const [simMeta, setSimMeta] = useState<string[]>([]);
  const [simPaid, setSimPaid] = useState<{ amount: string; tx: string } | null>(null);
  const simTimersRef = useRef<number[]>([]);

  // Accordions
  const [howOpen, setHowOpen] = useState(0);
  const [faqOpen, setFaqOpen] = useState(-1);

  const selectTour = useCallback((idx: number) => {
    setTourPaused(false);
    setTourIdx(idx);
    setTourCycle((c) => c + 1);
  }, []);

  // Scroll tilt for the product preview window
  useEffect(() => {
    const reduce =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const tilt = () => {
      const w = winRef.current;
      if (!w) return;
      const p = Math.min(1, Math.max(0, window.scrollY / 420));
      const rx = reduce ? 0 : (6 * (1 - p)).toFixed(2);
      const sc = (0.965 + 0.035 * p).toFixed(3);
      w.style.transform = `perspective(1800px) rotateX(${rx}deg) scale(${sc})`;
    };
    tilt();
    window.addEventListener("scroll", tilt, { passive: true });
    return () => window.removeEventListener("scroll", tilt);
  }, []);

  // Product window timeline per slide
  useEffect(() => {
    const reduce =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const timers: number[] = [];
    let rafId = 0;

    // Reset slide-specific flags cleanly
    setTourRowHl(false);
    setTourRecoIn(false);
    setFeedStep(0);
    setEvalDone(false);
    setEvalNum(0);
    setFlagsShown(0);
    setFormValues(["", "", "", ""]);
    setActiveField(-1);
    setFundPress(false);
    setTlStep(0);
    setPayoutReady(false);
    setPayoutTx("");

    const later = (fn: () => void, ms: number) => {
      if (reduce) {
        fn();
        return;
      }
      const id = window.setTimeout(fn, ms);
      timers.push(id);
    };

    const fullQuery = TOUR_QUERIES[tourIdx];
    if (tourIdx === 0 && !reduce) {
      setSearchTyped("");
      let pos = 0;
      const stepType = () => {
        pos += 1;
        setSearchTyped(fullQuery.slice(0, pos));
        if (pos < fullQuery.length) {
          timers.push(window.setTimeout(stepType, 55));
        }
      };
      timers.push(window.setTimeout(stepType, 55));
    } else {
      setSearchTyped(fullQuery);
    }

    if (tourIdx === 0) {
      later(() => setTourRowHl(true), 1500);
      later(() => setTourRecoIn(true), 2500);
    } else if (tourIdx === 1) {
      for (let i = 0; i < 4; i++) {
        later(() => setFeedStep(i + 1), 500 + i * 750);
      }
      later(() => {
        setEvalDone(true);
        if (reduce) {
          setEvalNum(83);
        } else {
          let start: number | null = null;
          const anim = (ts: number) => {
            if (start === null) start = ts;
            const p = Math.min(1, (ts - start) / 1300);
            setEvalNum(Math.round(83 * (1 - Math.pow(1 - p, 3))));
            if (p < 1) rafId = requestAnimationFrame(anim);
          };
          rafId = requestAnimationFrame(anim);
        }
      }, 3700);
      later(() => setFlagsShown(1), 4500);
      later(() => setFlagsShown(2), 4850);
    } else if (tourIdx === 2) {
      const fields = [
        "Meridian AI",
        "meridian-pro",
        "Summarize this support ticket",
        "5 USDC",
      ] as const;
      fields.forEach((val, i) => {
        later(() => {
          setActiveField(i);
          if (reduce) {
            setFormValues((prev) => {
              const next = [...prev];
              next[i] = val;
              return next;
            });
            return;
          }
          let k = 0;
          const typeField = () => {
            k += 1;
            setFormValues((prev) => {
              const next = [...prev];
              next[i] = val.slice(0, k);
              return next;
            });
            if (k < val.length) {
              timers.push(window.setTimeout(typeField, 22));
            }
          };
          typeField();
        }, 400 + i * 1050);
      });
      later(() => setActiveField(-1), 4700);
      later(() => setFundPress(true), 5000);
      later(() => {
        setFundPress(false);
        setTlStep(1);
      }, 5400);
      later(() => setTlStep(2), 6200);
      later(() => setTlStep(3), 7000);
    } else if (tourIdx === 3) {
      later(() => setPayoutTx(`sample tx ${randomBase58Sig(true)}`), 2800);
      later(() => setPayoutReady(true), 3000);
    }

    if (!reduce && !tourPaused) {
      timers.push(
        window.setTimeout(() => {
          setTourIdx((prev) => (prev + 1) % TOUR_STEPS.length);
        }, TOUR_DURATIONS[tourIdx]),
      );
    }

    return () => {
      timers.forEach((t) => clearTimeout(t));
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [tourIdx, tourCycle, tourPaused]);

  // Animate dimension bars when switching sample provider
  useEffect(() => {
    setDimsGrown(false);
    const id = requestAnimationFrame(() => {
      requestAnimationFrame(() => setDimsGrown(true));
    });
    return () => cancelAnimationFrame(id);
  }, [provIdx]);

  // Draw Bayer dither canvases (#outBg & #wordmark)
  const paintDithers = useCallback(() => {
    const out = outBgRef.current;
    if (out) {
      drawDither(
        out,
        5,
        (u, v) => {
          const w = Math.sin(u * 8 + v * 5) * 0.5 + Math.sin(v * 11 - u * 4) * 0.4;
          return (0.5 + 0.3 * w) * Math.pow(1 - v, 1.8) * Math.pow(u, 0.6) * 0.9 - 0.1;
        },
        "#5663ff",
        "#8f98ff",
      );
    }

    const mark = wordmarkRef.current;
    const parentWidth = mark?.parentElement?.clientWidth ?? 0;
    if (mark && parentWidth > 0) {
      const cell = 4;
      const W = Math.ceil(parentWidth / cell);
      const H = Math.ceil(W * 0.19);
      mark.style.height = `${H * cell}px`;
      const off = document.createElement("canvas");
      off.width = W;
      off.height = H;
      const g = off.getContext("2d");
      if (!g) return;
      g.fillStyle = "#000";
      g.fillRect(0, 0, W, H);
      g.fillStyle = "#fff";
      g.textBaseline = "alphabetic";
      g.textAlign = "center";
      let fs = H * 1.02;
      g.font = `600 ${fs}px "Inter Tight", Arial, sans-serif`;
      while (g.measureText("PACTLINE").width > W * 0.98 && fs > 10) {
        fs -= 2;
        g.font = `600 ${fs}px "Inter Tight", Arial, sans-serif`;
      }
      g.fillText("PACTLINE", W / 2, H * 0.9);
      const src = g.getImageData(0, 0, W, H).data;
      mark.width = W;
      mark.height = H;
      const ctx = mark.getContext("2d");
      if (!ctx) return;
      const img = ctx.createImageData(W, H);
      const d = img.data;
      const a = hexToRgb("#5663ff");
      const b = hexToRgb("#ece7dc");
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const v = src[(y * W + x) * 4]! / 255;
          const t = (BAYER_4X4[(y & 3) * 4 + (x & 3)]! + 0.5) / 16;
          const i = (y * W + x) * 4;
          const fade = 0.35 + 0.65 * (1 - y / H);
          if (v * fade > t * 0.9 && v > 0.5) {
            const m = Math.min(1, (y / H) * 1.1);
            d[i] = Math.round(a[0] + (b[0] - a[0]) * m);
            d[i + 1] = Math.round(a[1] + (b[1] - a[1]) * m);
            d[i + 2] = Math.round(a[2] + (b[2] - a[2]) * m);
            d[i + 3] = 255;
          }
        }
      }
      ctx.putImageData(img, 0, 0);
    }
  }, []);

  useEffect(() => {
    paintDithers();
    if (document.fonts?.ready) {
      document.fonts.ready.then(paintDithers);
    }
    let timer = 0;
    const onResize = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(paintDithers, 150);
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("resize", onResize);
    };
  }, [paintDithers]);

  // Simulator cleanup on unmount
  useEffect(() => {
    return () => {
      simTimersRef.current.forEach((id) => clearTimeout(id));
    };
  }, []);

  const runSimulation = () => {
    if (simRunning) return;
    simTimersRef.current.forEach((id) => clearTimeout(id));
    simTimersRef.current = [];
    const reduce =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const n = reqCount;
    const pay = n * 0.004;

    setSimRunning(true);
    setSimPaid(null);
    setSimLitDays(0);
    setSimShownReqs(0);
    setSimStatus({ label: "Running", cls: "run" });
    setSimStepsDone(2);
    setSimMeta([]);

    const speed = reduce ? 0 : 55;
    let i = 0;
    const tick = () => {
      if (i < 30) {
        i += 1;
        setSimLitDays(i);
        setSimShownReqs(Math.round((n * i) / 30));
        if (speed) {
          simTimersRef.current.push(window.setTimeout(tick, speed));
        } else {
          tick();
        }
        return;
      }
      setSimStepsDone(3);
      setSimMeta(["", "", `${n.toLocaleString("en-US")} responses recorded`]);
      const finishId = window.setTimeout(() => {
        setSimStepsDone(5);
        setSimMeta([
          "",
          "",
          `${n.toLocaleString("en-US")} responses recorded`,
          `${n.toLocaleString("en-US")} requests at 0.004 USDC (sample rate)`,
          `${pay.toFixed(2)} USDC settled (simulated)`,
        ]);
        setSimStatus({ label: "Settled", cls: "ok" });
        setSimPaid({
          amount: `${pay.toFixed(2)} USDC`,
          tx: `sample tx ${randomBase58Sig(false)}`,
        });
        setSimRunning(false);
      }, reduce ? 0 : 600);
      simTimersRef.current.push(finishId);
    };

    const startId = window.setTimeout(tick, reduce ? 0 : 300);
    simTimersRef.current.push(startId);
  };

  const activeProvider = SAMPLE_PROVIDERS[provIdx] ?? SAMPLE_PROVIDERS[2]!;
  const uptimeSeries = useMemo(() => buildUptimeSeries(activeProvider), [activeProvider]);
  const activeHowNodes: readonly number[] =
    howOpen >= 0 ? (HOW_STEPS[howOpen]?.nodes ?? []) : [];

  // SVG chart helper coordinates
  const W = 720;
  const H = 190;
  const pl = 34;
  const pb = 24;
  const pt = 8;
  const ch = H - pb - pt;
  const bw = (W - pl) / 90;
  const yOf = (v: number) => pt + ch * (1 - (Math.max(97.5, Math.min(100, v)) - 97.5) / 2.5);

  const ringCirc = 2 * Math.PI * 40;
  const ringOffset = evalDone ? ringCirc * (1 - 83 / 100) : ringCirc;

  return (
    <div className="pl-landing" id="top">
      <div className="ann">
        The trust and settlement layer for the AI economy.{" "}
        <a href="#how">See how it works</a>
      </div>

      <header>
        <div className="frame hd wrap">
          <a className="brand" href="#top" aria-label="Pactline home">
            <svg viewBox="0 0 28 28" fill="none" aria-hidden="true">
              <rect x="2" y="2" width="16" height="16" stroke="#ece7dc" strokeWidth="2" />
              <rect
                x="10"
                y="10"
                width="16"
                height="16"
                fill="#5663ff"
                stroke="#ece7dc"
                strokeWidth="2"
              />
            </svg>
            Pactline
          </a>

          <nav className="main" aria-label="Primary">
            <a href="#intelligence">Platform</a>
            <a href="#execute">Execute &amp; Settle</a>
            <Link href="/developers">Developers</Link>
            <Link href="/pricing">Pricing</Link>
            <Link href="/how-it-works">How it works</Link>
            <a href="#faq">FAQ</a>
          </nav>

          <div className="cta">
            <Link className="btn" href="/docs">
              Docs
            </Link>
            <Link className="btn solid" href="/app/workspace" prefetch={false}>
              Launch app
            </Link>
            <button
              type="button"
              className="pl-mob-btn"
              aria-label="Toggle navigation menu"
              aria-expanded={mobMenuOpen}
              onClick={() => setMobMenuOpen((v) => !v)}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                {mobMenuOpen ? (
                  <path d="M6 6l12 12M18 6L6 18" />
                ) : (
                  <path d="M4 7h16M4 12h16M4 17h16" />
                )}
              </svg>
            </button>
          </div>
        </div>

        <div className={`pl-mob-drawer ${mobMenuOpen ? "open" : ""}`}>
          <a href="#intelligence" onClick={() => setMobMenuOpen(false)}>
            Platform
          </a>
          <a href="#execute" onClick={() => setMobMenuOpen(false)}>
            Execute &amp; Settle
          </a>
          <Link href="/how-it-works" onClick={() => setMobMenuOpen(false)}>
            How it works
          </Link>
          <Link href="/developers" onClick={() => setMobMenuOpen(false)}>
            Developers
          </Link>
          <Link href="/pricing" onClick={() => setMobMenuOpen(false)}>
            Pricing
          </Link>
          <Link href="/docs" onClick={() => setMobMenuOpen(false)}>
            Docs
          </Link>
          <div className="pl-mob-actions">
            <Link className="btn" href="/login" onClick={() => setMobMenuOpen(false)}>
              Sign in
            </Link>
            <Link className="btn solid" href="/app/workspace" prefetch={false} onClick={() => setMobMenuOpen(false)}>
              Open Workspace
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* HERO */}
        <div className={`frame stage ${glFallback ? "nogl" : ""}`} id="stage">
          <LatticeCanvas
            id="heroGL"
            aurora
            points={760}
            mode="hero"
            onFallback={() => setGlFallback(true)}
          />
          <div className="stage-in wrap">
            <div className="copy">
              <Link className="whats" href="/app/workspace/smart-inference-route" prefetch={false}>
                <b>
                  <i />
                  Preview
                </b>
                <span>One marketplace. Multiple AI providers. Transparent payments.</span>
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
                  <path d="M3 8h10M9 4l4 4-4 4" />
                </svg>
              </Link>

              <h1>
                Find the right AI. <span>Know what you&apos;re paying for.</span>
              </h1>
              <p className="sub">
                Compare AI inference providers, evaluate their performance, and access them
                through one unified platform. Pay for what you use with transparent,
                programmable settlement on Solana.
              </p>

              <div className="actions">
                <Link className="btn solid lg pill" href="/app/marketplace" prefetch={false}>
                  Explore Providers
                </Link>
                <Link className="lnk" href="/app/gateway/playground" prefetch={false}>
                  Try the Playground
                  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
                    <path d="M3 8h10M9 4l4 4-4 4" />
                  </svg>
                </Link>
              </div>
            </div>

            <div
              className="win-wrap"
              id="winWrap"
              ref={winWrapRef}
              onMouseEnter={() => setTourPaused(true)}
              onMouseLeave={() => setTourPaused(false)}
            >
              <div className="win" id="win" ref={winRef} aria-label="Pactline product preview">
                <aside className="wside">
                  <div className="wlogo">
                    <svg viewBox="0 0 28 28" fill="none" aria-hidden="true">
                      <rect x="3" y="3" width="15" height="15" stroke="#16171a" strokeWidth="2.4" />
                      <rect
                        x="10"
                        y="10"
                        width="15"
                        height="15"
                        fill="#5663ff"
                        stroke="#16171a"
                        strokeWidth="2.4"
                      />
                    </svg>
                    Pactline
                  </div>
                  <div className="wlbl">Marketplace</div>
                  <ul className="wnav">
                    {[
                      {
                        label: "Providers",
                        icon: (
                          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
                            <circle cx="7" cy="7" r="4.5" />
                            <path d="m10.5 10.5 3 3" />
                          </svg>
                        ),
                      },
                      {
                        label: "Performance",
                        icon: (
                          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
                            <path d="M2 12V8M6 12V4M10 12V6M14 12V2" />
                          </svg>
                        ),
                      },
                      {
                        label: "Gateway",
                        icon: (
                          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
                            <rect x="2.5" y="2.5" width="8" height="8" />
                            <rect x="5.5" y="5.5" width="8" height="8" />
                          </svg>
                        ),
                      },
                      {
                        label: "Settlement",
                        icon: (
                          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
                            <path d="M8 1.8 13.5 4v4c0 3-2.3 5.2-5.5 6.2C4.8 13.2 2.5 11 2.5 8V4L8 1.8Z" />
                          </svg>
                        ),
                      },
                    ].map((item, idx) => (
                      <li key={item.label} className={tourIdx === idx ? "on" : ""}>
                        <button type="button" onClick={() => selectTour(idx)}>
                          {item.icon}
                          <span>{item.label}</span>
                        </button>
                      </li>
                    ))}
                  </ul>

                  <div className="wlbl" style={{ marginTop: 22 }}>
                    Tools
                  </div>
                  <ul className="wnav soft">
                    <li>
                      <Link href="/app/workspace/smart-inference-route" prefetch={false}>
                        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
                          <path d="M8 2a4 4 0 0 0-4 4v3l-1.5 2.5h11L12 9V6a4 4 0 0 0-4-4ZM6.5 13.5h3" />
                        </svg>
                        <span>Workspace</span>
                        <em className="new">New</em>
                      </Link>
                    </li>
                    <li>
                      <Link href="/app/settings/api-keys" prefetch={false}>
                        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
                          <path d="m5 5-3 3 3 3M11 5l3 3-3 3" />
                        </svg>
                        <span>API keys</span>
                      </Link>
                    </li>
                    <li>
                      <Link href="/app/activity" prefetch={false}>
                        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
                          <rect x="3" y="2" width="10" height="12" />
                          <path d="M5.5 6h5M5.5 9h5" />
                        </svg>
                        <span>Usage</span>
                      </Link>
                    </li>
                  </ul>
                </aside>

                <section className="wmain">
                  <div className="wtop">
                    <div className="wsearch">
                      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
                        <circle cx="7" cy="7" r="4.5" />
                        <path d="m10.5 10.5 3 3" />
                      </svg>
                      <span className="wq">{searchTyped}</span>
                      <span className="caret" />
                      <kbd>&#8984;</kbd>
                      <kbd>K</kbd>
                    </div>
                    <div className="wuser">
                      <div className="av">DW</div>
                      <div>
                        <b>Dana Whitfield</b>
                        <small>Platform lead</small>
                      </div>
                    </div>
                  </div>

                  <div className="wbody">
                    {tourIdx === 0 && (
                      <div className="sc" key={`s0-${tourCycle}`}>
                        <div className="ttl">
                          <h3>Providers</h3>
                          <span className="chip ok">
                            <i />
                            Sample data
                          </span>
                        </div>
                        <div className="wc">
                          <table className="wt">
                            <thead>
                              <tr>
                                <th>Provider</th>
                                <th>Best for</th>
                                <th>Sample price / 1M tokens</th>
                                <th />
                              </tr>
                            </thead>
                            <tbody>
                              <tr className={tourRowHl ? "hl" : ""}>
                                <td>
                                  <span className="mini">M</span>Meridian AI
                                </td>
                                <td>Chat, reasoning</td>
                                <td>$3.00</td>
                                <td>
                                  <span className="tagp">Selected</span>
                                </td>
                              </tr>
                              <tr>
                                <td>
                                  <span className="mini">H</span>Helix Open Models
                                </td>
                                <td>Open-weight</td>
                                <td>$0.90</td>
                                <td />
                              </tr>
                              <tr>
                                <td>
                                  <span className="mini">N</span>Northwind Inference
                                </td>
                                <td>Multimodal</td>
                                <td>$2.40</td>
                                <td />
                              </tr>
                            </tbody>
                          </table>
                        </div>
                        <div className={`reco ${tourRecoIn ? "in" : ""}`}>
                          <div>
                            <b>Compare before you commit.</b>
                            <p>
                              Models, pricing and capabilities sit side by side. Next, check how
                              each one performs.
                            </p>
                          </div>
                          <button
                            className="wbtn"
                            type="button"
                            onClick={() => selectTour(1)}
                          >
                            Evaluate
                          </button>
                        </div>
                      </div>
                    )}

                    {tourIdx === 1 && (
                      <div className="sc" key={`s1-${tourCycle}`}>
                        <div className="ttl">
                          <h3>Performance</h3>
                          <span className={`chip ${evalDone ? "ok" : "run"}`}>
                            <i />
                            {evalDone ? "Sample assessment" : "Collecting"}
                          </span>
                        </div>
                        <div className="g2">
                          <div className="wc">
                            <div className="prov">
                              <div className="plogo">M</div>
                              <div>
                                <b>Meridian AI</b>
                                <small>Chat and reasoning</small>
                              </div>
                            </div>
                            <div className="prog">
                              <i style={{ width: `${feedStep * 25}%` }} />
                            </div>
                            <ul className="feed">
                              {[
                                ["Response time samples", "Measured per request", "Measured"],
                                ["Availability checks", "Repeated over time", "Measured"],
                                ["Error rates", "Tracked per model", "Measured"],
                                ["Published terms", "Pricing and limits read in", "Parsed"],
                              ].map(([t, s, m], i) => (
                                <li key={t} className={feedStep > i ? "on" : ""}>
                                  <span className="d" />
                                  <div>
                                    <b>{t}</b>
                                    <small>{s}</small>
                                  </div>
                                  <em>{m}</em>
                                </li>
                              ))}
                            </ul>
                          </div>

                          <div className="wc">
                            <div className="sr">
                              <div className="wring">
                                <svg viewBox="0 0 96 96">
                                  <circle
                                    cx="48"
                                    cy="48"
                                    r="40"
                                    fill="none"
                                    stroke="#efeff3"
                                    strokeWidth="8"
                                  />
                                  <circle
                                    cx="48"
                                    cy="48"
                                    r="40"
                                    fill="none"
                                    stroke="#25bf72"
                                    strokeWidth="8"
                                    strokeDasharray={ringCirc}
                                    strokeDashoffset={ringOffset}
                                    style={{
                                      transition:
                                        "stroke-dashoffset 1.4s cubic-bezier(.2,.7,.2,1)",
                                    }}
                                  />
                                </svg>
                                <b>{evalNum}</b>
                              </div>
                              <div>
                                <small>Performance score</small>
                                <div className="wbig">
                                  {evalDone ? "Grade B+" : "Analysing"}
                                </div>
                              </div>
                            </div>

                            <div className="wbars">
                              {[
                                ["Reliability", 86],
                                ["Speed", 88],
                                ["Consistency", 74],
                                ["Value", 83],
                              ].map(([label, val]) => {
                                const v = Number(val);
                                const bg = v >= 80 ? "#25bf72" : v >= 60 ? "#f2a516" : "#ee4b3f";
                                return (
                                  <div className="wb" key={label}>
                                    <span>{label}</span>
                                    <div>
                                      <i
                                        style={{
                                          width: evalDone ? `${v}%` : "0%",
                                          background: bg,
                                        }}
                                      />
                                    </div>
                                    <em>{v}</em>
                                  </div>
                                );
                              })}
                            </div>

                            <div className="flags">
                              <span className={`fl warn ${flagsShown >= 1 ? "in" : ""}`}>
                                Variable evening latency
                              </span>
                              <span className={`fl warn ${flagsShown >= 2 ? "in" : ""}`}>
                                Strict rate limits
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {tourIdx === 2 && (
                      <div className="sc" key={`s2-${tourCycle}`}>
                        <div className="ttl">
                          <h3>Gateway</h3>
                          <span className={`chip ${tlStep > 0 ? "ok" : ""}`}>
                            <i />
                            {tlStep > 0 ? "Sent" : "Draft"}
                          </span>
                        </div>
                        <div className="g2">
                          <div className="wc form">
                            {["Provider", "Model", "Prompt", "Spend limit"].map((lbl, idx) => (
                              <div key={lbl}>
                                <label>{lbl}</label>
                                <div className={`inp ${activeField === idx ? "act" : ""}`}>
                                  {formValues[idx]}
                                </div>
                              </div>
                            ))}
                            <button
                              className={`wbtn ${fundPress ? "press" : ""}`}
                              type="button"
                              onClick={() => selectTour(3)}
                            >
                              Send request
                            </button>
                          </div>
                          <div className="wc sum">
                            <dl>
                              <div>
                                <dt>Gateway</dt>
                                <dd>Pactline</dd>
                              </div>
                              <div>
                                <dt>Route</dt>
                                <dd>Meridian AI</dd>
                              </div>
                              <div>
                                <dt>Billing</dt>
                                <dd>Usage-based</dd>
                              </div>
                              <div>
                                <dt>Settlement</dt>
                                <dd>USDC</dd>
                              </div>
                            </dl>
                            <ul className="tl">
                              <li className={tlStep >= 1 ? "on" : ""}>
                                <i />
                                Request routed
                              </li>
                              <li className={tlStep >= 2 ? "on" : ""}>
                                <i />
                                Response returned
                              </li>
                              <li className={tlStep >= 3 ? "on" : ""}>
                                <i />
                                Usage recorded
                              </li>
                            </ul>
                          </div>
                        </div>
                      </div>
                    )}

                    {tourIdx === 3 && (
                      <div className="sc" key={`s3-${tourCycle}`}>
                        <div className="ttl">
                          <h3>Usage and settlement</h3>
                          <span className={`chip ${payoutReady ? "ok" : "run"}`}>
                            <i />
                            {payoutReady ? "Settled (sample)" : "Reviewing usage"}
                          </span>
                        </div>
                        <div className="wc">
                          <table className="wt">
                            <thead>
                              <tr>
                                <th>Model</th>
                                <th>Requests</th>
                                <th>Sample cost</th>
                              </tr>
                            </thead>
                            <tbody>
                              <tr>
                                <td>
                                  <span className="mini">M</span>meridian-pro
                                </td>
                                <td>120</td>
                                <td>0.72 USDC</td>
                              </tr>
                              <tr>
                                <td>
                                  <span className="mini">M</span>meridian-fast
                                </td>
                                <td>80</td>
                                <td>0.16 USDC</td>
                              </tr>
                              <tr className="hl">
                                <td>Total</td>
                                <td>200</td>
                                <td>0.88 USDC</td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                        <div className={`payout ${payoutReady ? "in" : ""}`}>
                          <div>
                            <small>Settled in USDC on Solana (sample)</small>
                            <div className="amt">0.88 USDC</div>
                          </div>
                          <code>{payoutTx}</code>
                        </div>
                      </div>
                    )}
                  </div>
                </section>
              </div>

              <div className="tourtabs" role="tablist" aria-label="Product tour">
                {TOUR_STEPS.map((label, idx) => (
                  <button
                    key={label}
                    type="button"
                    role="tab"
                    aria-selected={tourIdx === idx}
                    className={tourIdx === idx ? "on" : ""}
                    onClick={() => selectTour(idx)}
                  >
                    <i
                      key={`${tourIdx}-${tourCycle}-${idx}`}
                      style={
                        tourIdx === idx
                          ? {
                              animation: `pl-fillbar ${TOUR_DURATIONS[idx]}ms linear forwards`,
                              animationPlayState: tourPaused ? "paused" : "running",
                            }
                          : { width: 0 }
                      }
                    />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="facts">
            <div>
              <b>USDC</b>Settlement currency
            </div>
            <div>
              <b>Solana</b>Payment layer
            </div>
            <div>
              <b>One gateway</b>Multiple AI providers
            </div>
            <div>
              <b>Usage-based</b>Pay for what you use
            </div>
          </div>
        </div>

        {/* PROBLEM */}
        <div className="frame">
          <section className="s wrap">
            <span className="tag">The problem</span>
            <h2>Choosing an AI provider shouldn&apos;t be guesswork.</h2>
            <p className="lead">
              Developers juggle different providers, compare pricing and performance that never
              line up, and pay for it all somewhere else. It is hard to know which provider
              offers the best value, and whether it delivers what it promised.
            </p>
            <div className="prob">
              <div>
                <span className="k">Fragmented access</span>
                <h3>Many providers. Many APIs.</h3>
                <p>
                  Each provider brings its own account, integration and quirks. Trying three
                  means building three times.
                </p>
              </div>
              <div>
                <span className="k">Limited transparency</span>
                <h3>Hard to compare fairly.</h3>
                <p>
                  Prices use different units and performance claims rarely match. Real results
                  show up after launch.
                </p>
              </div>
              <div>
                <span className="k">Disconnected payments</span>
                <h3>Usage and bills live apart.</h3>
                <p>
                  Usage, service terms and payments sit in separate places, so nothing lines up
                  when you check.
                </p>
              </div>
            </div>
          </section>
        </div>

        {/* INTELLIGENCE */}
        <div className="frame">
          <section className="s wrap" id="intelligence" style={{ paddingTop: 40 }}>
            <span className="tag">Discover and evaluate</span>
            <div className="head">
              <h2>
                Everything you need to access AI services, <span>in one place.</span>
              </h2>
              <p className="lead">
                Explore providers and compare their models, pricing and capabilities. Then
                examine performance measurements and reliability evidence before you choose.
                Pick a sample provider to see how it looks.
              </p>
            </div>

            <div className="tabs" role="tablist" aria-label="Sample providers">
              {SAMPLE_PROVIDERS.map((p, idx) => (
                <button
                  key={p.id}
                  type="button"
                  role="tab"
                  aria-selected={provIdx === idx}
                  onClick={() => setProvIdx(idx)}
                >
                  {p.name}
                  <small>{p.cat}</small>
                </button>
              ))}
            </div>

            <div className="xp">
              <div className="panel">
                <h4>
                  <span>Availability stated vs measured / last 90 days</span>
                  <span>Score {activeProvider.score} / 100</span>
                </h4>
                <div className="pr">
                  <div>
                    <div className="bignum">
                      {activeProvider.promise.toFixed(2)}
                      <small>%</small>
                    </div>
                    <div className="cap">Availability stated by provider</div>
                  </div>
                  <div>
                    <div
                      className="bignum"
                      style={{
                        color:
                          activeProvider.obs >= activeProvider.promise
                            ? "var(--ok)"
                            : "var(--bad)",
                      }}
                    >
                      {activeProvider.obs.toFixed(2)}
                      <small>%</small>
                    </div>
                    <div className="cap">Availability measured in checks</div>
                  </div>
                </div>

                <svg
                  className="chart"
                  viewBox={`0 0 ${W} ${H}`}
                  role="img"
                  aria-label="Daily uptime for the last 90 days"
                >
                  {[97.5, 98.5, 99.5, 100].map((t) => (
                    <g key={t}>
                      <line
                        x1={pl}
                        x2={W}
                        y1={yOf(t)}
                        y2={yOf(t)}
                        stroke="var(--line)"
                        strokeDasharray="2 4"
                      />
                      <text x={0} y={yOf(t) + 3}>
                        {t.toFixed(1)}
                      </text>
                    </g>
                  ))}
                  {uptimeSeries.map((o, i) => {
                    const fill =
                      o.k === "bad"
                        ? "var(--bad)"
                        : o.k === "warn"
                          ? "var(--warn)"
                          : "var(--ok)";
                    const yy = yOf(o.v);
                    return (
                      <rect
                        key={i}
                        x={(pl + i * bw + 0.6).toFixed(1)}
                        y={yy.toFixed(1)}
                        width={(bw - 1.2).toFixed(1)}
                        height={(pt + ch - yy).toFixed(1)}
                        fill={fill}
                      />
                    );
                  })}
                  <line
                    x1={pl}
                    x2={W}
                    y1={yOf(activeProvider.promise)}
                    y2={yOf(activeProvider.promise)}
                    stroke="var(--fg)"
                    strokeWidth={1.4}
                  />
                  <text
                    x={W - 4}
                    y={yOf(activeProvider.promise) - 5}
                    textAnchor="end"
                    style={{ fill: "var(--fg)" }}
                  >
                    Stated {activeProvider.promise}%
                  </text>
                  <text x={pl} y={H - 6}>
                    90 days ago
                  </text>
                  <text x={W} y={H - 6} textAnchor="end">
                    Today
                  </text>
                </svg>

                <div className="legend">
                  <span>
                    <i style={{ background: "var(--ok)" }} />
                    Meets stated level
                  </span>
                  <span>
                    <i style={{ background: "var(--warn)" }} />
                    Below stated level
                  </span>
                  <span>
                    <i style={{ background: "var(--bad)" }} />
                    Major incident
                  </span>
                </div>
              </div>

              <div className="panel">
                <h4>
                  <span>Performance dimensions</span>
                  <span>Grade {activeProvider.grade}</span>
                </h4>
                <div className="dims">
                  {activeProvider.dims.map(([label, val]) => (
                    <div className="dim" key={label}>
                      <span>{label}</span>
                      <div className="t">
                        <i
                          style={{
                            width: dimsGrown ? `${val}%` : "0%",
                            background: colorForDim(val),
                          }}
                        />
                      </div>
                      <em>{val}</em>
                    </div>
                  ))}
                </div>
                <div className="note">
                  Scores are meant to combine reliability, speed, consistency and value, with
                  the evidence behind each. Sample providers and figures are fictional.
                </div>
              </div>

              <div className="panel">
                <h4>
                  <span>Models and pricing</span>
                  <span>{activeProvider.inc.length} models</span>
                </h4>
                <div className="list">
                  {activeProvider.inc.map(([model, desc, price, sev, badge]) => (
                    <div className="row" key={model}>
                      <span>
                        {model}: {desc}
                      </span>
                      <span className={`m sev-${sev}`}>{badge}</span>
                      <small>{price}</small>
                    </div>
                  ))}
                </div>
              </div>

              <div className="panel">
                <h4>
                  <span>Capabilities</span>
                  <span>Listed</span>
                </h4>
                <div className="list">
                  {activeProvider.terms.map(([term, val, status]) => {
                    const isFlag = /Below/.test(status);
                    return (
                      <div className="row" key={term}>
                        <span>
                          {term}: {val}
                        </span>
                        <span className={`m ${isFlag ? "sev-md" : "sev-lo"}`}>
                          {isFlag ? "Flag" : "Listed"}
                        </span>
                        <small>{status}</small>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="panel span2">
                <h4>
                  <span>Compared with alternatives</span>
                  <span>{activeProvider.cat}</span>
                </h4>
                <div className="scroll-x">
                  <table className="cmp">
                    <thead>
                      <tr>
                        <th>Provider</th>
                        <th>Score</th>
                        <th>Measured availability</th>
                        <th>Median latency</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {activeProvider.alts.map(([name, sc, avail, lat, isMe]) => (
                        <tr key={name} className={isMe ? "me" : ""}>
                          <td>{name}</td>
                          <td>{sc}</td>
                          <td>{avail}</td>
                          <td>{lat}</td>
                          <td>
                            {isMe ? (
                              <span className="pill">Selected</span>
                            ) : sc > activeProvider.score ? (
                              <span className="pill sev-lo">Stronger record</span>
                            ) : null}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* EXECUTE & SETTLE SIMULATOR */}
        <div className="frame">
          <section className="s wrap" id="execute">
            <span className="tag">Execute &amp; settle</span>
            <div className="head">
              <h2>
                One gateway in. <span>One clear payment out.</span>
              </h2>
              <p className="lead">
                Send inference requests through a single gateway, review your usage, and settle
                payments in USDC on Solana. Run the sample session to see the flow.
              </p>
            </div>

            <div className="sim">
              <div className="card terms">
                <h4
                  className="mono"
                  style={{
                    fontSize: 12,
                    fontWeight: 500,
                    textTransform: "uppercase",
                    letterSpacing: ".05em",
                    color: "var(--mut)",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: 14,
                  }}
                >
                  <span>Sample session</span>
                  <span className={`status ${simStatus.cls}`}>
                    <i />
                    {simStatus.label}
                  </span>
                </h4>
                <dl>
                  <div>
                    <dt>Account</dt>
                    <dd>Orbit Labs (sample)</dd>
                  </div>
                  <div>
                    <dt>Provider</dt>
                    <dd>Meridian AI (sample)</dd>
                  </div>
                  <div>
                    <dt>Access</dt>
                    <dd>One Pactline gateway, one API</dd>
                  </div>
                  <div>
                    <dt>Pricing</dt>
                    <dd>Usage-based, shown before you pay</dd>
                  </div>
                  <div>
                    <dt>Spend limit</dt>
                    <dd>5 USDC for this session</dd>
                  </div>
                  <div>
                    <dt>Settlement</dt>
                    <dd>USDC on Solana</dd>
                  </div>
                </dl>
              </div>

              <div className="card terms">
                <h4
                  className="mono"
                  style={{
                    fontSize: 12,
                    fontWeight: 500,
                    textTransform: "uppercase",
                    letterSpacing: ".05em",
                    color: "var(--mut)",
                    display: "flex",
                    justifyContent: "space-between",
                  }}
                >
                  <span>Run a sample session</span>
                  <span className="mono" style={{ color: "var(--fg)" }}>
                    {simShownReqs} requests
                  </span>
                </h4>

                <div className="days">
                  {Array.from({ length: 30 }).map((_, idx) => (
                    <i key={idx} className={idx < simLitDays ? "on" : ""} />
                  ))}
                </div>

                <div className="sim-ctl">
                  <div className="fld">
                    <label htmlFor="outage">
                      Requests in the session <b>{reqCount} requests</b>
                    </label>
                    <input
                      type="range"
                      id="outage"
                      min={10}
                      max={1000}
                      step={10}
                      value={reqCount}
                      onChange={(e) => setReqCount(Number(e.target.value))}
                    />
                  </div>
                  <button
                    className="btn blue"
                    type="button"
                    onClick={runSimulation}
                    disabled={simRunning}
                  >
                    {simRunning ? "Running..." : simPaid ? "Run again" : "Run simulation"}
                  </button>
                </div>

                <ol className="steps">
                  {SIM_STEPS_DEF.map(([title, fallbackDesc], i) => {
                    const done = i < simStepsDone;
                    return (
                      <li key={title} className={done ? "done" : ""}>
                        <span className="n">{done ? "✓" : i + 1}</span>
                        <div>
                          <b>{title}</b>
                          <small>{simMeta[i] || fallbackDesc}</small>
                        </div>
                        <em>{done ? "Complete" : ""}</em>
                      </li>
                    );
                  })}
                </ol>

                {simPaid ? (
                  <div className="pay">
                    <div>
                      <div className="cap" style={{ margin: "0 0 6px" }}>
                        Settled for this session
                      </div>
                      <div className="bignum">{simPaid.amount}</div>
                    </div>
                    <code>{simPaid.tx}</code>
                  </div>
                ) : null}

                <div className="note">Illustrative simulation with a sample rate. No funds move.</div>
              </div>
            </div>
          </section>
        </div>

        {/* LIVE GATEWAY & DEVNET SETTLEMENT CONSOLE */}
        <div className="frame" id="live-gateway">
          <div className="wrap pl-live-console">
            <PactlineConsole />
          </div>
        </div>

        {/* WHY PACTLINE (BONE PAPER SECTION) */}
        <div className="fullbleed-paper">
          <div className="frame paper">
            <section className="s wrap" id="why">
              <span className="plus" style={{ left: 0, top: 0 }} />
              <span className="plus" style={{ right: -11, left: "auto", top: 0 }} />
              <span className="tag">Why Pactline</span>
              <div className="head">
                <h2>More than an AI API gateway.</h2>
                <p className="lead">
                  A gateway sends your request to a model. Pactline also helps you decide where
                  to send it, and connects what you use to how you pay.
                </p>
              </div>

              <div className="calc">
                <div className="in">
                  <div>
                    <h3
                      style={{
                        fontSize: 22,
                        fontWeight: 500,
                        letterSpacing: "-0.02em",
                        marginBottom: 6,
                      }}
                    >
                      Provider intelligence
                    </h3>
                    <p style={{ color: "var(--bone-mut)" }}>
                      Understand how providers perform before you pick one.
                    </p>
                  </div>
                  <div>
                    <h3
                      style={{
                        fontSize: 22,
                        fontWeight: 500,
                        letterSpacing: "-0.02em",
                        marginBottom: 6,
                      }}
                    >
                      Unified access
                    </h3>
                    <p style={{ color: "var(--bone-mut)" }}>
                      Work with multiple AI services through one interface.
                    </p>
                  </div>
                  <div>
                    <h3
                      style={{
                        fontSize: 22,
                        fontWeight: 500,
                        letterSpacing: "-0.02em",
                        marginBottom: 6,
                      }}
                    >
                      Programmable settlement
                    </h3>
                    <p style={{ color: "var(--bone-mut)" }}>
                      Connect service usage and payment conditions through Solana.
                    </p>
                  </div>
                </div>

                <div className="out">
                  <canvas ref={outBgRef} aria-hidden="true" />
                  <div className="c">
                    <div>
                      <div className="cap">A typical API gateway</div>
                      <div className="bignum" style={{ fontSize: 30 }}>
                        Routes your requests
                      </div>
                    </div>
                    <div>
                      <div className="cap">Pactline</div>
                      <div className="bignum" style={{ fontSize: 30 }}>
                        Routes your requests, shows the evidence, connects the payment
                      </div>
                    </div>
                    <Link
                      className="btn blue"
                      href="/app/marketplace"
                      prefetch={false}
                      style={{ justifySelf: "start" }}
                    >
                      Explore Providers
                    </Link>
                  </div>
                </div>
              </div>
            </section>
          </div>
        </div>

        {/* HOW IT WORKS */}
        <div className="frame">
          <section className="s wrap" id="how">
            <span className="tag">How it works</span>
            <div className="how">
              <div>
                <h2>
                  From discovery to payment <span>in three steps.</span>
                </h2>
                <div className="acc" style={{ marginTop: 56 }}>
                  {HOW_STEPS.map((step, idx) => {
                    const open = howOpen === idx;
                    return (
                      <div key={step.k} className={`it ${open ? "open" : ""}`}>
                        <button
                          type="button"
                          className="h"
                          onClick={() => setHowOpen(open ? -1 : idx)}
                        >
                          <span className="k">{step.k}</span>
                          {step.title}
                          <i className="ic" />
                        </button>
                        <div className="bd">
                          <div>
                            <p>{step.body}</p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flow" aria-hidden="true">
                <svg viewBox="0 0 420 520">
                  {[
                    "M210 62V120",
                    "M210 168V226",
                    "M210 274V332",
                    "M210 380V438",
                  ].map((d, idx) => {
                    const pipeOn =
                      activeHowNodes.includes(idx) && activeHowNodes.includes(idx + 1);
                    return (
                      <path
                        key={d}
                        className={`pipe ${pipeOn ? "on" : ""}`}
                        d={d}
                      />
                    );
                  })}
                  {[
                    ["Provider catalog", 14, 43],
                    ["Performance evidence", 120, 149],
                    ["Unified gateway", 226, 255],
                    ["Usage record", 332, 361],
                    ["USDC on Solana", 438, 467],
                  ].map(([lbl, ry, ty], idx) => (
                    <g
                      key={String(lbl)}
                      className={`nd ${activeHowNodes.includes(idx) ? "on" : ""}`}
                    >
                      <rect x={90} y={Number(ry)} width={240} height={48} />
                      <text x={210} y={Number(ty)} textAnchor="middle">
                        {lbl}
                      </text>
                    </g>
                  ))}
                  <circle r={5} fill="#8f98ff">
                    <animateMotion dur="3.2s" repeatCount="indefinite" path="M210 14V486" />
                  </circle>
                </svg>
              </div>
            </div>
          </section>
        </div>

        {/* SERVICE GUARANTEES */}
        <div className="frame">
          <section className="s wrap" id="guarantees" style={{ paddingTop: 40 }}>
            <span className="tag">Service guarantees</span>
            <div className="head">
              <h2>Know what service you&apos;re agreeing to.</h2>
              <p className="lead">
                Pactline is designed to support measurable service conditions, execution
                evidence and conditional settlement. It is a marketplace and settlement layer,
                not an insurer.
              </p>
            </div>
            <div className="aud">
              <article>
                <svg viewBox="0 0 44 44" fill="none" stroke="#ece7dc" strokeWidth="2">
                  <rect x="6" y="6" width="32" height="32" />
                  <path d="M14 22h16M22 14v16" />
                  <rect x="18" y="18" width="8" height="8" fill="#5663ff" stroke="none" />
                </svg>
                <h3>Measurable service conditions</h3>
                <p>
                  Clear, checkable terms such as response time or availability, stated before
                  you start.
                </p>
                <div className="mono">Response time / Availability</div>
              </article>
              <article>
                <svg viewBox="0 0 44 44" fill="none" stroke="#ece7dc" strokeWidth="2">
                  <path d="M12 32h20a8 8 0 0 0 0-16 11 11 0 0 0-21 2 7 7 0 0 0 1 14Z" />
                  <rect x="18" y="22" width="8" height="8" fill="#5663ff" stroke="none" />
                </svg>
                <h3>Execution evidence</h3>
                <p>
                  A record of what was requested and what was delivered, kept with your usage.
                </p>
                <div className="mono">Requests / Responses</div>
              </article>
              <article>
                <svg viewBox="0 0 44 44" fill="none" stroke="#ece7dc" strokeWidth="2">
                  <rect x="5" y="11" width="34" height="22" />
                  <path d="M5 18h34" />
                  <rect x="10" y="25" width="10" height="4" fill="#5663ff" stroke="none" />
                </svg>
                <h3>Conditional settlement</h3>
                <p>Payment that can depend on whether the agreed conditions were met.</p>
                <div className="mono">Terms / Payment</div>
              </article>
              <article>
                <svg viewBox="0 0 44 44" fill="none" stroke="#ece7dc" strokeWidth="2">
                  <path d="M8 36 24 8l12 28Z" />
                  <path d="M16 26h16" />
                  <rect x="20" y="28" width="6" height="6" fill="#5663ff" stroke="none" />
                </svg>
                <h3>Clear about status</h3>
                <p>
                  Features like automatic compensation or independent verification are described
                  only once they are operational.
                </p>
                <div className="mono">Designed for / Not yet claimed</div>
              </article>
            </div>
          </section>
        </div>

        {/* FAQ */}
        <div className="frame">
          <section className="s wrap" id="faq" style={{ paddingTop: 40 }}>
            <div className="faq">
              <div>
                <span className="tag">FAQ</span>
                <h2>Frequently asked questions</h2>
              </div>
              <div className="acc q">
                {FAQ_ITEMS.map((item, idx) => {
                  const open = faqOpen === idx;
                  return (
                    <div key={item.q} className={`it ${open ? "open" : ""}`}>
                      <button
                        type="button"
                        className="h"
                        onClick={() => setFaqOpen(open ? -1 : idx)}
                      >
                        {item.q}
                        <i className="ic" />
                      </button>
                      <div className="bd">
                        <div>
                          <p>{item.a}</p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        </div>

        {/* CLOSE + FOOTER */}
        <div className="frame" id="start">
          <div className="close wrap">
            <LatticeCanvas id="closeGL" aurora={false} points={520} mode="close" />
            <h2>Choose your AI providers with confidence.</h2>
            <p
              style={{
                maxWidth: 560,
                margin: "18px 0 28px",
                color: "var(--mut)",
                fontSize: 17,
                position: "relative",
              }}
            >
              Discover providers, test inference services, and experience a more transparent way
              to access and pay for AI.
            </p>
            <div className="actions">
              <Link className="btn solid lg" href="/app/workspace" prefetch={false}>
                <svg viewBox="0 0 24 24" fill="currentColor">
                  <path d="M22 2 2 10.5l8.2 3.3L13.5 22 22 2Z" />
                </svg>
                Explore Pactline
              </Link>
              <Link className="btn lg" href="/app/gateway/playground" prefetch={false}>
                Try the Playground
              </Link>
            </div>
          </div>

          <footer>
            <div className="fcols wrap">
              <div>
                <a className="brand" href="#top" style={{ margin: 0 }}>
                  <svg viewBox="0 0 28 28" fill="none" aria-hidden="true">
                    <rect x="2" y="2" width="16" height="16" stroke="#ece7dc" strokeWidth="2" />
                    <rect
                      x="10"
                      y="10"
                      width="16"
                      height="16"
                      fill="#5663ff"
                      stroke="#ece7dc"
                      strokeWidth="2"
                    />
                  </svg>
                  Pactline
                </a>
                <p>
                  Where developers discover, compare, access and pay AI inference providers with
                  greater transparency.
                </p>
              </div>
              <div>
                <h5>Product</h5>
                <Link href="/app/workspace" prefetch={false}>
                  Visual Workspace
                </Link>
                <Link href="/app/marketplace" prefetch={false}>
                  Marketplace
                </Link>
                <Link href="/app/gateway/playground" prefetch={false}>
                  Playground
                </Link>
                <Link href="/app/settlement" prefetch={false}>
                  Settlement
                </Link>
              </div>
              <div>
                <h5>Resources</h5>
                <Link href="/how-it-works">How it works</Link>
                <Link href="/developers">Developers</Link>
                <Link href="/pricing">Pricing</Link>
                <Link href="/docs">Docs</Link>
              </div>
              <div>
                <h5>Built on</h5>
                <a href="https://solana.com" target="_blank" rel="noreferrer">
                  Solana
                </a>
                <a href="https://www.circle.com/usdc" target="_blank" rel="noreferrer">
                  USDC
                </a>
                <Link href="/login">Control plane login</Link>
              </div>
            </div>
            <div className="wrap">
              <canvas className="mark" ref={wordmarkRef} aria-hidden="true" />
            </div>
            <div className="legal wrap">
              <span>&copy;2026 Pactline.</span>
              <span>Sample overview data is fictional. Live gateway telemetry is measured. Pactline is not an insurer.</span>
            </div>
          </footer>
        </div>
      </main>
    </div>
  );
}
