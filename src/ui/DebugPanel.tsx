import { useEffect, useRef, useState } from "react";
import type { GestureConfig } from "../gestures/config";
import { handStore } from "../store/handStore";
import { useUiStore } from "../store/uiStore";

export type RecordedHand = {
  handedness: "Left" | "Right";
  landmarks: [number, number, number][];
};

export type RecordedFrame = {
  t: number;
  videoWidth: number;
  videoHeight: number;
  hands: RecordedHand[];
};

export type DebugPanelProps = {
  config: GestureConfig;
  isRecording: boolean;
  isReplaying: boolean;
  recordedCount: number;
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
  onToggleRecord,
  onExportRecording,
  onReplayFile,
  onStopReplay,
}: DebugPanelProps) {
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
  }, []);

  useEffect(() => {
    if (!open) return;
    let rafId = 0;
    let lastTime = performance.now();
    let fpsSmoothed = 0;

    const tick = (now: number): void => {
      const dtMs = Math.max(now - lastTime, 1);
      lastTime = now;
      const instantFps = 1000 / dtMs;
      fpsSmoothed = fpsSmoothed === 0 ? instantFps : fpsSmoothed * 0.9 + instantFps * 0.1;

      if (metricsRef.current) {
        metricsRef.current.textContent = `FPS ${fpsSmoothed.toFixed(0)} | Inf ${handStore.inferenceMs.toFixed(1)} ms | Lat ${handStore.latencyMs.toFixed(1)} ms`;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
    };
  }, [open]);

  if (!open) {
    return (
      <div className="pointer-events-none fixed bottom-6 right-6 z-20 rounded-md border border-neutral-800 bg-neutral-900/70 px-2.5 py-1 font-mono text-[11px] text-neutral-500">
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
      }
    });
    e.target.value = "";
  };

  return (
    <aside
      className="fixed right-6 bottom-6 z-30 w-72 space-y-3 rounded-xl border border-neutral-800 bg-neutral-900/95 p-4 text-xs text-neutral-200 shadow-2xl backdrop-blur"
      aria-label="Debug panel"
    >
      <div className="flex items-center justify-between">
        <span className="font-semibold tracking-wider text-neutral-400 uppercase">
          Debug HUD (D)
        </span>
        <button
          type="button"
          onClick={() => {
            setOpen(false);
          }}
          className="rounded px-1.5 py-0.5 text-neutral-400 hover:bg-neutral-800 hover:text-neutral-100"
        >
          Close
        </button>
      </div>

      <div
        ref={metricsRef}
        className="rounded-lg bg-neutral-950 px-2.5 py-1.5 font-mono text-[11px] text-cyan-300"
      >
        FPS -- | Inf -- ms | Lat -- ms
      </div>

      <div className="space-y-2">
        {SLIDERS.map((s) => (
          <label key={s.key} className="block space-y-0.5">
            <div className="flex justify-between text-[11px] text-neutral-400">
              <span>{s.label}</span>
              <span className="font-mono text-neutral-200">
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
              className="w-full accent-cyan-400"
            />
          </label>
        ))}
      </div>

      <div className="space-y-1.5 border-t border-neutral-800 pt-2">
        <div className="flex items-center justify-between text-[11px] text-neutral-400">
          <span>Quality Tier</span>
          <span className="font-mono uppercase text-emerald-300">{qualityTier}</span>
        </div>
        <label className="flex items-center justify-between text-[11px] text-neutral-400">
          <span>Aim Assist (A/B)</span>
          <input
            type="checkbox"
            checked={aimAssistEnabled}
            onChange={(e) => {
              setAimAssistEnabled(e.target.checked);
            }}
            className="accent-cyan-400"
          />
        </label>
        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] text-neutral-400">
            <span>Lookahead (ms)</span>
            <span className="font-mono text-neutral-200">{lookaheadMs}</span>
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
            className="w-full accent-cyan-400"
          />
        </label>
      </div>

      <div className="flex flex-wrap gap-2 pt-1">
        <button
          type="button"
          onClick={onToggleRecord}
          className={`rounded-lg border px-2.5 py-1 font-medium transition ${
            isRecording
              ? "border-red-500/50 bg-red-500/20 text-red-200"
              : "border-neutral-700 bg-neutral-800 text-neutral-200 hover:bg-neutral-700"
          }`}
        >
          {isRecording ? `Stop Rec (${String(recordedCount)})` : "Record"}
        </button>
        {recordedCount > 0 && !isRecording && (
          <button
            type="button"
            onClick={onExportRecording}
            className="rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-1 font-medium text-cyan-200 hover:bg-cyan-500/25"
          >
            Save JSON
          </button>
        )}
        {isReplaying ? (
          <button
            type="button"
            onClick={onStopReplay}
            className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 font-medium text-amber-200"
          >
            Stop Replay
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              fileInputRef.current?.click();
            }}
            className="rounded-lg border border-neutral-700 bg-neutral-800 px-2.5 py-1 font-medium text-neutral-200 hover:bg-neutral-700"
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
