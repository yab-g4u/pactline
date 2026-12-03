"use client";

import "./app-launchpad.css";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  FolderKanban,
  Plug,
  ShieldCheck,
} from "lucide-react";
import { loadStoredCases, verifyStoredAuditLog } from "@/lib/bidbox/client-store";
import { UploadAndAnalyzePanel } from "./bidbox/upload-analyze-panel";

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
            d[idx] = Math.round(79 + (116 - 79) * blend);
            d[idx + 1] = Math.round(93 + (128 - 93) * blend);
            d[idx + 2] = Math.round(224 + (255 - 224) * blend);
            d[idx + 3] = Math.round(62 + radial * 58);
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
  geminiConfigured,
  backendConfigured,
}: {
  geminiConfigured: boolean;
  backendConfigured: boolean;
}) {
  const [caseCount, setCaseCount] = useState(2);
  const [auditCount, setAuditCount] = useState(2);
  const [auditStatus, setAuditStatus] = useState("Verified");

  useEffect(() => {
    const loaded = loadStoredCases();
    setCaseCount(loaded.length);
    verifyStoredAuditLog().then(({ entries, result }) => {
      setAuditCount(entries.length);
      setAuditStatus(result.statusLabel);
    });
  }, []);

  return (
    <div className="lp-root">
      <div className="lp-wrap">
        <section className="lp-sec lp-hero">
          <div className="lp-kicker">
            <span>BidBox Review Desk</span>
            <span aria-hidden="true">/</span>
            <span className="lp-kicker-accent">
              {backendConfigured ? "Connected API" : "Sandbox Mode"}
            </span>
          </div>
          <h1>Prepare a cited review file.</h1>
          <p>
            BidBox reads tender documents, checks submitted bids against committee-locked criteria,
            computes price &amp; date math in code, and compiles a signed review pack. Committees decide;
            BidBox never ranks or recommends an award.
          </p>
        </section>

        <section className="lp-sec lp-grid" aria-label="Primary BidBox destinations">
          <LaunchCard
            index="01"
            title="Procurement Cases"
            description="Open tender evaluations or post-award contract reviews. Extract & lock requirements (Gate a), inspect verbatim page quotes, check arithmetic & price outliers, and export PDFs."
            capabilities="Cited quotes · Gate (a)(b)(c) · Deterministic math"
            stat={`${caseCount} active cases · Ethiopia (ETB) & Kenya (KES) profiles`}
            cta="Open Cases"
            href="/app/cases"
            icon={<FolderKanban size={18} />}
          />

          <LaunchCard
            index="02"
            title="Tamper-Evident Audit Log"
            description="Every gate sign-off, requirement lock, document upload, and AI finding is chained with SHA-256 digests. Run one-click integrity verification before closing any review."
            capabilities="SHA-256 chain · Human attribution · Tamper check"
            stat={`${auditCount} chained entries · Integrity: ${auditStatus}`}
            cta="Inspect Audit Log"
            href="/app/audit"
            icon={<ShieldCheck size={18} />}
          />

          <LaunchCard
            index="03"
            title="Integrations & Honesty Map"
            description="See what is Live vs Sandbox vs Planned. Configure BIDBOX_API_URL, review token pricing, inspect MCP config snippets, or embed the review panel via iframe."
            capabilities="Live status · MCP snippet · Embeddable panel"
            stat={geminiConfigured ? "Gemini extraction ready · Sandbox email not connected" : "Deterministic Sandbox · Add GEMINI_API_KEY to enable AI extraction"}
            cta="View Integrations"
            href="/app/integrations"
            icon={<Plug size={18} />}
          />
        </section>

        <section className="lp-sec" aria-label="Quick PDF and CSV upload and analysis">
          <UploadAndAnalyzePanel
            onAnalyzed={() => {
              const updated = loadStoredCases();
              setCaseCount(updated.length);
            }}
          />
        </section>

        <section className="lp-sec lp-secondary" aria-label="Quick links">
          <Link href="/app/cases/case-et-med-2026-041" className="lp-sec-link">
            <div>
              <div className="lp-sec-link-title">Medicine Tender Sample</div>
              <div className="lp-sec-link-sub">Synthetic MOE-MOH-2026-041 · 5 bids</div>
            </div>
            <ArrowRight size={14} />
          </Link>

          <Link href="/app/cases/case-post-award-2026-019" className="lp-sec-link">
            <div>
              <div className="lp-sec-link-title">Post-Award Contract Review</div>
              <div className="lp-sec-link-sub">Synthetic PA-2026-019 price &amp; delivery check</div>
            </div>
            <ArrowRight size={14} />
          </Link>

          <Link href="/app/glossary" className="lp-sec-link">
            <div>
              <div className="lp-sec-link-title">Words Explained</div>
              <div className="lp-sec-link-sub">Plain-language procurement &amp; technical glossary</div>
            </div>
            <ArrowRight size={14} />
          </Link>

          <Link href="/embed/review" className="lp-sec-link">
            <div>
              <div className="lp-sec-link-title">Embeddable Review Panel</div>
              <div className="lp-sec-link-sub">Iframe-safe committee review card view</div>
            </div>
            <ArrowRight size={14} />
          </Link>
        </section>
      </div>
    </div>
  );
}
