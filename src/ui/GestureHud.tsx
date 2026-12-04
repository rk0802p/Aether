import type { GestureLabel } from "../store/handStore";
import { useUiStore } from "../store/uiStore";

const GESTURE_META: Record<
  GestureLabel,
  { label: string; badge: string; dotClass: string }
> = {
  none: { label: "Idle", badge: "—", dotClass: "bg-neutral-500" },
  point: { label: "Point", badge: "AIM", dotClass: "bg-cyan-400" },
  pinch: { label: "Pinch", badge: "GRAB", dotClass: "bg-amber-400" },
  fist: { label: "Fist", badge: "ORBIT", dotClass: "bg-violet-400" },
  open: { label: "Open Palm", badge: "SWIPE", dotClass: "bg-emerald-400" },
};

/**
 * Cold-path pill displaying the current discrete gesture from useUiStore.
 */
export function GestureHud() {
  const currentGesture = useUiStore((state) => state.currentGesture);
  const trackingStatus = useUiStore((state) => state.trackingStatus);
  const meta = GESTURE_META[currentGesture];

  return (
    <div
      className="pointer-events-none fixed bottom-6 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2.5 rounded-full border border-neutral-800 bg-neutral-900/85 px-4 py-1.5 text-xs text-neutral-200 shadow-lg backdrop-blur"
      role="status"
      aria-label={`Current gesture: ${meta.label}`}
    >
      <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
      <span className="font-medium">{meta.label}</span>
      <span className="rounded bg-neutral-800 px-1.5 py-0.5 font-mono text-[10px] text-neutral-400">
        {trackingStatus === "ready" ? meta.badge : "FALLBACK"}
      </span>
    </div>
  );
}
