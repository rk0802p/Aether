import { useEffect, useState } from "react";
import { inputBus } from "../input/inputBus";

const STORAGE_KEY = "aether:onboarding-done";

const STEPS = [
  {
    title: "1. Raise your hand",
    body: "Enable the camera to see your hand skeleton, or move your mouse to explore.",
  },
  {
    title: "2. Pinch or point to interact",
    body: "Pinch to grab and move the product, or point & dwell (or click) to select.",
  },
  {
    title: "3. Swipe to switch rooms",
    body: "Swipe with an open palm (or press ← / →) to move between Showroom, Materials, and Studio.",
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

/**
 * 3-step skippable onboarding card that advances automatically on real
 * InputBus events and remembers completion in localStorage.
 */
export function Onboarding() {
  const [done, setDone] = useState<boolean>(readInitialDone);
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (done) return;

    const unsubscribe = inputBus.subscribe((event) => {
      setStep((current) => {
        if (current === 0 && (event.type === "tracking" && event.status === "found")) {
          return 1;
        }
        if (current === 1 && (event.type === "select" || event.type === "grab-start")) {
          return 2;
        }
        if (current === 2 && event.type === "room-change") {
          persistDone();
          setDone(true);
          return 2;
        }
        return current;
      });
    });

    return unsubscribe;
  }, [done]);

  if (done) return null;

  const currentStep = STEPS[step] ?? STEPS[0];

  const handleDismiss = (): void => {
    persistDone();
    setDone(true);
  };

  return (
    <aside
      className="fixed bottom-16 left-1/2 z-20 flex w-full max-w-md -translate-x-1/2 items-center justify-between gap-4 rounded-xl border border-neutral-800 bg-neutral-900/90 px-4 py-3 text-xs text-neutral-200 shadow-xl backdrop-blur"
      aria-label="Onboarding guide"
    >
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-cyan-300">{currentStep.title}</span>
          <span className="text-[11px] text-neutral-500">
            ({step + 1}/{STEPS.length})
          </span>
        </div>
        <p className="text-neutral-400">{currentStep.body}</p>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        {step < STEPS.length - 1 ? (
          <button
            type="button"
            onClick={() => {
              setStep((s) => Math.min(STEPS.length - 1, s + 1));
            }}
            className="rounded-md border border-neutral-700 bg-neutral-800 px-2.5 py-1 font-medium text-neutral-200 hover:bg-neutral-700 focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none"
          >
            Next
          </button>
        ) : null}
        <button
          type="button"
          onClick={handleDismiss}
          className="rounded-md px-2 py-1 text-neutral-400 hover:bg-neutral-800 hover:text-neutral-200 focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none"
        >
          Skip
        </button>
      </div>
    </aside>
  );
}
