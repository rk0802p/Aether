import { useEffect, useRef } from "react";
import { handStore, type GestureLabel } from "../store/handStore";
import { useUiStore } from "../store/uiStore";

const GESTURE_META: Record<
  GestureLabel,
  { label: string; badge: string; color: string }
> = {
  none: { label: "Idle", badge: "—", color: "var(--color-gesture-idle)" },
  point: { label: "Point", badge: "AIM", color: "var(--color-gesture-point)" },
  pinch: { label: "Pinch", badge: "GRAB", color: "var(--color-gesture-pinch)" },
  fist: { label: "Fist", badge: "ORBIT", color: "var(--color-gesture-fist)" },
  open: { label: "Open Palm", badge: "SWIPE", color: "var(--color-gesture-open)" },
};

const RING_CIRCUMFERENCE = 2 * Math.PI * 8;

/**
 * Bottom-centre gesture pill with palette-matched dot, Silkscreen hardware badge,
 * and a rAF-driven circular clutch engage ring (zero React re-renders per frame).
 */
export function GestureHud() {
  const currentGesture = useUiStore((state) => state.currentGesture);
  const trackingStatus = useUiStore((state) => state.trackingStatus);
  const clutchEnabled = useUiStore((state) => state.clutchEnabled);
  const clutchEngaged = useUiStore((state) => state.clutchEngaged);
  const qualityTier = useUiStore((state) => state.qualityTier);

  const ringRef = useRef<SVGCircleElement | null>(null);
  const meta = GESTURE_META[currentGesture];
  const isTracking = trackingStatus === "ready";
  const dimmed = isTracking && clutchEnabled && !clutchEngaged;

  useEffect(() => {
    if (!isTracking || !clutchEnabled) return;
    let rafId = 0;

    const tick = (): void => {
      if (ringRef.current) {
        const p = handStore.clutchProgress;
        ringRef.current.style.strokeDashoffset = String(
          RING_CIRCUMFERENCE * (1 - p),
        );
        ringRef.current.style.opacity = p > 0.02 && !handStore.clutchEngaged ? "1" : "0";
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
    };
  }, [isTracking, clutchEnabled]);

  const glassClass =
    qualityTier === "low"
      ? "bg-[var(--color-glass-dark)]"
      : qualityTier === "medium"
        ? "bg-[var(--color-glass)] backdrop-blur-sm"
        : "bg-[var(--color-glass)] backdrop-blur-[18px]";

  return (
    <div
      className={`pointer-events-none fixed bottom-10 left-1/2 z-20 flex -translate-x-1/2 items-center gap-3 rounded-full border border-[var(--color-hairline)] px-4 py-1.5 text-xs transition-opacity duration-200 sm:bottom-11 ${glassClass} ${
        dimmed ? "opacity-55" : "opacity-100"
      }`}
      role="status"
      aria-label={`Current gesture: ${meta.label}`}
    >
      <span className="relative flex h-5 w-5 items-center justify-center">
        <svg
          className="absolute inset-0 -rotate-90"
          width="20"
          height="20"
          viewBox="0 0 20 20"
          aria-hidden="true"
        >
          <circle
            ref={ringRef}
            cx="10"
            cy="10"
            r="8"
            fill="none"
            stroke="var(--color-gesture-open)"
            strokeWidth="2"
            strokeDasharray={RING_CIRCUMFERENCE}
            strokeDashoffset={RING_CIRCUMFERENCE}
            strokeLinecap="round"
            style={{ opacity: 0 }}
          />
        </svg>
        <span
          className="h-2.5 w-2.5 rounded-full transition-colors duration-150"
          style={{ backgroundColor: meta.color }}
        />
      </span>

      <span className="font-semibold text-[var(--color-paper)]">
        {meta.label}
      </span>

      <span
        className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] tracking-[0.06em] text-[var(--color-paper)] uppercase"
        style={{ fontFamily: "var(--font-badge)" }}
      >
        {isTracking ? meta.badge : "MOUSE"}
      </span>
    </div>
  );
}
