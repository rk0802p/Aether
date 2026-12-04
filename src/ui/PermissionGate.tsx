import type { TrackingStatus } from "../store/uiStore";

export type PermissionGateProps = {
  status: TrackingStatus;
  errorMessage: string | null;
  onStartCamera: () => void;
  onStopCamera: () => void;
};

/**
 * Camera permission and lifecycle controls. Always communicates on-device privacy
 * and preserves the mouse/touch fallback regardless of camera state.
 */
export function PermissionGate({
  status,
  errorMessage,
  onStartCamera,
  onStopCamera,
}: PermissionGateProps) {
  return (
    <div
      className="fixed top-6 right-6 z-20 flex max-w-xs flex-col gap-2 rounded-xl border border-neutral-800 bg-neutral-900/85 p-4 text-sm text-neutral-200 shadow-lg backdrop-blur"
      role="region"
      aria-label="Camera tracking controls"
    >
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-medium tracking-wider text-neutral-400 uppercase">
          Hand Tracking
        </span>
        {status === "ready" ? (
          <button
            type="button"
            onClick={onStopCamera}
            aria-label="Stop camera"
            className="rounded-lg border border-red-500/40 bg-red-500/15 px-3 py-1 text-xs font-medium text-red-200 transition hover:bg-red-500/25 focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none"
          >
            Stop camera
          </button>
        ) : (
          <button
            type="button"
            onClick={onStartCamera}
            disabled={status === "requesting"}
            aria-label="Enable camera hand tracking"
            className="rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1 text-xs font-medium text-cyan-200 transition hover:bg-cyan-500/25 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none"
          >
            {status === "requesting" ? "Starting..." : "Enable camera"}
          </button>
        )}
      </div>

      {status === "idle" && (
        <p className="text-xs text-neutral-400">
          Video never leaves your device. Mouse and touch fallback is always active.
        </p>
      )}
      {status === "ready" && (
        <p className="text-xs text-emerald-300/90">
          Tracking on-device. Show your hand to see the skeleton overlay.
        </p>
      )}
      {(status === "denied" || status === "unavailable" || status === "lost") && (
        <p className="text-xs text-amber-300/90">
          {errorMessage ??
            "Camera unavailable. Using mouse/touch fallback."}
        </p>
      )}
    </div>
  );
}
