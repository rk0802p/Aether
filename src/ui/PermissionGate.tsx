import { useUiStore } from "../store/uiStore";

export type PermissionGateProps = {
  open: boolean;
  onStartCamera: () => void;
  onUseMouse: () => void;
};

/**
 * Centred first-run welcome card over the Indigo hour sky.
 * Collapses into the top-right CameraChip once the user chooses camera or mouse/touch.
 */
export function PermissionGate({
  open,
  onStartCamera,
  onUseMouse,
}: PermissionGateProps) {
  const qualityTier = useUiStore((state) => state.qualityTier);

  if (!open) return null;

  const glassClass =
    qualityTier === "low"
      ? "bg-[var(--color-glass-dark)]"
      : qualityTier === "medium"
        ? "bg-[var(--color-glass)] backdrop-blur-sm"
        : "bg-[var(--color-glass)] backdrop-blur-[18px]";

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#0E1020]/35 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-heading"
    >
      <div
        className={`w-full max-w-md space-y-5 rounded-[var(--radius-panel)] border border-[var(--color-hairline)] p-6 text-center text-[var(--color-paper)] ${glassClass}`}
      >
        <div className="space-y-2">
          <p className="font-mono text-[11px] tracking-[0.08em] text-[var(--color-paper-dim)] uppercase">
            01 · Spatial Showcase
          </p>
          <h1
            id="welcome-heading"
            className="text-[28px] leading-[1.1] font-semibold tracking-tight"
          >
            Lift your hand.
          </h1>
          <p className="text-sm leading-relaxed text-[var(--color-paper-dim)]">
            Control a 3D product with your webcam. Video never leaves your device.
          </p>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={onStartCamera}
            aria-label="Enable camera hand tracking"
            className="min-h-[44px] rounded-full bg-[var(--color-accent)] px-5 py-2.5 text-xs font-semibold text-[var(--color-ink)] transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none"
          >
            Enable camera
          </button>
          <button
            type="button"
            onClick={onUseMouse}
            className="min-h-[44px] rounded-full border border-[var(--color-hairline)] bg-white/5 px-5 py-2.5 text-xs font-medium text-[var(--color-paper)] transition-colors hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none"
          >
            Use mouse or touch instead
          </button>
        </div>

        <div className="flex items-center justify-center gap-4 pt-1 font-mono text-[10px] tracking-[0.08em] text-[var(--color-paper-dim)] uppercase">
          <span>On-device</span>
          <span aria-hidden="true">·</span>
          <span>No uploads</span>
          <span aria-hidden="true">·</span>
          <span>No account</span>
        </div>
      </div>
    </div>
  );
}
