import { useEffect, useRef } from "react";
import { handStore } from "../store/handStore";
import { ROOM_COUNT, useUiStore } from "../store/uiStore";

/**
 * Poster-inspired hairline inset frame with four mono corner telemetry labels.
 * Strictly decorative/informational and never intercepts pointer events.
 */
export function Frame() {
  const roomIndex = useUiStore((state) => state.roomIndex);
  const trackingStatus = useUiStore((state) => state.trackingStatus);
  const bottomRightRef = useRef<HTMLSpanElement | null>(null);

  const isDebug =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).has("debug");

  useEffect(() => {
    if (!isDebug) return;
    let rafId = 0;
    let lastUpdate = 0;

    const tick = (now: number): void => {
      if (now - lastUpdate >= 250 && bottomRightRef.current) {
        lastUpdate = now;
        bottomRightRef.current.textContent = `LATENCY · ${handStore.latencyMs.toFixed(1)} MS`;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
    };
  }, [isDebug]);

  const roomLabel = `${String(roomIndex + 1).padStart(2, "0")} / ${String(ROOM_COUNT).padStart(2, "0")}`;
  const trackingLabel =
    trackingStatus === "ready" ? "TRACKING · ON-DEVICE" : "FALLBACK · MOUSE";

  return (
    <div
      className="pointer-events-none fixed inset-3 z-10 border border-[var(--color-hairline)] sm:inset-6"
      aria-hidden="true"
    >
      <span className="absolute top-2.5 left-3 font-sans text-xs font-semibold tracking-[0.14em] text-[var(--color-paper)] uppercase">
        Aether
      </span>

      <span className="absolute top-2.5 right-3 font-mono text-[11px] font-medium tracking-[0.08em] text-[var(--color-paper-dim)] tabular-nums uppercase">
        {roomLabel}
      </span>

      <span className="hide-landscape-phone absolute bottom-2.5 left-3 hidden font-mono text-[11px] font-medium tracking-[0.08em] text-[var(--color-paper-dim)] uppercase sm:inline">
        {trackingLabel}
      </span>

      <span
        ref={bottomRightRef}
        className="hide-landscape-phone absolute right-3 bottom-2.5 hidden font-mono text-[11px] font-medium tracking-[0.08em] text-[var(--color-paper-dim)] tabular-nums uppercase sm:inline"
      >
        {isDebug ? "LATENCY · 0.0 MS" : "ONE CLIMB, THREE SKIES"}
      </span>
    </div>
  );
}
