"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Circle,
  Play,
  RotateCcw,
  X,
} from "lucide-react";
import { loadStoredCases } from "@/lib/bidbox/client-store";
import {
  FIRST_TENDER_WALKTHROUGH,
  inferWalkthroughCompletion,
  STATUS_EXPLANATIONS,
  TOUR_STEPS,
  TOUR_TAB_EVENT,
  type OnboardingState,
} from "@/lib/bidbox/onboarding";

const GUIDE_STATUS_LIST = [
  "Needs review",
  "Verified",
  "Disputed",
  "Clarification required",
  "Not applicable",
  "Resolved",
  "Complete",
  "Partial",
] as const;

export function GettingStartedDrawer({
  state,
  onClose,
  onStartTour,
  onResumeTour,
  onRestartTour,
  onToggleWalkthroughStep,
  onResetAll,
}: {
  state: OnboardingState;
  onClose: () => void;
  onStartTour: () => void;
  onResumeTour: () => void;
  onRestartTour: () => void;
  onToggleWalkthroughStep: (id: string) => void;
  onResetAll: () => void;
}) {
  const router = useRouter();
  const [section, setSection] = useState<"walkthrough" | "statuses">("walkthrough");
  const [inferredDone, setInferredDone] = useState<Set<string>>(new Set());

  useEffect(() => {
    setInferredDone(inferWalkthroughCompletion(loadStoredCases()));
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const manualSet = new Set(state.completedWalkthroughIds);
  const completedCount = FIRST_TENDER_WALKTHROUGH.filter(
    (s) => manualSet.has(s.id) || inferredDone.has(s.id),
  ).length;
  const pct = Math.round((completedCount / FIRST_TENDER_WALKTHROUGH.length) * 100);
  const tourPct = Math.round(
    (Math.min(state.completedTourSteps.length, TOUR_STEPS.length) / TOUR_STEPS.length) * 100,
  );

  function goToStep(targetRoute: string, tab?: string) {
    onClose();
    router.push(targetRoute);
    if (tab) {
      window.setTimeout(() => {
        window.dispatchEvent(new CustomEvent(TOUR_TAB_EVENT, { detail: { tab } }));
      }, 220);
    }
  }

  return (
    <div
      className="pa-drawer-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Getting Started Guide"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="pa-drawer-panel" style={{ width: "min(560px, 100vw)" }}>
        <div className="pa-drawer-head">
          <div>
            <span className="pa-kicker">Help &amp; Onboarding</span>
            <h2 style={{ fontSize: 19, fontWeight: 500, marginTop: 4 }}>
              Getting Started Guide
            </h2>
            <p style={{ fontSize: 12.5, color: "var(--pa-t2)", marginTop: 2 }}>
              Practical instructions for completing your first pharmaceutical tender evaluation.
            </p>
          </div>
          <button
            type="button"
            className="pa-icon-btn"
            aria-label="Close Getting Started Guide"
            onClick={onClose}
          >
            <X size={15} />
          </button>
        </div>

        <div className="pa-drawer-body">
          {/* Interactive Tour Summary Card */}
          <div className="pa-section-panel" style={{ padding: 14, gap: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <div>
                <span className="pa-kicker">Interactive Product Tour</span>
                <div style={{ fontSize: 14, fontWeight: 500, marginTop: 2 }}>
                  {state.tourCompleted
                    ? "Tour completed"
                    : state.tourPaused
                      ? `Paused at step ${state.tourStepIndex + 1} of ${TOUR_STEPS.length}`
                      : "Explore the live workspace step by step"}
                </div>
              </div>
              <span className="pa-num" style={{ fontSize: 11.5, color: "var(--pa-mute)" }}>
                {state.tourCompleted ? "100%" : `${tourPct}%`}
              </span>
            </div>

            <div className="pa-progress-track">
              <div
                className={`pa-progress-fill${state.tourCompleted ? " is-ok" : ""}`}
                style={{ width: `${state.tourCompleted ? 100 : tourPct}%` }}
              />
            </div>

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {state.tourPaused ? (
                <button type="button" className="pa-btn small primary" onClick={onResumeTour}>
                  <Play size={12.5} />
                  Resume Tour
                </button>
              ) : (
                <button type="button" className="pa-btn small primary" onClick={onStartTour}>
                  <Play size={12.5} />
                  {state.tourCompleted ? "Restart Tour" : "Start Guided Tour"}
                </button>
              )}
              {state.tourPaused || state.completedTourSteps.length > 0 ? (
                <button type="button" className="pa-btn small" onClick={onRestartTour}>
                  <RotateCcw size={12.5} />
                  Start Over
                </button>
              ) : null}
            </div>
          </div>

          {/* Human Verification Reminder */}
          <div
            style={{
              border: "1px solid var(--pa-line)",
              borderLeft: "3px solid var(--pa-ac)",
              borderRadius: 6,
              padding: "10px 12px",
              background: "var(--pa-bg)",
              fontSize: 12.5,
              color: "var(--pa-t1)",
              lineHeight: 1.5,
            }}
          >
            <strong>Committee control:</strong> Any AI-assisted reading or finding requires
            human verification against the verbatim document quote. BidBox{" "}
            <strong>never selects, ranks, or recommends a winning bidder</strong>.
          </div>

          <div className="pa-filter-tabs" style={{ marginBottom: 0 }}>
            <button
              type="button"
              className={`pa-filter-tab${section === "walkthrough" ? " is-active" : ""}`}
              onClick={() => setSection("walkthrough")}
            >
              First Tender Walkthrough{" "}
              <span className="pa-ws-count">
                {completedCount}/{FIRST_TENDER_WALKTHROUGH.length}
              </span>
            </button>
            <button
              type="button"
              className={`pa-filter-tab${section === "statuses" ? " is-active" : ""}`}
              onClick={() => setSection("statuses")}
            >
              Status Reference
            </button>
          </div>

          {section === "walkthrough" ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12, color: "var(--pa-t2)" }}>
                <span>Checklist progress (saved automatically)</span>
                <span className="pa-num">{pct}% complete</span>
              </div>
              <div className="pa-progress-track">
                <div
                  className={`pa-progress-fill${pct === 100 ? " is-ok" : ""}`}
                  style={{ width: `${pct}%` }}
                />
              </div>

              {FIRST_TENDER_WALKTHROUGH.map((step) => {
                const isDone = manualSet.has(step.id) || inferredDone.has(step.id);
                return (
                  <div
                    key={step.id}
                    className={`pa-guide-step${isDone ? " is-done" : ""}`}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        gap: 8,
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => onToggleWalkthroughStep(step.id)}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 8,
                          background: "transparent",
                          border: 0,
                          padding: 0,
                          textAlign: "left",
                          cursor: "pointer",
                          color: "var(--pa-fg)",
                          fontWeight: 500,
                          fontSize: 13.5,
                        }}
                      >
                        {isDone ? (
                          <CheckCircle2 size={15} style={{ color: "var(--pa-ok)", flexShrink: 0 }} />
                        ) : (
                          <Circle size={15} style={{ color: "var(--pa-mute)", flexShrink: 0 }} />
                        )}
                        <span>{step.title}</span>
                      </button>

                      <button
                        type="button"
                        className="pa-btn small"
                        onClick={() => goToStep(step.targetRoute, step.tab)}
                      >
                        Open
                        <ArrowRight size={12} />
                      </button>
                    </div>
                    <p style={{ fontSize: 12.5, color: "var(--pa-t2)", paddingLeft: 23, lineHeight: 1.45 }}>
                      {step.whatToDo}
                    </p>
                  </div>
                );
              })}
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column" }}>
              {GUIDE_STATUS_LIST.map((key, idx) => (
                <div
                  key={key}
                  style={{
                    padding: "10px 0",
                    borderTop: idx === 0 ? "none" : "1px solid var(--pa-line)",
                    display: "flex",
                    flexDirection: "column",
                    gap: 4,
                  }}
                >
                  <div>
                    <span
                      className={
                        key === "Verified" || key === "Resolved" || key === "Complete"
                          ? "pa-badge ok"
                          : key === "Disputed"
                            ? "pa-badge bad"
                            : key === "Not applicable"
                              ? "pa-badge"
                              : "pa-badge warn"
                      }
                    >
                      {key}
                    </span>
                  </div>
                  <p style={{ fontSize: 12.5, color: "var(--pa-t2)", lineHeight: 1.5 }}>
                    {STATUS_EXPLANATIONS[key]}
                  </p>
                </div>
              ))}
            </div>
          )}

          <div
            className="pa-row-divider"
            style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}
          >
            <span style={{ fontSize: 11.5, color: "var(--pa-mute)" }}>
              Completed steps are remembered in this browser.
            </span>
            <button
              type="button"
              className="pa-btn small"
              onClick={onResetAll}
            >
              Reset guide progress
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
