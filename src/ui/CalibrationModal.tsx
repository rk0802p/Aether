import { useEffect, useRef, useState } from "react";
import {
  derivePinchCalibration,
  saveCalibration,
} from "../calibration";
import { pinchRatio } from "../gestures/geometry";
import type { TrackedHand } from "../tracking/types";

const HOLD_DURATION_MS = 1500;
const WARMUP_DISCARD_MS = 400;

export type CalibrationModalProps = {
  open: boolean;
  handsRef: React.RefObject<TrackedHand[]>;
  onApply: (pinchEnter: number, pinchExit: number) => void;
  onClose: () => void;
};

type Phase = "open" | "pinch" | "done" | "error";

/**
 * Guided 2-step personal pinch calibration modal:
 * 1) Hold open hand wide for 1.5s, 2) Hold pinch for 1.5s (discarding first 400ms).
 */
export function CalibrationModal({
  open,
  handsRef,
  onApply,
  onClose,
}: CalibrationModalProps) {
  const [phase, setPhase] = useState<Phase>("open");
  const [progress, setProgress] = useState(0);
  const [message, setMessage] = useState<string | null>(null);

  const openSamplesRef = useRef<number[]>([]);
  const closedSamplesRef = useRef<number[]>([]);

  useEffect(() => {
    if (!open) return;
    setPhase("open");
    setProgress(0);
    setMessage(null);
    openSamplesRef.current = [];
    closedSamplesRef.current = [];

    let currentPhase: "open" | "pinch" = "open";
    let phaseStartMs: number | null = null;
    let rafId = 0;

    const tick = (now: number): void => {
      const hand = handsRef.current[0];
      if (!hand) {
        phaseStartMs = null;
        setProgress(0);
        rafId = requestAnimationFrame(tick);
        return;
      }

      if (phaseStartMs === null) {
        phaseStartMs = now;
      }
      const elapsed = now - phaseStartMs;
      setProgress(Math.min(1, elapsed / HOLD_DURATION_MS));

      if (elapsed >= WARMUP_DISCARD_MS) {
        const ratio = pinchRatio(hand.landmarks);
        if (currentPhase === "open") {
          openSamplesRef.current.push(ratio);
        } else {
          closedSamplesRef.current.push(ratio);
        }
      }

      if (elapsed >= HOLD_DURATION_MS) {
        if (currentPhase === "open") {
          currentPhase = "pinch";
          phaseStartMs = null;
          setPhase("pinch");
          setProgress(0);
        } else {
          const result = derivePinchCalibration(
            openSamplesRef.current,
            closedSamplesRef.current,
          );
          if (result.ok) {
            saveCalibration(result.pinchEnter, result.pinchExit);
            onApply(result.pinchEnter, result.pinchExit);
            setPhase("done");
            setMessage(
              `Calibrated: enter=${result.pinchEnter.toFixed(2)}, exit=${result.pinchExit.toFixed(2)}`,
            );
          } else {
            setPhase("error");
            setMessage(result.reason);
          }
          return;
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
    };
  }, [handsRef, onApply, open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-neutral-950/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Pinch calibration"
    >
      <div className="w-full max-w-sm space-y-4 rounded-2xl border border-neutral-800 bg-neutral-900 p-5 text-sm text-neutral-200 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-neutral-100">Pinch Calibration</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded px-2 py-0.5 text-xs text-neutral-400 hover:bg-neutral-800 hover:text-neutral-100"
          >
            Close
          </button>
        </div>

        {phase === "open" && (
          <p className="text-xs text-neutral-300">
            Step 1/2: Hold your hand <strong>open wide</strong> in front of the camera for 1.5 seconds.
          </p>
        )}
        {phase === "pinch" && (
          <p className="text-xs text-amber-300">
            Step 2/2: Now hold a <strong>pinch</strong> (thumb + index touching) for 1.5 seconds.
          </p>
        )}
        {(phase === "done" || phase === "error") && (
          <p className={`text-xs ${phase === "done" ? "text-emerald-300" : "text-amber-300"}`}>
            {message}
          </p>
        )}

        {(phase === "open" || phase === "pinch") && (
          <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-800">
            <div
              className="h-full bg-cyan-400 transition-[width] duration-75"
              style={{ width: `${(progress * 100).toFixed(0)}%` }}
            />
          </div>
        )}

        {(phase === "done" || phase === "error") && (
          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-lg bg-cyan-500/20 py-1.5 text-xs font-medium text-cyan-200 hover:bg-cyan-500/30"
          >
            Done
          </button>
        )}
      </div>
    </div>
  );
}
