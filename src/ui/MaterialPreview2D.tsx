import {
  DEFAULT_MATERIAL,
  MATERIAL_PRESETS,
  LIGHTING_PRESETS,
  DEFAULT_LIGHTING,
} from "../scene/presets";
import { useUiStore } from "../store/uiStore";

/**
 * Lightweight 2D material & lighting preview shown when WebGL is unavailable
 * or when the 3D Scene encounters an unrecoverable runtime error.
 */
export function MaterialPreview2D({
  title,
  message,
  onRetry,
}: {
  title: string;
  message: string;
  onRetry?: () => void;
}) {
  const materialIndex = useUiStore((state) => state.materialIndex);
  const lightingIndex = useUiStore((state) => state.lightingIndex);
  const setMaterialIndex = useUiStore((state) => state.setMaterialIndex);
  const material = MATERIAL_PRESETS[materialIndex] ?? DEFAULT_MATERIAL;
  const lighting = LIGHTING_PRESETS[lightingIndex] ?? DEFAULT_LIGHTING;

  return (
    <div
      role="region"
      aria-label="2D material preview fallback"
      className="fixed inset-0 z-0 flex items-center justify-center p-6"
    >
      <div className="w-full max-w-md rounded-[var(--radius-panel)] border border-[var(--color-hairline)] bg-[var(--color-glass-dark)] p-6 text-center backdrop-blur-[18px]">
        <div
          className="mx-auto mb-5 h-28 w-28 rounded-full border border-white/20 shadow-2xl transition-colors duration-300"
          style={{
            background: `radial-gradient(circle at 32% 28%, ${lighting.keyColor}, ${material.color} 55%, #0B0D18 100%)`,
          }}
          aria-hidden="true"
        />
        <h2 className="text-base font-medium text-[var(--color-paper)]">
          {title}
        </h2>
        <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-paper-dim)]">
          {message}
        </p>

        <div className="mt-5 rounded-xl border border-[var(--color-hairline)] bg-white/5 p-3">
          <p className="font-mono text-[10px] tracking-wider text-[var(--color-paper-dim)] uppercase">
            2D Material Preview — {material.name}
          </p>
          <p className="mt-1 font-mono text-[11px] text-[var(--color-paper-dim)]">
            metalness {material.metalness.toFixed(2)} · roughness{" "}
            {material.roughness.toFixed(2)}
          </p>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            {MATERIAL_PRESETS.map((preset, idx) => {
              const active = idx === materialIndex;
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setMaterialIndex(idx);
                  }}
                  className={`flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition-colors focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none ${
                    active
                      ? "border-[var(--color-accent)] bg-white/15 text-[var(--color-paper)]"
                      : "border-[var(--color-hairline)] text-[var(--color-paper-dim)] hover:bg-white/10"
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full border border-white/25"
                    style={{ backgroundColor: preset.color }}
                    aria-hidden="true"
                  />
                  <span>{preset.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-4 inline-flex min-h-[40px] items-center justify-center rounded-full border border-[var(--color-accent)]/60 bg-[var(--color-accent)]/15 px-5 text-xs font-medium text-[var(--color-paper)] hover:bg-[var(--color-accent)]/25 focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none"
          >
            Retry 3D View
          </button>
        )}
      </div>
    </div>
  );
}
