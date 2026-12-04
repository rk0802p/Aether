import { useEffect, useState } from "react";
import { inputBus } from "../input/inputBus";
import { useUiStore } from "../store/uiStore";

const STORAGE_KEY = "aether:onboarding-done";

const STEPS = [
  {
    title: "Lift your hand",
    body: "Enable the camera to see your skeleton, or move your mouse to explore.",
  },
  {
    title: "Pinch or point to interact",
    body: "Pinch to grab and move the sneaker, or point & dwell (or click) to select.",
  },
  {
    title: "Swipe to switch rooms",
    body: "Swipe with an open palm (or press ← / →) to climb between the three skies.",
  },
] as const;

function readInitialDone(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function persistDone(): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, "1");
  } catch {
    // Ignore storage errors in restricted contexts.
  }
}

function StepGlyph({ step }: { step: number }) {
  if (step === 0) {
    return (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--color-sky)" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M18 11V6a2 2 0 0 0-4 0v4" />
        <path d="M14 10V4a2 2 0 0 0-4 0v6" />
        <path d="M10 10.5V6a2 2 0 0 0-4 0v8" />
        <path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" />
      </svg>
    );
  }
  if (step === 1) {
    return (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--color-accent)" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="9" r="3" />
        <path d="M12 12v8" />
        <path d="M8 16l4 4 4-4" />
      </svg>
    );
  }
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--color-gesture-open)" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12h14" />
      <path d="m13 6 6 6-6 6" />
    </svg>
  );
}

/**
 * 3-step skippable onboarding card with altitude-style tick tracker and
 * brief "Nice." confirmation before advancing on real InputBus events.
 */
export function Onboarding() {
  const [done, setDone] = useState<boolean>(readInitialDone);
  const [step, setStep] = useState(0);
  const [celebrating, setCelebrating] = useState(false);
  const qualityTier = useUiStore((state) => state.qualityTier);

  useEffect(() => {
    if (done || celebrating) return;

    const advance = (nextStep: number, complete = false): void => {
      setCelebrating(true);
      window.setTimeout(() => {
        setCelebrating(false);
        if (complete) {
          persistDone();
          setDone(true);
        } else {
          setStep(nextStep);
        }
      }, 600);
    };

    const unsubscribe = inputBus.subscribe((event) => {
      if (step === 0 && event.type === "tracking" && event.status === "found") {
        advance(1);
      } else if (step === 1 && (event.type === "select" || event.type === "grab-start")) {
        advance(2);
      } else if (step === 2 && event.type === "room-change") {
        advance(2, true);
      }
    });

    return unsubscribe;
  }, [done, step, celebrating]);

  if (done) return null;

  const currentStep = STEPS[step] ?? STEPS[0];
  const glassClass =
    qualityTier === "low"
      ? "bg-[var(--color-glass-dark)]"
      : qualityTier === "medium"
        ? "bg-[var(--color-glass)] backdrop-blur-sm"
        : "bg-[var(--color-glass)] backdrop-blur-[18px]";

  const handleDismiss = (): void => {
    persistDone();
    setDone(true);
  };

  return (
    <aside
      className={`fixed bottom-28 left-1/2 z-20 flex w-[92vw] max-w-md -translate-x-1/2 items-center justify-between gap-4 rounded-[var(--radius-panel)] border border-[var(--color-hairline)] px-4 py-3 text-xs text-[var(--color-paper)] sm:bottom-32 ${glassClass}`}
      aria-label="Onboarding guide"
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5 shrink-0">
          <StepGlyph step={step} />
        </div>
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-[var(--color-accent)]">
              {celebrating ? "Nice." : currentStep.title}
            </span>
            <div className="flex items-center gap-1" aria-hidden="true">
              {STEPS.map((s, i) => (
                <span
                  key={s.title}
                  className={`h-1.5 w-1.5 border ${
                    i <= step
                      ? "border-[var(--color-accent)] bg-[var(--color-accent)]"
                      : "border-[var(--color-hairline)]"
                  }`}
                />
              ))}
            </div>
          </div>
          <p className="text-[var(--color-paper-dim)]">{currentStep.body}</p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {step < STEPS.length - 1 && (
          <button
            type="button"
            onClick={() => {
              setStep((s) => Math.min(STEPS.length - 1, s + 1));
            }}
            className="rounded-lg border border-[var(--color-hairline)] bg-white/5 px-2.5 py-1 font-medium text-[var(--color-paper)] hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none"
          >
            Next
          </button>
        )}
        <button
          type="button"
          onClick={handleDismiss}
          className="rounded-lg px-2 py-1 text-[var(--color-paper-dim)] hover:bg-white/10 hover:text-[var(--color-paper)] focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none"
        >
          Skip
        </button>
      </div>
    </aside>
  );
}
