import { useUiStore, type TrackingStatus } from "../store/uiStore";

export type CameraChipProps = {
  status: TrackingStatus;
  errorMessage: string | null;
  onStartCamera: () => void;
  onStopCamera: () => void;
};

/**
 * Compact top-right camera status pill with quality readout and start/stop control.
 */
export function CameraChip({
  status,
  errorMessage,
  onStartCamera,
  onStopCamera,
}: CameraChipProps) {
  const qualityLevel = useUiStore((state) => state.qualityLevel);
  const qualityTier = useUiStore((state) => state.qualityTier);

  const glassClass =
    qualityTier === "low"
      ? "bg-[var(--color-glass-dark)]"
      : qualityTier === "medium"
        ? "bg-[var(--color-glass)] backdrop-blur-sm"
        : "bg-[var(--color-glass)] backdrop-blur-[18px]";

  const dotColor =
    status === "ready"
      ? qualityLevel === "good"
        ? "bg-[var(--color-quality-good)]"
        : qualityLevel === "fair"
          ? "bg-[var(--color-quality-fair)]"
          : "bg-[var(--color-quality-poor)]"
      : status === "denied" || status === "unavailable" || status === "lost"
        ? "bg-[var(--color-rose)]"
        : "bg-[var(--color-gesture-idle)]";

  return (
    <div
      className="fixed top-5 right-5 z-20 flex flex-col items-end gap-1.5 sm:top-9 sm:right-9"
      role="region"
      aria-label="Camera tracking controls"
    >
      <div
        className={`flex items-center gap-2.5 rounded-full border border-[var(--color-hairline)] px-3 py-1.5 text-xs ${glassClass}`}
      >
        <span className={`h-2 w-2 rounded-full ${dotColor}`} />
        <span className="font-mono text-[11px] tracking-[0.06em] text-[var(--color-paper)] uppercase">
          {status === "ready"
            ? `Cam · ${qualityLevel}`
            : status === "requesting"
              ? "Starting"
              : status === "lost"
                ? "Cam · lost"
                : "Mouse mode"}
        </span>

        {status === "ready" ? (
          <button
            type="button"
            onClick={onStopCamera}
            aria-label="Stop camera"
            className="rounded-full bg-[var(--color-rose)]/20 px-2.5 py-0.5 text-[11px] font-medium text-[var(--color-paper)] transition-colors hover:bg-[var(--color-rose)]/35 focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none"
          >
            Stop camera
          </button>
        ) : (
          <button
            type="button"
            onClick={onStartCamera}
            disabled={status === "requesting"}
            aria-label={status === "lost" ? "Reconnect camera" : "Enable camera hand tracking"}
            className="rounded-full bg-[var(--color-accent)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--color-ink)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none"
          >
            {status === "requesting"
              ? "Starting..."
              : status === "lost"
                ? "Reconnect"
                : "Enable camera"}
          </button>
        )}
      </div>

      {(status === "denied" || status === "unavailable" || status === "lost") &&
        errorMessage && (
          <p className="max-w-xs rounded-[10px] border border-[var(--color-hairline)] bg-[var(--color-glass-dark)] px-2.5 py-1 text-[11px] text-[var(--color-rose)]">
            {errorMessage}
          </p>
        )}
    </div>
  );
}
