import { useEffect, useRef, useState } from "react";
import type { GestureConfig } from "../gestures/config";
import { handStore, type GestureLabel } from "../store/handStore";
import { useUiStore } from "../store/uiStore";

export type RecordedHand = {
  handedness: "Left" | "Right";
  landmarks: [number, number, number][];
  worldLandmarks?: [number, number, number][];
};

export type RecordedFrame = {
  t: number;
  videoWidth: number;
  videoHeight: number;
  label?: GestureLabel;
  hands: RecordedHand[];
};

export type RecordingMetadata = {
  recordedAt: string;
  camera: string;
  lighting: "low" | "normal" | "bright";
  handedness: "auto" | "Left" | "Right";
};

export type RecordedEnvelopeV2 = {
  version: 2;
  metadata: RecordingMetadata;
  frames: RecordedFrame[];
};

export type DebugPanelProps = {
  config: GestureConfig;
  isRecording: boolean;
  isReplaying: boolean;
  recordedCount: number;
  recordCapReached?: boolean;
  recordLabel?: GestureLabel;
  recordLighting?: "low" | "normal" | "bright";
  onRecordLabelChange?: (label: GestureLabel) => void;
  onRecordLightingChange?: (lighting: "low" | "normal" | "bright") => void;
  onToggleRecord: () => void;
  onExportRecording: () => void;
  onReplayFile: (frames: RecordedFrame[]) => void;
  onStopReplay: () => void;
};

type SliderSpec = {
  key:
    | "PINCH_ENTER"
    | "PINCH_EXIT"
    | "SWIPE_MIN_SPEED"
    | "SWIPE_MIN_DISTANCE"
    | "DWELL_MS";
  label: string;
  min: number;
  max: number;
  step: number;
};

const SLIDERS: readonly SliderSpec[] = [
  { key: "PINCH_ENTER", label: "Pinch Enter", min: 0.1, max: 0.4, step: 0.01 },
  { key: "PINCH_EXIT", label: "Pinch Exit", min: 0.2, max: 0.6, step: 0.01 },
  { key: "SWIPE_MIN_SPEED", label: "Swipe Speed", min: 0.5, max: 4.0, step: 0.1 },
  { key: "SWIPE_MIN_DISTANCE", label: "Swipe Dist", min: 0.1, max: 0.6, step: 0.02 },
  { key: "DWELL_MS", label: "Dwell (ms)", min: 250, max: 1500, step: 50 },
];

/**
 * Developer HUD toggled with the `D` key. Displays FPS, inference ms, latency,
 * live threshold sliders, and JSON fixture Record/Replay controls.
 */
