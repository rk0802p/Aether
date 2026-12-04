import { useEffect, useRef } from "react";
import { DEFAULT_LIGHTING, LIGHTING_PRESETS } from "../scene/presets";
import { handStore } from "../store/handStore";
import { useUiStore } from "../store/uiStore";

export function LightReadout({ raised = false }: { raised?: boolean }) {
  const roomIndex = useUiStore((state) => state.roomIndex);
  const lightingIndex = useUiStore((state) => state.lightingIndex);
  const qualityTier = useUiStore((state) => state.qualityTier);
  const posRef = useRef<HTMLSpanElement | null>(null);

  const preset = LIGHTING_PRESETS[lightingIndex] ?? DEFAULT_LIGHTING;
  const meterPct = Math.min(100, Math.max(0, (preset.intensity / 4) * 100));

  useEffect(() => {
    if (roomIndex !== 2) return;
    let rafId = 0;
    let lastText = "";

    const update = () => {
      const node = posRef.current;
      if (node) {
        const text = `${handStore.lightPos[0].toFixed(2)} / ${handStore.lightPos[1].toFixed(2)}`;
        if (text !== lastText) {
          node.textContent = text;
          lastText = text;
        }
      }
      rafId = window.requestAnimationFrame(update);
    };

    rafId = window.requestAnimationFrame(update);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [roomIndex]);

  if (roomIndex !== 2) return null;

  const blurClass =
    qualityTier === "low"
      ? "bg-[#0B0D18]/96"
      : "bg-[#0B0D18]/92 backdrop-blur-[14px]";

  return (
    <aside
      aria-label="Active lighting telemetry"
      className={`fixed left-8 z-20 hidden w-56 overflow-hidden rounded-[var(--radius-panel)] border border-white/12 shadow-[0_18px_40px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.12)] transition-[bottom] duration-[280ms] ease-[var(--ease-aether)] md:block ${blurClass} ${
        raised ? "bottom-38" : "bottom-9"
      }`}
    >
      <div className="border-b border-white/8 bg-white/[0.04] px-3.5 py-2 font-mono text-[10px] tracking-[0.14em] text-[var(--color-paper-dim)] uppercase">
        --light-{preset.id}
      </div>

      <div className="p-3.5">

      <dl className="grid grid-cols-[78px_1fr] gap-y-1 font-mono text-[11px] tabular-nums">
        <dt className="text-[var(--color-paper-dim)]">preset</dt>
        <dd className="truncate text-[var(--color-paper)]">{preset.name}</dd>
        <dt className="text-[var(--color-paper-dim)]">key</dt>
        <dd className="flex items-center gap-1.5 text-[var(--color-paper)]">
          <span
            className="inline-block h-2.5 w-2.5 rounded-full border border-[var(--color-hairline)]"
            style={{ backgroundColor: preset.keyColor }}
          />
          {preset.keyColor}
        </dd>
        <dt className="text-[var(--color-paper-dim)]">fill</dt>
        <dd className="flex items-center gap-1.5 text-[var(--color-paper)]">
          <span
            className="inline-block h-2.5 w-2.5 rounded-full border border-[var(--color-hairline)]"
            style={{ backgroundColor: preset.fillColor }}
          />
          {preset.fillColor}
        </dd>
        <dt className="text-[var(--color-paper-dim)]">intensity</dt>
        <dd className="text-[var(--color-paper)]">{preset.intensity.toFixed(1)}</dd>
        <dt className="text-[var(--color-paper-dim)]">orb x/y</dt>
        <dd className="text-[var(--color-paper)]">
          <span ref={posRef}>3.00 / 3.70</span>
        </dd>
      </dl>

      <div className="mt-3 border-t border-[var(--color-hairline)] pt-2.5">
        <div
          className="h-1 w-full overflow-hidden rounded-full bg-white/10"
          role="meter"
          aria-label="Light intensity"
          aria-valuemin={0}
          aria-valuemax={4}
          aria-valuenow={preset.intensity}
        >
          <div
            className="h-full rounded-full transition-all duration-[280ms] ease-[var(--ease-aether)]"
            style={{
              width: `${String(meterPct)}%`,
              backgroundColor: preset.keyColor,
            }}
          />
        </div>
      </div>
      </div>
    </aside>
  );
}
