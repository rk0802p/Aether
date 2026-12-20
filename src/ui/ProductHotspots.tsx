import { useState } from "react";
import { DEFAULT_PRODUCT_ID, getCatalogProduct } from "../config/catalog";
import { useUiStore } from "../store/uiStore";

/**
 * Screen-space annotation hotspots for the Showroom product (Room 1).
 * Keyboard focusable, dismissible, and announced to screen readers via `aria-live`.
 */
export function ProductHotspots({ visible }: { visible: boolean }) {
  const roomIndex = useUiStore((state) => state.roomIndex);
  const customModelUrl = useUiStore((state) => state.customModelUrl);
  const [activeId, setActiveId] = useState<string | null>(null);

  if (!visible || roomIndex !== 0 || customModelUrl !== null) return null;

  const product = getCatalogProduct(DEFAULT_PRODUCT_ID);
  const active = product.hotspots.find((h) => h.id === activeId) ?? null;

  return (
    <div
      role="region"
      className="pointer-events-none fixed inset-0 z-10"
      aria-label="Product annotations"
    >
      {product.hotspots.map((spot) => {
        const isActive = spot.id === activeId;
        return (
          <button
            key={spot.id}
            type="button"
            aria-expanded={isActive}
            aria-label={`Annotation: ${spot.label}`}
            onClick={() => {
              setActiveId((prev) => (prev === spot.id ? null : spot.id));
            }}
            style={{ left: `${String(spot.screenX)}%`, top: `${String(spot.screenY)}%` }}
            className={`pointer-events-auto absolute flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border transition focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none ${
              isActive
                ? "scale-110 border-[var(--color-accent)] bg-[var(--color-accent)] text-[var(--color-ink)]"
                : "border-white/40 bg-[var(--color-glass-dark)]/80 text-[var(--color-paper)] hover:border-[var(--color-accent)]"
            }`}
          >
            <span className="h-2 w-2 rounded-full bg-current" aria-hidden="true" />
          </button>
        );
      })}

      <div aria-live="polite" className="sr-only">
        {active ? `${active.label}: ${active.description}` : ""}
      </div>

      {active && (
        <aside
          role="region"
          aria-label={active.label}
          className="pointer-events-auto fixed bottom-24 left-1/2 z-20 w-[min(90vw,320px)] -translate-x-1/2 rounded-[var(--radius-panel)] border border-[var(--color-hairline)] bg-[var(--color-glass-dark)] p-3.5 text-xs text-[var(--color-paper)] shadow-[var(--shadow-panel)] backdrop-blur-[16px]"
        >
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-medium text-[var(--color-paper)]">
              {active.label}
            </h3>
            <button
              type="button"
              onClick={() => {
                setActiveId(null);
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
        </aside>
      )}
    </div>
  );
}
