import { useState } from "react";
import { clearCalibration } from "../calibration";
import { GESTURE_CONFIG } from "../gestures/config";
import { useUiStore, type ReducedMotionOverride } from "../store/uiStore";

export type SettingsDrawerProps = {
  onOpenCalibration: () => void;
  onResetCalibration: (pinchEnter: number, pinchExit: number) => void;
  onStopCamera: () => void;
};

/**
 * Compact settings popover for reliability preferences:
 * clutch mode, hand overlay visibility, reduced motion override, and recalibration.
 */
export function SettingsDrawer({
  onOpenCalibration,
  onResetCalibration,
  onStopCamera,
}: SettingsDrawerProps) {
  const [open, setOpen] = useState(false);

  const trackingStatus = useUiStore((state) => state.trackingStatus);
  const clutchEnabled = useUiStore((state) => state.clutchEnabled);
  const showOverlay = useUiStore((state) => state.showOverlay);
  const showHandGhost = useUiStore((state) => state.showHandGhost);
  const soundEnabled = useUiStore((state) => state.soundEnabled);
  const reducedMotionOverride = useUiStore(
    (state) => state.reducedMotionOverride,
  );

  const setClutchEnabled = useUiStore((state) => state.setClutchEnabled);
  const setShowOverlay = useUiStore((state) => state.setShowOverlay);
  const setShowHandGhost = useUiStore((state) => state.setShowHandGhost);
  const setSoundEnabled = useUiStore((state) => state.setSoundEnabled);
  const setReducedMotionOverride = useUiStore(
    (state) => state.setReducedMotionOverride,
  );

  return (
    <div className="fixed top-32 right-6 z-30">
      {!open ? (
        <button
          type="button"
          onClick={() => {
            setOpen(true);
          }}
          aria-label="Open settings"
          className="rounded-lg border border-neutral-800 bg-neutral-900/85 px-3 py-1.5 text-xs font-medium text-neutral-300 shadow-lg backdrop-blur hover:bg-neutral-800 hover:text-neutral-100 focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none"
        >
          Settings
        </button>
      ) : (
        <aside
          className="w-72 space-y-3 rounded-xl border border-neutral-800 bg-neutral-900/95 p-4 text-xs text-neutral-200 shadow-2xl backdrop-blur"
          aria-label="Settings"
        >
          <div className="flex items-center justify-between">
            <span className="font-semibold tracking-wider text-neutral-400 uppercase">
              Settings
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

          <label className="flex items-center justify-between gap-2">
            <span className="text-neutral-300">Engage clutch (palm hold)</span>
            <input
              type="checkbox"
              checked={clutchEnabled}
              onChange={(e) => {
                setClutchEnabled(e.target.checked);
              }}
              className="accent-cyan-400"
            />
          </label>

          <label className="flex items-center justify-between gap-2">
            <span className="text-neutral-300">Show hand skeleton</span>
            <input
              type="checkbox"
              checked={showOverlay}
              onChange={(e) => {
                setShowOverlay(e.target.checked);
              }}
              className="accent-cyan-400"
            />
          </label>

          <label className="flex items-center justify-between gap-2">
            <span className="text-neutral-300">3D hand ghost</span>
            <input
              type="checkbox"
              checked={showHandGhost}
              onChange={(e) => {
                setShowHandGhost(e.target.checked);
              }}
              className="accent-cyan-400"
            />
          </label>

          <label className="flex items-center justify-between gap-2">
            <span className="text-neutral-300">Sound effects</span>
            <input
              type="checkbox"
              checked={soundEnabled}
              onChange={(e) => {
                setSoundEnabled(e.target.checked);
              }}
              className="accent-cyan-400"
            />
          </label>

          <label className="flex items-center justify-between gap-2">
            <span className="text-neutral-300">Reduced motion</span>
            <select
              value={reducedMotionOverride}
              onChange={(e) => {
                setReducedMotionOverride(
                  e.target.value as ReducedMotionOverride,
                );
              }}
              className="rounded border border-neutral-700 bg-neutral-800 px-2 py-1 text-neutral-200"
            >
              <option value="auto">System</option>
              <option value="on">On</option>
              <option value="off">Off</option>
            </select>
          </label>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              disabled={trackingStatus !== "ready"}
              onClick={() => {
                setOpen(false);
                onOpenCalibration();
              }}
              className="rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-1 font-medium text-cyan-200 hover:bg-cyan-500/25 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Recalibrate pinch
            </button>
            <button
              type="button"
              onClick={() => {
                clearCalibration();
                onResetCalibration(
                  GESTURE_CONFIG.PINCH_ENTER,
                  GESTURE_CONFIG.PINCH_EXIT,
                );
              }}
              className="rounded-lg border border-neutral-700 bg-neutral-800 px-2.5 py-1 font-medium text-neutral-300 hover:bg-neutral-700"
            >
              Reset defaults
            </button>
            {trackingStatus === "ready" && (
              <button
                type="button"
                onClick={() => {
                  onStopCamera();
                  setOpen(false);
                }}
                className="rounded-lg border border-red-500/40 bg-red-500/15 px-2.5 py-1 font-medium text-red-200 hover:bg-red-500/25"
              >
                Stop camera
              </button>
            )}
          </div>
        </aside>
      )}
    </div>
  );
}
