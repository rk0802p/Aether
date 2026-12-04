import { useUiStore } from "../store/uiStore";

const ROOM_LABELS = ["01 Showroom", "02 Materials", "03 Studio"] as const;

/**
 * Altitude-style vertical tick indicator on the right edge of the frame.
 * Clickable for quick room jumps; hidden on small/landscape viewports.
 */
export function RoomIndicator() {
  const roomIndex = useUiStore((state) => state.roomIndex);

  return (
    <div
      className="hide-landscape-phone fixed top-1/2 right-8 z-20 hidden -translate-y-1/2 flex-col items-end gap-3 md:flex"
      role="group"
      aria-label="Room altitude indicator"
    >
      {ROOM_LABELS.map((label, idx) => {
        const active = roomIndex === idx;
        return (
          <button
            key={label}
            type="button"
            onClick={() => {
              useUiStore.getState().setRoomIndex(idx);
            }}
            aria-label={`Go to ${label}`}
            aria-pressed={active}
            className="group flex min-h-[28px] items-center gap-2 focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none"
          >
            <span
              className={`font-mono text-[10px] tracking-[0.08em] uppercase transition-opacity ${
                active
                  ? "text-[var(--color-paper)] opacity-100"
                  : "text-[var(--color-paper-dim)] opacity-0 group-hover:opacity-100"
              }`}
            >
              {label.slice(0, 2)}
            </span>
            <span
              className={`block h-2.5 w-2.5 border transition-colors ${
                active
                  ? "border-[var(--color-accent)] bg-[var(--color-accent)]"
                  : "border-[var(--color-hairline)] bg-transparent group-hover:border-[var(--color-paper-dim)]"
              }`}
            />
          </button>
        );
      })}
    </div>
  );
}
