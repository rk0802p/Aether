import { useEffect, useState } from "react";
import { useUiStore } from "../store/uiStore";

export type ActionDockProps = {
  clipSupported: boolean;
  clipRecording: boolean;
  hasCustomModel: boolean;
  wireframeMode: boolean;
  onSnap: () => void;
  onResetView: () => void;
  onCopyLink: () => void;
  onLoadModel: () => void;
  onClearModel: () => void;
  onToggleWireframe: () => void;
  onToggleClip: () => void;
  onOpenSettings: () => void;
};

/**
 * Bottom-right vertical icon dock for Snap, Reset, Copy Link, Load GLB, Wireframe, 10s Clip Record, Settings, and #bench.
 * Uses inline SVGs and 44px touch targets.
 */
export function ActionDock({
  clipSupported,
  clipRecording,
  hasCustomModel,
  wireframeMode,
  onSnap,
  onResetView,
  onCopyLink,
  onLoadModel,
  onClearModel,
  onToggleWireframe,
  onToggleClip,
  onOpenSettings,
}: ActionDockProps) {
  const qualityTier = useUiStore((state) => state.qualityTier);
  const [secondsLeft, setSecondsLeft] = useState(10);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (!copiedLink) return;
    const id = window.setTimeout(() => {
      setCopiedLink(false);
    }, 1400);
    return () => {
      window.clearTimeout(id);
    };
  }, [copiedLink]);

  useEffect(() => {
    if (!clipRecording) {
      setSecondsLeft(10);
      return;
    }
    const id = window.setInterval(() => {
      setSecondsLeft((s) => Math.max(1, s - 1));
    }, 1000);
    return () => {
      window.clearInterval(id);
    };
  }, [clipRecording]);

  const glassClass =
    qualityTier === "low"
      ? "bg-[var(--color-glass-dark)]"
      : qualityTier === "medium"
        ? "bg-[var(--color-glass)] backdrop-blur-sm"
        : "bg-[var(--color-glass)] backdrop-blur-[18px]";

  const btnBase =
    "relative flex h-11 w-11 items-center justify-center rounded-[12px] text-[var(--color-paper-dim)] transition-colors duration-150 hover:bg-white/10 hover:text-[var(--color-paper)] focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none";

  return (
    <div
      className={`fixed right-5 bottom-12 z-20 flex flex-col gap-1 rounded-[var(--radius-panel)] border border-[var(--color-hairline)] p-1 sm:right-9 sm:bottom-14 ${glassClass}`}
      role="toolbar"
      aria-label="Showcase actions"
    >
      <button
        type="button"
        onClick={onResetView}
        title="Reset view (R)"
        aria-label="Reset view"
        className={btnBase}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
          <path d="M3 3v5h5" />
        </svg>
      </button>

      <button
        type="button"
        onClick={() => {
          onCopyLink();
          setCopiedLink(true);
        }}
        title={copiedLink ? "Link copied" : "Copy shareable link"}
        aria-label={copiedLink ? "Link copied" : "Copy shareable link"}
        className={`${btnBase} ${copiedLink ? "text-[var(--color-accent)]" : ""}`}
      >
        {copiedLink ? (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polyline points="20 6 9 17 4 12" />
          </svg>
        ) : (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
            <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
          </svg>
        )}
      </button>

      <button
        type="button"
        onClick={hasCustomModel ? onClearModel : onLoadModel}
        title={hasCustomModel ? "Restore default model" : "Load local .glb model"}
        aria-label={hasCustomModel ? "Restore default model" : "Load local .glb model"}
        className={`${btnBase} ${hasCustomModel ? "text-[var(--color-accent)]" : ""}`}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="17 8 12 3 7 8" />
          <line x1="12" y1="3" x2="12" y2="15" />
        </svg>
      </button>

      <button
        type="button"
        onClick={onToggleWireframe}
        aria-pressed={wireframeMode}
        title="Wireframe inspection (W)"
        aria-label="Toggle wireframe inspection"
        className={`${btnBase} ${wireframeMode ? "bg-white/12 text-[var(--color-accent)]" : ""}`}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
          <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
          <line x1="12" y1="22.08" x2="12" y2="12" />
        </svg>
      </button>

      <button
        type="button"
        onClick={onSnap}
        title="Save PNG snapshot"
        aria-label="Save PNG snapshot"
        className={btnBase}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
          <circle cx="12" cy="13" r="4" />
        </svg>
      </button>

      {clipSupported && (
        <button
          type="button"
          onClick={onToggleClip}
          title={clipRecording ? "Stop 10s recording" : "Record 10s clip"}
          aria-label={clipRecording ? "Stop 10s recording" : "Record 10s clip"}
          className={`${btnBase} ${
            clipRecording ? "text-[var(--color-rose)] hover:text-[var(--color-rose)]" : ""
          }`}
        >
          {clipRecording ? (
            <span className="flex flex-col items-center justify-center gap-0.5">
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[var(--color-rose)]" />
              <span className="font-mono text-[9px] tabular-nums leading-none">
                {secondsLeft}s
              </span>
            </span>
          ) : (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <circle cx="12" cy="12" r="3.5" fill="currentColor" />
            </svg>
          )}
        </button>
      )}

      <button
        type="button"
        onClick={onOpenSettings}
        title="Settings"
        aria-label="Open settings"
        className={btnBase}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
      </button>

      <a
        href="#bench"
        title="Gesture benchmark"
        aria-label="Open gesture benchmark"
        className={btnBase}
      >
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 3v18h18" />
          <path d="M18 17V9" />
          <path d="M13 17V5" />
          <path d="M8 17v-3" />
        </svg>
      </a>
    </div>
  );
}
