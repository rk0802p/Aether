import { LIGHTING_PRESETS, MATERIAL_PRESETS } from "../scene/presets";
import { useUiStore } from "../store/uiStore";

/**
 * Accessible preset selector row for Materials (Room 2) and Lighting (Room 3),
 * mirroring the 3D swatches for keyboard, touch, and E2E selection (keys 1-4).
 */
export function PresetBar() {
  const roomIndex = useUiStore((state) => state.roomIndex);
  const materialIndex = useUiStore((state) => state.materialIndex);
  const lightingIndex = useUiStore((state) => state.lightingIndex);
  const qualityTier = useUiStore((state) => state.qualityTier);

  if (roomIndex !== 1 && roomIndex !== 2) return null;

  const blurClass =
    qualityTier === "low"
      ? "bg-[var(--color-glass-dark)]"
      : qualityTier === "medium"
        ? "bg-[var(--color-glass)] backdrop-blur-sm"
        : "bg-[var(--color-glass)] backdrop-blur-[18px]";

  const isMaterial = roomIndex === 1;
  const items = isMaterial
    ? MATERIAL_PRESETS.map((m, idx) => ({
        id: m.id,
        name: m.name,
        swatch: m.color,
        active: materialIndex === idx,
        onSelect: () => {
          useUiStore.getState().setMaterialIndex(idx);
        },
      }))
    : LIGHTING_PRESETS.map((l, idx) => ({
        id: l.id,
        name: l.name,
        swatch: l.keyColor,
        active: lightingIndex === idx,
        onSelect: () => {
          useUiStore.getState().setLightingIndex(idx);
        },
      }));

  return (
    <div
      role="group"
      aria-label={isMaterial ? "Material presets" : "Lighting presets"}
      className={`fixed top-18 left-1/2 z-20 flex max-w-[94vw] -translate-x-1/2 flex-wrap items-center justify-center gap-1 rounded-[var(--radius-panel)] border border-[var(--color-hairline)] p-1 sm:top-22 sm:flex-nowrap ${blurClass}`}
    >
      {items.map((item, idx) => (
        <button
          key={item.id}
          type="button"
          aria-pressed={item.active}
          onClick={item.onSelect}
          className={`flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-[10px] px-2.5 py-1 text-xs transition-colors focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none ${
            item.active
              ? "bg-white/15 font-medium text-[var(--color-paper)]"
              : "text-[var(--color-paper-dim)] hover:bg-white/8 hover:text-[var(--color-paper)]"
          }`}
        >
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full border border-[var(--color-hairline)]"
            style={{ backgroundColor: item.swatch }}
            aria-hidden="true"
          />
          <span className="whitespace-nowrap">{item.name}</span>
          <span className="hidden font-mono text-[10px] opacity-60 sm:inline">
            {idx + 1}
          </span>
        </button>
      ))}
    </div>
  );
}
