"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { Play, X } from "lucide-react";
import {
  DEFAULT_ONBOARDING_STATE,
  loadOnboardingState,
  ONBOARDING_EVENT,
  saveOnboardingState,
  TOUR_STEPS,
  WORKFLOW_SUMMARY_STEPS,
  type OnboardingState,
} from "@/lib/bidbox/onboarding";
import { GettingStartedDrawer } from "./getting-started-drawer";
import { TourOverlay } from "./tour-overlay";

interface OnboardingContextValue {
  state: OnboardingState;
  ready: boolean;
  openGuide: () => void;
  closeGuide: () => void;
  startTour: () => void;
  resumeTour: () => void;
  restartTour: () => void;
  resetAll: () => void;
}

const OnboardingContext = createContext<OnboardingContextValue | null>(null);

export function useOnboarding(): OnboardingContextValue {
  const ctx = useContext(OnboardingContext);
  if (!ctx) {
    return {
      state: DEFAULT_ONBOARDING_STATE,
      ready: false,
      openGuide: () => {},
      closeGuide: () => {},
      startTour: () => {},
      resumeTour: () => {},
      restartTour: () => {},
      resetAll: () => {},
    };
  }
  return ctx;
}

export function OnboardingProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<OnboardingState>(DEFAULT_ONBOARDING_STATE);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const initial = loadOnboardingState();
    setState(initial);
    setReady(true);

    const onSync = (e: Event) => {
      const custom = e as CustomEvent<OnboardingState>;
      if (custom.detail) setState(custom.detail);
    };
    window.addEventListener(ONBOARDING_EVENT, onSync);
    return () => window.removeEventListener(ONBOARDING_EVENT, onSync);
  }, []);

  const commit = useCallback((updater: (prev: OnboardingState) => OnboardingState) => {
    setState((prev) => {
      const next = updater(prev);
      saveOnboardingState(next);
      return next;
    });
  }, []);

  const openGuide = useCallback(() => {
    commit((prev) => ({ ...prev, guideOpen: true, tourActive: false }));
  }, [commit]);

  const closeGuide = useCallback(() => {
    commit((prev) => ({ ...prev, guideOpen: false }));
  }, [commit]);

  const startTour = useCallback(() => {
    commit((prev) => ({
      ...prev,
      hasSeenWelcome: true,
      welcomeSkipped: false,
      guideOpen: false,
      tourActive: true,
      tourPaused: false,
      tourStepIndex: prev.tourCompleted ? 0 : prev.tourStepIndex,
      tourCompleted: false,
    }));
  }, [commit]);

  const resumeTour = useCallback(() => {
    commit((prev) => ({
      ...prev,
      hasSeenWelcome: true,
      guideOpen: false,
      tourActive: true,
      tourPaused: false,
    }));
  }, [commit]);

  const restartTour = useCallback(() => {
    commit((prev) => ({
      ...prev,
      hasSeenWelcome: true,
      welcomeSkipped: false,
      guideOpen: false,
      tourActive: true,
      tourPaused: false,
      tourStepIndex: 0,
      completedTourSteps: [],
      tourCompleted: false,
    }));
  }, [commit]);

  const skipWelcome = useCallback(() => {
    commit((prev) => ({
      ...prev,
      hasSeenWelcome: true,
      welcomeSkipped: true,
    }));
  }, [commit]);

  const openChecklistFromWelcome = useCallback(() => {
    commit((prev) => ({
      ...prev,
      hasSeenWelcome: true,
      guideOpen: true,
    }));
  }, [commit]);

  const handleTourNext = useCallback(() => {
    commit((prev) => {
      const currentStep = TOUR_STEPS[prev.tourStepIndex];
      const completedSet = new Set(prev.completedTourSteps);
      if (currentStep) completedSet.add(currentStep.id);

      if (prev.tourStepIndex >= TOUR_STEPS.length - 1) {
        return {
          ...prev,
          completedTourSteps: Array.from(completedSet),
          tourActive: false,
          tourPaused: false,
          tourCompleted: true,
          tourStepIndex: 0,
        };
      }
      return {
        ...prev,
        completedTourSteps: Array.from(completedSet),
        tourStepIndex: prev.tourStepIndex + 1,
      };
    });
  }, [commit]);

  const handleTourBack = useCallback(() => {
    commit((prev) => ({
      ...prev,
      tourStepIndex: Math.max(0, prev.tourStepIndex - 1),
    }));
  }, [commit]);

  const handleTourPause = useCallback(() => {
    commit((prev) => ({
      ...prev,
      tourActive: false,
      tourPaused: true,
    }));
  }, [commit]);

  const handleTourSkip = useCallback(() => {
    commit((prev) => ({
      ...prev,
      hasSeenWelcome: true,
      welcomeSkipped: true,
      tourActive: false,
      tourPaused: false,
    }));
  }, [commit]);

  const handleToggleWalkthrough = useCallback(
    (id: string) => {
      commit((prev) => {
        const set = new Set(prev.completedWalkthroughIds);
        if (set.has(id)) {
          set.delete(id);
        } else {
          set.add(id);
        }
        return { ...prev, completedWalkthroughIds: Array.from(set) };
      });
    },
    [commit],
  );

  const resetAll = useCallback(() => {
    commit(() => ({
      ...DEFAULT_ONBOARDING_STATE,
      hasSeenWelcome: false,
    }));
  }, [commit]);

  const showWelcome = ready && !state.hasSeenWelcome && !state.tourActive && !state.guideOpen;

  return (
    <OnboardingContext.Provider
      value={{
        state,
        ready,
        openGuide,
        closeGuide,
        startTour,
        resumeTour,
        restartTour,
        resetAll,
      }}
    >
      {children}

      {/* First-time Welcome Modal */}
      {showWelcome ? (
        <div
          className="pa-modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pa-welcome-title"
        >
          <div className="pa-modal-panel" style={{ width: "min(620px, 100%)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
              <div>
                <span className="pa-kicker">Welcome to BidBox</span>
                <h2 id="pa-welcome-title" style={{ fontSize: 22, fontWeight: 500, marginTop: 4 }}>
                  Evidence-first procurement evaluation
                </h2>
              </div>
              <button
                type="button"
                className="pa-icon-btn"
                aria-label="Skip welcome message"
                onClick={skipWelcome}
              >
                <X size={15} />
              </button>
            </div>

            <p style={{ fontSize: 13.5, color: "var(--pa-t1)", lineHeight: 1.55 }}>
              BidBox helps pharmaceutical procurement committees check official tender criteria,
              organize bidder submissions, run exact arithmetic and date checks, and verify every
              finding against verbatim document evidence. It{" "}
              <strong>never selects, ranks, or recommends a winning bidder</strong>.
            </p>

            <div>
              <span className="pa-kicker" style={{ display: "block", marginBottom: 8 }}>
                Evaluation Workflow
              </span>
              <div className="pa-welcome-flow">
                {WORKFLOW_SUMMARY_STEPS.map((label, idx) => (
                  <span key={label} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                    <span className="pa-welcome-chip">
                      {idx + 1}. {label}
                    </span>
                    {idx < WORKFLOW_SUMMARY_STEPS.length - 1 ? (
                      <span className="pa-welcome-arrow" aria-hidden="true">
                        →
                      </span>
                    ) : null}
                  </span>
                ))}
              </div>
            </div>

            <p style={{ fontSize: 12.5, color: "var(--pa-mute)", lineHeight: 1.5 }}>
              You can pause, skip, or revisit this guide anytime using the <strong>Help</strong>{" "}
              button in the top navigation bar.
            </p>

            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 10,
                flexWrap: "wrap",
                paddingTop: 4,
              }}
            >
              <button
                type="button"
                onClick={skipWelcome}
                style={{
                  background: "transparent",
                  border: 0,
                  padding: "6px 2px",
                  fontSize: 12.5,
                  color: "var(--pa-t2)",
                  cursor: "pointer",
                  textDecoration: "underline",
                  textUnderlineOffset: 3,
                }}
              >
                Skip for now
              </button>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="pa-btn"
                  onClick={openChecklistFromWelcome}
                >
                  Open Walkthrough
                </button>
                <button
                  type="button"
                  className="pa-btn primary"
                  onClick={startTour}
                >
                  <Play size={13.5} />
                  Start Guided Tour
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Interactive Real-Element Tour */}
      {ready && state.tourActive ? (
        <TourOverlay
          stepIndex={state.tourStepIndex}
          onNext={handleTourNext}
          onBack={handleTourBack}
          onPause={handleTourPause}
          onSkip={handleTourSkip}
        />
      ) : null}

      {/* Persistent Getting Started Drawer */}
      {ready && state.guideOpen ? (
        <GettingStartedDrawer
          state={state}
          onClose={closeGuide}
          onStartTour={startTour}
          onResumeTour={resumeTour}
          onRestartTour={restartTour}
          onToggleWalkthroughStep={handleToggleWalkthrough}
          onResetAll={resetAll}
        />
      ) : null}

      {/* Unobtrusive Resume Bar when Tour is Paused */}
      {ready && state.tourPaused && !state.tourActive && !state.guideOpen ? (
        <div className="pa-tour-resume" role="status" aria-live="polite">
          <span>
            Tour paused ({state.tourStepIndex + 1}/{TOUR_STEPS.length})
          </span>
          <div style={{ display: "inline-flex", gap: 6 }}>
            <button type="button" className="pa-btn small primary" onClick={resumeTour}>
              Resume
            </button>
            <button
              type="button"
              className="pa-icon-btn"
              style={{ width: 26, height: 26 }}
              aria-label="Dismiss paused tour bar"
              onClick={handleTourSkip}
            >
              <X size={13} />
            </button>
          </div>
        </div>
      ) : null}
    </OnboardingContext.Provider>
  );
}
