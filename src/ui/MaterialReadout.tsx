import { useEffect, useMemo, useState } from "react";
import { DEFAULT_MATERIAL, MATERIAL_PRESETS } from "../scene/presets";
import { useUiStore } from "../store/uiStore";

type SwatchChip = {
  label: string;
  hex: string;
};

function clampChannel(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

function shiftHex(hex: string, amount: number): string {
  const normalized = hex.replace("#", "");
  if (normalized.length !== 6) return hex.toUpperCase();
  const r = clampChannel(Number.parseInt(normalized.slice(0, 2), 16) + amount);
  const g = clampChannel(Number.parseInt(normalized.slice(2, 4), 16) + amount);
  const b = clampChannel(Number.parseInt(normalized.slice(4, 6), 16) + amount);
  return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`.toUpperCase();
}

function derivePalette(baseHex: string): SwatchChip[] {
  const base = baseHex.toUpperCase();
  return [
    { label: "base", hex: base },
    { label: "highlight", hex: shiftHex(base, 36) },
    { label: "shadow", hex: shiftHex(base, -42) },
    { label: "accent", hex: "#F4C99E" },
  ];
}

export function MaterialReadout({ raised = false }: { raised?: boolean }) {
  const roomIndex = useUiStore((state) => state.roomIndex);
  const materialIndex = useUiStore((state) => state.materialIndex);
  const qualityTier = useUiStore((state) => state.qualityTier);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);

  const preset = MATERIAL_PRESETS[materialIndex] ?? DEFAULT_MATERIAL;
  const chips = useMemo(() => derivePalette(preset.color), [preset.color]);

  useEffect(() => {
    if (!copiedHex) return;
    const id = window.setTimeout(() => {
      setCopiedHex(null);
    }, 1400);
    return () => {
      window.clearTimeout(id);
    };
  }, [copiedHex]);

  if (roomIndex !== 1) return null;

  const blurClass =
    qualityTier === "low"
      ? "bg-[#0B0D18]/96"
      : "bg-[#0B0D18]/92 backdrop-blur-[14px]";

  return (
    <aside
      aria-label="Active material telemetry"
      className={`fixed left-8 z-20 hidden w-56 overflow-hidden rounded-[var(--radius-panel)] border border-white/12 shadow-[0_18px_40px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.12)] transition-[bottom] duration-[280ms] ease-[var(--ease-aether)] md:block ${blurClass} ${
        raised ? "bottom-38" : "bottom-9"
      }`}
    >
      <div className="flex items-center justify-between border-b border-white/8 bg-white/[0.04] px-3.5 py-2">
        <span className="font-mono text-[10px] tracking-[0.14em] text-[var(--color-paper-dim)] uppercase">
          --material-{preset.id}
        </span>
        {copiedHex && (
          <span
            role="status"
            className="rounded bg-[var(--color-accent)]/20 px-1.5 py-0.5 font-mono text-[9px] tracking-[0.08em] text-[var(--color-accent)] uppercase"
          >
            Copied
          </span>
        )}
      </div>

      <div className="p-3.5">

      <dl className="grid grid-cols-[84px_1fr] gap-y-1 font-mono text-[11px] tabular-nums">
        <dt className="text-[var(--color-paper-dim)]">name</dt>
        <dd className="truncate text-[var(--color-paper)]">{preset.name}</dd>
        <dt className="text-[var(--color-paper-dim)]">metalness</dt>
        <dd className="text-[var(--color-paper)]">{preset.metalness.toFixed(2)}</dd>
        <dt className="text-[var(--color-paper-dim)]">roughness</dt>
        <dd className="text-[var(--color-paper)]">{preset.roughness.toFixed(2)}</dd>
        <dt className="text-[var(--color-paper-dim)]">clearcoat</dt>
        <dd className="text-[var(--color-paper)]">{preset.clearcoat.toFixed(2)}</dd>
      </dl>

      <div className="mt-3 grid grid-cols-4 gap-1.5 border-t border-[var(--color-hairline)] pt-2.5">
        {chips.map((chip) => (
          <button
            key={chip.label}
            type="button"
            title={`${chip.label}: ${chip.hex}`}
            aria-label={`Copy ${chip.label} color ${chip.hex}`}
            onClick={() => {
              void navigator.clipboard.writeText(chip.hex).catch(() => undefined);
              setCopiedHex(chip.hex);
            }}
            className="group flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-md p-1 transition hover:bg-white/5 focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none"
          >
            <span
              className="h-5 w-full rounded-[4px] border border-[var(--color-hairline)] transition-transform duration-[160ms] ease-[var(--ease-aether)] group-hover:scale-105"
              style={{ backgroundColor: chip.hex }}
            />
            <span className="font-mono text-[8px] tracking-[0.04em] text-[var(--color-paper-dim)] uppercase">
              {chip.hex.slice(1, 5)}
            </span>
          </button>
        ))}
      </div>
      </div>
    </aside>
  );
}
