import type { GestureLabel } from "../store/handStore";
import { useUiStore } from "../store/uiStore";

type HintItem = {
  gesture: GestureLabel | "twohand";
  keycap: string;
  label: string;
  fallback: string;
  color: string;
};

const ROOM_HINTS: readonly (readonly HintItem[])[] = [
  [
    { gesture: "fist", keycap: "FIST", label: "orbit", fallback: "Right-drag", color: "var(--color-gesture-fist)" },
    { gesture: "pinch", keycap: "PINCH", label: "move", fallback: "Left-drag", color: "var(--color-gesture-pinch)" },
    { gesture: "twohand", keycap: "2-HAND", label: "scale", fallback: "Scroll wheel", color: "var(--color-accent)" },
    { gesture: "open", keycap: "SWIPE", label: "rooms", fallback: "← / → keys", color: "var(--color-gesture-open)" },
  ],
  [
    { gesture: "point", keycap: "DWELL", label: "select swatch", fallback: "Click swatch", color: "var(--color-gesture-point)" },
    { gesture: "pinch", keycap: "PINCH", label: "tap", fallback: "Click", color: "var(--color-gesture-pinch)" },
    { gesture: "open", keycap: "SWIPE", label: "rooms", fallback: "← / → keys", color: "var(--color-gesture-open)" },
  ],
  [
    { gesture: "pinch", keycap: "PINCH", label: "light orb", fallback: "Drag light orb", color: "var(--color-gesture-pinch)" },
    { gesture: "point", keycap: "DWELL", label: "preset", fallback: "Click preset", color: "var(--color-gesture-point)" },
    { gesture: "open", keycap: "SWIPE", label: "rooms", fallback: "← / → keys", color: "var(--color-gesture-open)" },
  ],
] as const;

/**
 * Contextual key-cap hint bar above the gesture pill, lighting up the active gesture.
 */
export function HintBar() {
  const roomIndex = useUiStore((state) => state.roomIndex);
  const currentGesture = useUiStore((state) => state.currentGesture);
  const qualityTier = useUiStore((state) => state.qualityTier);

  const items = ROOM_HINTS[roomIndex] ?? ROOM_HINTS[0] ?? [];
  const glassClass =
    qualityTier === "low"
      ? "bg-[var(--color-glass-dark)]"
      : qualityTier === "medium"
        ? "bg-[var(--color-glass)] backdrop-blur-sm"
        : "bg-[var(--color-glass)] backdrop-blur-[18px]";

  return (
    <div
      role="region"
      className="fixed bottom-[76px] left-1/2 z-20 flex max-w-[92vw] -translate-x-1/2 flex-wrap items-center justify-center gap-1.5 px-2 py-1 sm:bottom-20 sm:flex-nowrap"
      aria-live="polite"
      aria-label="Room controls"
    >
      {items.map((item) => {
        const active = currentGesture === item.gesture;
        return (
          <div
            key={`${item.keycap}-${item.label}`}
            title={`Mouse: ${item.fallback}`}
            className={`flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition-colors duration-150 ${glassClass}`}
            style={{
              borderColor: active ? item.color : "var(--color-hairline)",
            }}
          >
            <span
              className="text-[10px] tracking-[0.05em] uppercase"
              style={{
                fontFamily: "var(--font-badge)",
                color: active ? item.color : "var(--color-paper)",
              }}
            >
              {item.keycap}
            </span>
            <span className="text-[var(--color-paper-dim)]">{item.label}</span>
          </div>
        );
      })}
    </div>
  );
}
