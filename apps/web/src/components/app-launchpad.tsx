"use client";

import "./app-launchpad.css";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Compass, Plug, Workflow } from "lucide-react";

const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function DitherHoverCanvas({
  active,
  pointerRef,
}: {
  active: boolean;
  pointerRef: React.RefObject<{ x: number; y: number }>;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;

    const reduce =
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
    const cell = 5;
    let cols = 1;
    let rows = 1;
    let img: ImageData | null = null;
    let raf = 0;
    const t0 = performance.now();

    const resize = () => {
      const r = cv.getBoundingClientRect();
      cols = Math.max(1, Math.ceil(r.width / cell));
      rows = Math.max(1, Math.ceil(r.height / cell));
      cv.width = cols;
      cv.height = rows;
      img = ctx.createImageData(cols, rows);
    };

    const drawFrame = (now: number) => {
      if (!img) return;
      const t = reduce ? 2.4 : (now - t0) / 1000;
      const d = img.data;
      const aspect = cols / Math.max(1, rows);
      const px = pointerRef.current?.x ?? 0.5;
      const py = pointerRef.current?.y ?? 0.65;

      for (let y = 0; y < rows; y++) {
        const v = y / rows;
        for (let x = 0; x < cols; x++) {
          const u = x / cols;
          const dx = (u - px) * aspect;
          const dy = v - py;
          const dist = Math.sqrt(dx * dx + dy * dy);

          const wave =
            0.5 +
            0.5 *
              Math.sin(
                u * aspect * 6.2 - t * 1.45 + Math.cos(v * 5.1 + t * 0.85) * 1.2,
              );
          const radial = Math.max(0, 1 - dist * 1.15);
          const bottomMask = smoothstep(0.12, 0.95, v);
          const intensity = Math.min(
            1,
            (wave * 0.52 + radial * 0.58) * (0.35 + bottomMask * 0.65),
          );

          const threshold = (BAY[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
          const idx = (y * cols + x) * 4;
          if (intensity > threshold) {
            const blend = radial * 0.45;
            d[idx] = Math.round(116 + (220 - 116) * blend);
            d[idx + 1] = Math.round(128 + (220 - 128) * blend);
            d[idx + 2] = Math.round(255 + (232 - 255) * blend);
            d[idx + 3] = Math.round(72 + radial * 70);
          } else {
            d[idx + 3] = 0;
          }
        }
      }
      ctx.putImageData(img, 0, 0);
    };

    resize();
    if (!active) {
      return;
    }

    drawFrame(performance.now());
    if (!reduce) {
      const tick = (now: number) => {
        drawFrame(now);
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }

    window.addEventListener("resize", resize);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, [active, pointerRef]);

  return <canvas ref={canvasRef} className="lp-dither-canvas" aria-hidden="true" />;
}

interface LaunchCardProps {
  index: string;
  title: string;
  description: string;
  capabilities: string;
  stat: string;
  cta: string;
  href: string;
  icon: React.ReactNode;
}

function LaunchCard({
  index,
  title,
  description,
  capabilities,
  stat,
  cta,
  href,
  icon,
}: LaunchCardProps) {
  const [hovered, setHovered] = useState(false);
  const pointerRef = useRef<{ x: number; y: number }>({ x: 0.5, y: 0.65 });

  function handlePointerMove(e: React.PointerEvent<HTMLAnchorElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      pointerRef.current = {
        x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
        y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
      };
    }
  }

  return (
    <Link
      href={href}
      className="lp-card"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
      onPointerMove={handlePointerMove}
    >
      <DitherHoverCanvas active={hovered} pointerRef={pointerRef} />
      <div className="lp-card-inner">
        <div className="lp-card-head">
          <span className="lp-card-icon">{icon}</span>
          <span className="lp-card-index">{index}</span>
        </div>

        <div>
          <h2 className="lp-card-title">{title}</h2>
          <p className="lp-card-desc" style={{ marginTop: 10 }}>
            {description}
          </p>
        </div>

        <div className="lp-card-meta">
          <div className="lp-card-caps">{capabilities}</div>
          <div className="lp-card-stat">{stat}</div>
          <span className="lp-card-cta">
            {cta}
            <ArrowRight size={14} />
          </span>
        </div>
      </div>
    </Link>
  );
}

export function AppLaunchpad({
  workflowCount,
  executionCount,
  configuredCount,
  providerCount,
}: {
  workflowCount: number;
  executionCount: number;
  configuredCount: number;
  providerCount: number;
}) {
  const [morphEnter, setMorphEnter] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem("pl-morph-enter") === "1") {
        sessionStorage.removeItem("pl-morph-enter");
        setMorphEnter(true);
      }
    } catch {
      // ignore storage access issues
    }
  }, []);

  return (
    <div className="lp-root">
      <div className={`lp-wrap${morphEnter ? " lp-enter" : ""}`}>
        <div className="lp-top">
          <Link href="/" className="lp-brand">
            <svg width="18" height="18" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
              <rect x="1" y="2" width="18" height="3.4" rx=".6" />
              <rect x="1" y="8.3" width="11" height="3.4" rx=".6" />
              <rect x="14" y="8.3" width="5" height="3.4" rx=".6" />
              <rect x="1" y="14.6" width="18" height="3.4" rx=".6" opacity=".55" />
            </svg>
            <span className="lp-brand-slash">/</span>
            <span>
              pactline<span className="lp-brand-sub">/control-plane</span>
            </span>
          </Link>

          <Link href="/" className="lp-back">
            <ArrowLeft size={13} />
            Back to site
          </Link>
        </div>

        <section className="lp-sec lp-hero">
          <div className="lp-kicker">
            <span>Pactline Control Plane</span>
            <span aria-hidden="true">/</span>
            <span className="lp-kicker-accent">Launchpad</span>
          </div>
          <h1>What would you like to do?</h1>
          <p>
            Choose how you want to work with Pactline. Design multi-provider visual pipelines,
            connect your AI agents via MCP, or benchmark live providers.
          </p>
        </section>

        <section className="lp-sec lp-grid" aria-label="Primary workspaces">
          <LaunchCard
            index="01"
            title="Visual Workspace"
            description="Design, execute, and compare multi-provider AI inference pipelines visually on an interactive DAG canvas with live token tracking."
            capabilities="Parallel inference · Response diffing · Policy router"
            stat={`${workflowCount} saved workflows · ${executionCount} recorded runs`}
            cta="Open Workspace"
            href="/app/workspace/smart-inference-route"
            icon={<Workflow size={18} />}
          />

          <LaunchCard
            index="02"
            title="MCP Integration"
            description="Connect Pactline to Claude, Cursor, Claude Code, and compatible Streamable HTTP agents with scoped developer API keys."
            capabilities="Streamable HTTP · 4 remote tools · Real-time audit"
            stat="search_providers · compare_models · run_inference · get_usage"
            cta="Open MCP Console"
            href="/app/settings/mcp"
            icon={<Plug size={18} />}
          />

          <LaunchCard
            index="03"
            title="Marketplace"
            description="Discover inference providers, inspect measured probe latencies, compare catalog model rates, and settle on Solana devnet."
            capabilities="Provider discovery · Model matrix · Devnet USDC"
            stat={`${configuredCount} of ${providerCount} providers configured`}
            cta="Explore Providers"
            href="/app/marketplace"
            icon={<Compass size={18} />}
          />
        </section>

        <section className="lp-sec lp-secondary" aria-label="Direct tools">
          <Link href="/app/gateway/playground" className="lp-sec-link">
            <div>
              <div className="lp-sec-link-title">Inference Playground</div>
              <div className="lp-sec-link-sub">Direct POST /api/inference prompt runner</div>
            </div>
            <ArrowRight size={14} />
          </Link>

          <Link href="/app/settlement" className="lp-sec-link">
            <div>
              <div className="lp-sec-link-title">USDC Settlement</div>
              <div className="lp-sec-link-sub">Solana devnet SPL balance verification</div>
            </div>
            <ArrowRight size={14} />
          </Link>

          <Link href="/app/intelligence" className="lp-sec-link">
            <div>
              <div className="lp-sec-link-title">Usage &amp; Analytics</div>
              <div className="lp-sec-link-sub">Measured p95 latency &amp; SLA guarantees</div>
            </div>
            <ArrowRight size={14} />
          </Link>

          <Link href="/app/settings/api-keys" className="lp-sec-link">
            <div>
              <div className="lp-sec-link-title">Settings &amp; Keys</div>
              <div className="lp-sec-link-sub">Server provider status &amp; wallet binding</div>
            </div>
            <ArrowRight size={14} />
          </Link>
        </section>
      </div>
    </div>
  );
}
