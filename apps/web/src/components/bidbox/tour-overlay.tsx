"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { X } from "lucide-react";
import { TOUR_STEPS, TOUR_TAB_EVENT } from "@/lib/bidbox/onboarding";

interface RectBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

function clamp(val: number, min: number, max: number) {
  return Math.max(min, Math.min(max, val));
}

export function TourOverlay({
  stepIndex,
  onNext,
  onBack,
  onPause,
  onSkip,
}: {
  stepIndex: number;
  onNext: () => void;
  onBack: () => void;
  onPause: () => void;
  onSkip: () => void;
}) {
  const pathname = usePathname() || "/app";
  const router = useRouter();
  const step = TOUR_STEPS[stepIndex] ?? TOUR_STEPS[0]!;
  const [targetRect, setTargetRect] = useState<RectBox | null>(null);
  const [viewport, setViewport] = useState({ w: 1280, h: 720 });

  const measure = useCallback(() => {
    setViewport({ w: window.innerWidth, h: window.innerHeight });
    const el = document.querySelector(step.selector) as HTMLElement | null;
    if (!el) {
      setTargetRect(null);
      return;
    }
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) {
      setTargetRect(null);
      return;
    }
    const pad = 6;
    setTargetRect({
      top: Math.max(4, r.top - pad),
      left: Math.max(4, r.left - pad),
      width: Math.min(window.innerWidth - 8, r.width + pad * 2),
      height: Math.min(window.innerHeight - 8, r.height + pad * 2),
    });
  }, [step.selector]);

  // Navigate to required route and switch workspace tab automatically
  useEffect(() => {
    const cleanPath = pathname.replace(/\/+$/, "") || "/app";
    const targetPath = step.route.replace(/\/+$/, "") || "/app";
    if (cleanPath !== targetPath) {
      router.push(targetPath);
    }

    const triggerTab = () => {
      if (step.tab) {
        window.dispatchEvent(
          new CustomEvent(TOUR_TAB_EVENT, { detail: { tab: step.tab } }),
        );
      }
    };

    triggerTab();
    const t1 = window.setTimeout(() => {
      triggerTab();
      const el = document.querySelector(step.selector) as HTMLElement | null;
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
      }
      measure();
    }, 180);
    const t2 = window.setTimeout(measure, 420);
    const t3 = window.setTimeout(measure, 750);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [step, pathname, router, measure]);

  useLayoutEffect(() => {
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [measure]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onPause();
      if (e.key === "ArrowRight") onNext();
      if (e.key === "ArrowLeft" && stepIndex > 0) onBack();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onPause, onNext, onBack, stepIndex]);

  const cardWidth = Math.min(368, viewport.w - 24);
  const estimatedHeight = 250;
  let cardTop = Math.max(16, (viewport.h - estimatedHeight) / 2);
  let cardLeft = Math.max(12, (viewport.w - cardWidth) / 2);

  if (targetRect) {
    const spaceBelow = viewport.h - (targetRect.top + targetRect.height);
    const spaceAbove = targetRect.top;
    const preferBottom = step.preferredPlacement !== "top";

    if (preferBottom && spaceBelow >= estimatedHeight + 16) {
      cardTop = targetRect.top + targetRect.height + 12;
      cardLeft = clamp(targetRect.left, 12, viewport.w - cardWidth - 12);
    } else if (spaceAbove >= estimatedHeight + 16) {
      cardTop = Math.max(12, targetRect.top - estimatedHeight - 12);
      cardLeft = clamp(targetRect.left, 12, viewport.w - cardWidth - 12);
    } else if (spaceBelow >= 170) {
      cardTop = Math.min(
        viewport.h - estimatedHeight - 12,
        targetRect.top + targetRect.height + 12,
      );
      cardLeft = clamp(targetRect.left, 12, viewport.w - cardWidth - 12);
    } else {
      cardTop = clamp(viewport.h - estimatedHeight - 16, 12, viewport.h - 200);
      cardLeft = Math.max(12, (viewport.w - cardWidth) / 2);
    }
  }

  const percent = Math.round((stepIndex / TOUR_STEPS.length) * 100);
  const isLast = stepIndex === TOUR_STEPS.length - 1;

  return (
    <>
      {targetRect ? (
        <div
          className="pa-tour-spotlight"
          style={{
            top: targetRect.top,
            left: targetRect.left,
            width: targetRect.width,
            height: targetRect.height,
          }}
          aria-hidden="true"
        />
      ) : (
        <div className="pa-tour-backdrop" aria-hidden="true" />
      )}

      <div
        className="pa-tour-card"
        role="dialog"
        aria-modal="false"
        aria-labelledby="pa-tour-title"
        style={{ top: cardTop, left: cardLeft }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
          <div>
            <span className="pa-kicker">
              Guided Tour · Step {stepIndex + 1} of {TOUR_STEPS.length}
            </span>
            <h3 id="pa-tour-title" style={{ fontSize: 16, fontWeight: 600, marginTop: 3, color: "var(--pa-fg)" }}>
              {step.title}
            </h3>
          </div>
          <button
            type="button"
            className="pa-icon-btn"
            aria-label="Pause tour"
            title="Pause tour (resume later from Help)"
            onClick={onPause}
          >
            <X size={14} />
          </button>
        </div>

        <div className="pa-progress-track">
          <div className="pa-progress-fill" style={{ width: `${percent}%` }} />
        </div>

        <p style={{ fontSize: 13, color: "var(--pa-t1)", lineHeight: 1.5 }}>
          {step.description}
        </p>

        <p
          style={{
            fontSize: 12,
            color: "var(--pa-t2)",
            background: "var(--pa-bg)",
            border: "1px solid var(--pa-line)",
            borderRadius: 4,
            padding: "7px 9px",
            lineHeight: 1.45,
          }}
        >
          <strong>Tip:</strong> {step.actionTip}
        </p>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 8,
            paddingTop: 2,
          }}
        >
          <div style={{ display: "flex", gap: 6 }}>
            <button
              type="button"
              className="pa-btn small"
              onClick={onBack}
              disabled={stepIndex === 0}
            >
              Back
            </button>
            <button
              type="button"
              className="pa-btn small"
              onClick={onSkip}
            >
              Skip
            </button>
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            {!isLast ? (
              <button type="button" className="pa-btn small" onClick={onPause}>
                Pause
              </button>
            ) : null}
            <button type="button" className="pa-btn small primary" onClick={onNext}>
              {isLast ? "Finish Tour" : "Next"}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
