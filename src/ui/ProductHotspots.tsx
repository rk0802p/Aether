import { useEffect } from "react";
import { DEFAULT_PRODUCT_ID, getCatalogProduct } from "../config/catalog";
import { useUiStore } from "../store/uiStore";

/**
 * Subtle "Details" toggle pill (off by default) for Room 1's 3D-attached
 * product callouts, plus the accessible detail card with contextual actions.
 */
export function ProductHotspots({ visible }: { visible: boolean }) {
  const roomIndex = useUiStore((state) => state.roomIndex);
  const customModelUrl = useUiStore((state) => state.customModelUrl);
  const showHotspots = useUiStore((state) => state.showHotspots);
  const activeHotspotId = useUiStore((state) => state.activeHotspotId);
  const setShowHotspots = useUiStore((state) => state.setShowHotspots);
  const setActiveHotspotId = useUiStore((state) => state.setActiveHotspotId);
  const setRoomIndex = useUiStore((state) => state.setRoomIndex);

  useEffect(() => {
    if (!activeHotspotId) return;
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === "Escape") {
        setActiveHotspotId(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [activeHotspotId, setActiveHotspotId]);

  if (!visible || roomIndex !== 0 || customModelUrl !== null) return null;

  const product = getCatalogProduct(DEFAULT_PRODUCT_ID);
  const active =
    showHotspots && activeHotspotId
      ? (product.hotspots.find((h) => h.id === activeHotspotId) ?? null)
      : null;

  return (
    <div
      role="region"
      className="pointer-events-none fixed inset-0 z-20"
      aria-label="Product annotations"
    >
      <button
        type="button"
        aria-pressed={showHotspots}
        onClick={() => {
          setShowHotspots(!showHotspots);
        }}
        className={`pointer-events-auto fixed bottom-5 left-5 flex min-h-[36px] items-center gap-2 rounded-full border px-3 py-1.5 font-mono text-[11px] tracking-[0.04em] uppercase transition backdrop-blur-[14px] focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none sm:bottom-6 sm:left-6 ${
          showHotspots
            ? "border-[var(--color-accent)] bg-[var(--color-accent)]/20 text-[var(--color-accent)]"
            : "border-[var(--color-hairline)] bg-[var(--color-glass)] text-[var(--color-paper-dim)] hover:text-[var(--color-paper)]"
        }`}
      >
        <span
          className={`h-1.5 w-1.5 rounded-full ${
            showHotspots ? "bg-[var(--color-accent)]" : "bg-current"
          }`}
          aria-hidden="true"
        />
        Details
      </button>

      <div aria-live="polite" className="sr-only">
        {active ? `${active.label}: ${active.description}` : ""}
      </div>

      {active && (
        <aside
          role="region"
          aria-label={active.label}
          className="pointer-events-auto fixed bottom-32 left-1/2 z-20 w-[min(90vw,320px)] -translate-x-1/2 rounded-[var(--radius-panel)] border border-[var(--color-hairline)] bg-[var(--color-glass-dark)] p-3.5 text-xs text-[var(--color-paper)] shadow-[var(--shadow-panel)] backdrop-blur-[16px]"
        >
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-medium text-[var(--color-paper)]">
              {active.label}
            </h3>
            <button
              type="button"
              onClick={() => {
                setActiveHotspotId(null);
              }}
              className="rounded px-1.5 py-0.5 font-mono text-[10px] text-[var(--color-paper-dim)] hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none"
              aria-label="Close annotation"
            >
              ×
            </button>
          </div>
          <p className="mt-1 leading-relaxed text-[var(--color-paper-dim)]">
            {active.description}
          </p>
          {active.targetRoom !== undefined && active.actionLabel && (
            <button
              type="button"
              onClick={() => {
                setRoomIndex(active.targetRoom ?? 0);
              }}
              className="mt-2.5 inline-flex items-center rounded-md border border-[var(--color-accent)]/40 bg-[var(--color-accent)]/15 px-2.5 py-1 font-mono text-[10px] text-[var(--color-accent)] transition hover:bg-[var(--color-accent)]/25 focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none"
            >
              {active.actionLabel}
            </button>
          )}
        </aside>
      )}
    </div>
  );
}