export function DebugPanel({
  config,
  isRecording,
  isReplaying,
  recordedCount,
  recordCapReached = false,
  recordLabel = "none",
  recordLighting = "normal",
  onRecordLabelChange,
  onRecordLightingChange,
  onToggleRecord,
  onExportRecording,
  onReplayFile,
  onStopReplay,
}: DebugPanelProps) {
  const debugEnabled =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).has("debug");
  const [open, setOpen] = useState(false);
  const [, setSliderTick] = useState(0);
  const metricsRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const aimAssistEnabled = useUiStore((state) => state.aimAssistEnabled);
  const lookaheadMs = useUiStore((state) => state.lookaheadMs);
  const qualityTier = useUiStore((state) => state.qualityTier);
  const setAimAssistEnabled = useUiStore((state) => state.setAimAssistEnabled);
  const setLookaheadMs = useUiStore((state) => state.setLookaheadMs);

  useEffect(() => {
    if (!debugEnabled) return;
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.key === "d" || e.key === "D") {
        setOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [debugEnabled]);

  useEffect(() => {
    if (!debugEnabled || !open) return;
    let rafId = 0;
    let lastTime = performance.now();
    let lastRenderedFrames = handStore.renderedFrames;
    let fpsSmoothed = 0;
    let rFpsSmoothed = 0;

    const tick = (now: number): void => {
      const dtMs = Math.max(now - lastTime, 1);
      lastTime = now;
      const instantFps = 1000 / dtMs;
      fpsSmoothed = fpsSmoothed === 0 ? instantFps : fpsSmoothed * 0.9 + instantFps * 0.1;
      const dFrames = Math.max(0, handStore.renderedFrames - lastRenderedFrames);
      lastRenderedFrames = handStore.renderedFrames;
      const instantRFps = (dFrames * 1000) / dtMs;
      rFpsSmoothed = rFpsSmoothed === 0 ? instantRFps : rFpsSmoothed * 0.9 + instantRFps * 0.1;

      if (metricsRef.current) {
        const p2 = handStore.pinchRatio2d > 0 ? handStore.pinchRatio2d.toFixed(2) : "--";
        const p3 = handStore.pinchRatio3d !== null ? handStore.pinchRatio3d.toFixed(2) : "--";
        metricsRef.current.textContent = `FPS ${fpsSmoothed.toFixed(0)} | rFPS ${rFpsSmoothed.toFixed(0)} | Inf ${handStore.inferenceMs.toFixed(1)} ms | Lat ${handStore.latencyMs.toFixed(1)} ms (${handStore.latencySource}) | Hand ${handStore.rawHandedness}→${handStore.correctedHandedness} | Pinch ${p2}/${p3}`;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
    };
  }, [debugEnabled, open]);

  if (!debugEnabled) return null;

  if (!open) {
    return (
      <div className="pointer-events-none fixed right-6 bottom-6 z-20 rounded-md border border-[var(--color-hairline)] bg-[var(--color-glass-dark)] px-2.5 py-1 font-mono text-[11px] text-[var(--color-paper-dim)] backdrop-blur-[12px]">
        Press D for Debug
      </div>
    );
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>): void => {
    const file = e.target.files?.[0];
    if (!file) return;
    void file.text().then((raw) => {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        onReplayFile(parsed as RecordedFrame[]);
      } else if (
        typeof parsed === "object" &&
        parsed !== null &&
        "frames" in parsed &&
        Array.isArray(parsed.frames)
      ) {
        onReplayFile(parsed.frames as RecordedFrame[]);
      }
    });
    e.target.value = "";
  };

  return (
    <aside
      className="fixed right-6 bottom-6 z-30 w-72 space-y-3 rounded-[var(--radius-panel)] border border-[var(--color-hairline)] bg-[var(--color-glass-dark)] p-4 text-xs text-[var(--color-paper)] shadow-[var(--shadow-panel)] backdrop-blur-[18px]"
      aria-label="Debug panel"
    >
      <div className="flex items-center justify-between">
        <span className="font-mono text-[10px] font-semibold tracking-[0.14em] text-[var(--color-paper-dim)] uppercase">
          Debug HUD (D)
        </span>
        <button
          type="button"
          onClick={() => {
            setOpen(false);
          }}
          className="rounded px-2 py-1 font-mono text-[11px] text-[var(--color-paper-dim)] hover:bg-white/5 hover:text-[var(--color-paper)]"
        >
          Close
        </button>
      </div>

      <div
        ref={metricsRef}
        className="rounded-lg border border-[var(--color-hairline)] bg-[var(--color-ink)]/80 px-2.5 py-1.5 font-mono text-[11px] text-[var(--color-accent)] tabular-nums"
      >
        FPS -- | Inf -- ms | Lat -- ms
      </div>

      <div className="space-y-2">
        {SLIDERS.map((s) => (
          <label key={s.key} className="block space-y-0.5">
            <div className="flex justify-between font-mono text-[11px] text-[var(--color-paper-dim)]">
              <span>{s.label}</span>
              <span className="text-[var(--color-paper)] tabular-nums">
                {config[s.key].toFixed(s.step >= 1 ? 0 : 2)}
              </span>
            </div>
            <input
              type="range"
              min={s.min}
              max={s.max}
              step={s.step}
              value={config[s.key]}
              onChange={(e) => {
                config[s.key] = Number(e.target.value);
                setSliderTick((t) => t + 1);
              }}
              className="w-full accent-[var(--color-accent)]"
            />
          </label>
        ))}
      </div>

      <div className="space-y-1.5 border-t border-[var(--color-hairline)] pt-2">
        <div className="flex items-center justify-between font-mono text-[11px] text-[var(--color-paper-dim)]">
          <span>Quality Tier</span>
          <span className="text-[var(--color-quality-good)] uppercase">{qualityTier}</span>
        </div>
        <label className="flex items-center justify-between font-mono text-[11px] text-[var(--color-paper-dim)]">
          <span>Aim Assist (A/B)</span>
          <input
            type="checkbox"
            checked={aimAssistEnabled}
            onChange={(e) => {
              setAimAssistEnabled(e.target.checked);
            }}
            className="accent-[var(--color-accent)]"
          />
        </label>
        <label className="block space-y-0.5">
          <div className="flex justify-between font-mono text-[11px] text-[var(--color-paper-dim)]">
            <span>Lookahead (ms)</span>
            <span className="text-[var(--color-paper)] tabular-nums">{lookaheadMs}</span>
          </div>
          <input
            type="range"
            min={0}
            max={80}
            step={5}
            value={lookaheadMs}
            onChange={(e) => {
              setLookaheadMs(Number(e.target.value));
            }}
            className="w-full accent-[var(--color-accent)]"
          />
        </label>
      </div>

      {recordCapReached && (
        <p className="font-mono text-[10px] text-[var(--color-rose)]" role="status">
          Recording cap reached (3600 frames). Save or start a new recording.
        </p>
      )}

      <div className="grid grid-cols-2 gap-2 border-t border-[var(--color-hairline)] pt-2 font-mono text-[10px] text-[var(--color-paper-dim)]">
        <label className="space-y-0.5">
          <span>Segment label</span>
          <select
            value={recordLabel}
            onChange={(e) => {
              onRecordLabelChange?.(e.target.value as GestureLabel);
            }}
            className="w-full rounded border border-[var(--color-hairline)] bg-[var(--color-ink)] px-1.5 py-1 text-[11px] text-[var(--color-paper)]"
          >
            <option value="none">none</option>
            <option value="point">point</option>
            <option value="pinch">pinch</option>
            <option value="fist">fist</option>
            <option value="open">open</option>
          </select>
        </label>
        <label className="space-y-0.5">
          <span>Lighting</span>
          <select
            value={recordLighting}
            onChange={(e) => {
              onRecordLightingChange?.(e.target.value as "low" | "normal" | "bright");
            }}
            className="w-full rounded border border-[var(--color-hairline)] bg-[var(--color-ink)] px-1.5 py-1 text-[11px] text-[var(--color-paper)]"
          >
            <option value="normal">normal</option>
            <option value="low">low</option>
            <option value="bright">bright</option>
          </select>
        </label>
      </div>

      <div className="flex flex-wrap gap-2 pt-1">
        <button
          type="button"
          onClick={onToggleRecord}
          className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] font-medium transition ${
            isRecording
              ? "border-[var(--color-rose)]/50 bg-[var(--color-rose)]/20 text-[var(--color-paper)]"
              : "border-[var(--color-hairline)] bg-white/5 text-[var(--color-paper)] hover:bg-white/10"
          }`}
        >
          {isRecording ? `Stop Rec (${String(recordedCount)})` : "Record"}
        </button>
        {recordedCount > 0 && !isRecording && (
          <button
            type="button"
            onClick={onExportRecording}
            className="rounded-lg border border-[var(--color-sky)]/40 bg-[var(--color-sky)]/15 px-2.5 py-1 font-mono text-[11px] font-medium text-[var(--color-paper)] hover:bg-[var(--color-sky)]/25"
          >
            Save JSON
          </button>
        )}
        {isReplaying ? (
          <button
            type="button"
            onClick={onStopReplay}
            className="rounded-lg border border-[var(--color-accent)]/40 bg-[var(--color-accent)]/15 px-2.5 py-1 font-mono text-[11px] font-medium text-[var(--color-accent)]"
          >
            Stop Replay
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              fileInputRef.current?.click();
            }}
            className="rounded-lg border border-[var(--color-hairline)] bg-white/5 px-2.5 py-1 font-mono text-[11px] font-medium text-[var(--color-paper)] hover:bg-white/10"
          >
            Replay JSON
          </button>
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept=".json"
          onChange={handleFileChange}
          className="hidden"
        />
      </div>
    </aside>
  );
}
