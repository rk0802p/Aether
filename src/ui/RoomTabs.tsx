import { useUiStore } from "../store/uiStore";

const ROOMS = [
  { num: "01", name: "Showroom" },
  { num: "02", name: "Materials" },
  { num: "03", name: "Studio" },
] as const;

/**
 * Top-centre numbered segmented control for switching between rooms.
 * Respects qualityTier glass blur and reduced-motion preferences.
 */
export function RoomTabs() {
  const roomIndex = useUiStore((state) => state.roomIndex);
  const qualityTier = useUiStore((state) => state.qualityTier);
  const reducedMotionOverride = useUiStore((state) => state.reducedMotionOverride);

  const blurClass =
    qualityTier === "low"
      ? "bg-[var(--color-glass-dark)]"
      : qualityTier === "medium"
        ? "bg-[var(--color-glass)] backdrop-blur-sm"
        : "bg-[var(--color-glass)] backdrop-blur-[18px]";

  const transition =
    reducedMotionOverride === "on"
      ? "none"
      : "transform 280ms cubic-bezier(0.22, 1, 0.36, 1)";

  return (
    <nav
      aria-label="Rooms"
      className={`fixed top-5 left-1/2 z-20 -translate-x-1/2 rounded-[var(--radius-panel)] border border-[var(--color-hairline)] p-1 sm:top-9 ${blurClass}`}
    >
      <div className="relative grid grid-cols-3 items-center">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-0 h-[2px] w-1/3 rounded-full bg-[var(--color-accent)]"
          style={{
            transform: `translateX(${String(roomIndex * 100)}%)`,
            transition,
          }}
        />
        {ROOMS.map((room, idx) => {
          const active = roomIndex === idx;
          return (
            <button
              key={room.num}
              type="button"
              onClick={() => {
                useUiStore.getState().setRoomIndex(idx);
              }}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-[36px] items-center justify-center gap-1.5 rounded-[10px] px-3 py-1.5 text-xs transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none sm:px-4 ${
                active
                  ? "text-[var(--color-paper)]"
                  : "text-[var(--color-paper-dim)] hover:text-[var(--color-paper)]"
              }`}
            >
              <span className="font-mono text-[11px] tabular-nums opacity-75">
                {room.num}
              </span>
              <span className="hidden font-medium sm:inline">{room.name}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
