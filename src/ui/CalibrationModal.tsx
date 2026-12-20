import { useEffect, useRef, useState } from "react";
import {
  deriveExtensionCalibration,
  derivePinchCalibration,
  saveCalibration,
} from "../calibration";
import { createGestureConfig } from "../gestures/config";
import { dist2, FINGER_JOINTS, pinchRatio } from "../gestures/geometry";
import type { TrackedHand } from "../tracking/types";
import { useFocusTrap } from "./useFocusTrap";

const HOLD_DURATION_MS = 1500;
const WARMUP_DISCARD_MS = 400;
const METER_MAX_RATIO = 0.8;

const DEFAULT_CFG = createGestureConfig();

export type CalibrationModalProps = {
  open: boolean;
  handsRef: React.RefObject<TrackedHand[]>;
  onApply: (
    pinchEnter: number,
    pinchExit: number,
    extendedMargin?: number,
  ) => void;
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
  const extensionSamplesRef = useRef<number[]>([]);
  const meterFillRef = useRef<HTMLDivElement | null>(null);
  const ratioTextRef = useRef<HTMLSpanElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(dialogRef, open);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose, open]);

  useEffect(() => {
    if (!open) return;
    setPhase("open");
    setProgress(0);
    setMessage(null);
    openSamplesRef.current = [];
    closedSamplesRef.current = [];
    extensionSamplesRef.current = [];

    let currentPhase: "open" | "pinch" = "open";
    let phaseStartMs: number | null = null;
    let rafId = 0;

    const tick = (now: number): void => {
      const hand = handsRef.current[0];
      if (!hand) {
        phaseStartMs = null;
        setProgress(0);
        if (meterFillRef.current) meterFillRef.current.style.width = "0%";
        if (ratioTextRef.current) ratioTextRef.current.textContent = "--";
        rafId = requestAnimationFrame(tick);
        return;
      }

      const liveRatio = pinchRatio(hand.landmarks);
      if (meterFillRef.current) {
        const pct = Math.min(100, Math.max(0, (liveRatio / METER_MAX_RATIO) * 100));
        meterFillRef.current.style.width = `${pct.toFixed(1)}%`;
      }
      if (ratioTextRef.current) {
        ratioTextRef.current.textContent = liveRatio.toFixed(2);
      }

      if (phaseStartMs === null) {
        phaseStartMs = now;
      }
      const elapsed = now - phaseStartMs;
      setProgress(Math.min(1, elapsed / HOLD_DURATION_MS));

      if (elapsed >= WARMUP_DISCARD_MS) {
        if (currentPhase === "open") {
          openSamplesRef.current.push(liveRatio);
          const wrist = hand.landmarks[0];
          const tip = hand.landmarks[FINGER_JOINTS.index[0]];
          const pip = hand.landmarks[FINGER_JOINTS.index[1]];
          if (wrist && tip && pip) {
            const pipDist = dist2(pip, wrist);
            if (pipDist > 1e-4) {
              extensionSamplesRef.current.push(dist2(tip, wrist) / pipDist);
            }
          }
        } else {
          closedSamplesRef.current.push(liveRatio);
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
            const extendedMargin = deriveExtensionCalibration(
              extensionSamplesRef.current,
            ) ?? undefined;
            saveCalibration(result.pinchEnter, result.pinchExit, extendedMargin);
            onApply(result.pinchEnter, result.pinchExit, extendedMargin);
            setPhase("done");
            setMessage(
              `Calibrated: enter=${result.pinchEnter.toFixed(2)}, exit=${result.pinchExit.toFixed(2)}${extendedMargin ? `, ext=${extendedMargin.toFixed(2)}` : ""}`,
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

  const stepIndex = phase === "open" ? 0 : phase === "pinch" ? 1 : 2;
  const enterPct = (DEFAULT_CFG.PINCH_ENTER / METER_MAX_RATIO) * 100;
  const exitPct = (DEFAULT_CFG.PINCH_EXIT / METER_MAX_RATIO) * 100;

  return (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-40 flex items-center justify-center bg-[var(--color-ink)]/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Pinch calibration"
    >
      <div className="w-full max-w-sm space-y-4 rounded-[var(--radius-panel)] border border-[var(--color-hairline)] bg-[var(--color-glass-dark)] p-5 text-sm text-[var(--color-paper)] shadow-[var(--shadow-panel)] backdrop-blur-[18px]">
        <div className="flex items-center justify-between">
          <div>
            <p className="font-mono text-[10px] tracking-[0.14em] text-[var(--color-paper-dim)] uppercase">
              Calibration
            </p>
            <h2 className="text-base font-semibold tracking-tight text-[var(--color-paper)]">
              Pinch Calibration
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close pinch calibration"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[var(--color-paper-dim)] transition hover:bg-white/5 hover:text-[var(--color-paper)] focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M4 4l8 8M12 4l-8 8"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>

        {/* 3-step tracker */}
        <div className="flex items-center gap-1.5" aria-label="Calibration steps">
          {["Open palm", "Hold pinch", "Applied"].map((label, idx) => (
            <div key={label} className="flex-1 space-y-1">
              <div
                className={`h-1 rounded-full transition-colors duration-[280ms] ease-[var(--ease-aether)] ${
                  idx < stepIndex
                    ? "bg-[var(--color-quality-good)]"
                    : idx === stepIndex
                      ? "bg-[var(--color-accent)]"
                      : "bg-white/15"
                }`}
              />
              <p className="font-mono text-[9px] tracking-[0.06em] text-[var(--color-paper-dim)] uppercase">
                0{idx + 1} {label}
              </p>
            </div>
          ))}
        </div>

        {phase === "open" && (
          <p className="text-xs leading-relaxed text-[var(--color-paper-dim)]">
            Hold your hand <strong className="text-[var(--color-paper)]">open wide</strong> in front
            of the camera for 1.5 seconds.
          </p>
        )}
        {phase === "pinch" && (
          <p className="text-xs leading-relaxed text-[var(--color-accent)]">
            Now hold a <strong className="text-[var(--color-paper)]">pinch</strong> (thumb + index
            touching) for 1.5 seconds.
          </p>
        )}
        {(phase === "done" || phase === "error") && (
          <p
            role="status"
            className={`font-mono text-xs ${
              phase === "done" ? "text-[var(--color-quality-good)]" : "text-[var(--color-rose)]"
            }`}
          >
            {message}
          </p>
        )}

        {/* Live pinch-distance meter with enter/exit markers */}
        {(phase === "open" || phase === "pinch") && (
          <div className="space-y-2 rounded-xl border border-[var(--color-hairline)] bg-[var(--color-ink)]/60 p-3">
            <div className="flex items-center justify-between font-mono text-[10px] tabular-nums">
              <span className="tracking-[0.08em] text-[var(--color-paper-dim)] uppercase">
                Live pinch distance
              </span>
              <span ref={ratioTextRef} className="text-[var(--color-paper)]">
                --
              </span>
            </div>
            <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                ref={meterFillRef}
                className="h-full rounded-full bg-[var(--color-sky)]"
                style={{ width: "0%" }}
              />
              <div
                title={`Enter threshold (${DEFAULT_CFG.PINCH_ENTER.toFixed(2)})`}
                className="absolute inset-y-0 w-0.5 bg-[var(--color-accent)]"
                style={{ left: `${enterPct.toFixed(1)}%` }}
              />
              <div
                title={`Exit threshold (${DEFAULT_CFG.PINCH_EXIT.toFixed(2)})`}
                className="absolute inset-y-0 w-0.5 bg-[var(--color-rose)]"
                style={{ left: `${exitPct.toFixed(1)}%` }}
              />
            </div>
            <div className="flex justify-between font-mono text-[9px] text-[var(--color-paper-dim)] tabular-nums">
              <span>enter {DEFAULT_CFG.PINCH_ENTER.toFixed(2)}</span>
              <span>exit {DEFAULT_CFG.PINCH_EXIT.toFixed(2)}</span>
            </div>

            <div className="pt-1">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full bg-[var(--color-accent)] transition-[width] duration-75"
                  style={{ width: `${(progress * 100).toFixed(0)}%` }}
                />
              </div>
            </div>
          </div>
        )}

        {(phase === "done" || phase === "error") && (
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] w-full rounded-xl bg-[var(--color-accent)] py-2 text-xs font-semibold text-[var(--color-ink)] transition hover:opacity-90 focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none"
          >
            Done
          </button>
        )}
      </div>
    </div>
  );
}
