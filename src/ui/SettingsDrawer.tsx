import { clearCalibration } from "../calibration";
import { GESTURE_CONFIG } from "../gestures/config";
import { useUiStore, type ReducedMotionOverride } from "../store/uiStore";

export type SettingsDrawerProps = {
  open: boolean;
  onClose: () => void;
  onOpenCalibration: () => void;
  onResetCalibration: (pinchEnter: number, pinchExit: number) => void;
  onStopCamera: () => void;
};

/**
 * Compact settings popover for reliability preferences:
 * clutch mode, hand overlay visibility, reduced motion override, and recalibration.
 */
export function SettingsDrawer({
  open,
  onClose,
  onOpenCalibration,
  onResetCalibration,
  onStopCamera,
}: SettingsDrawerProps) {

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

  if (!open) return null;

  return (
    <div className="fixed top-20 right-5 z-30 sm:right-9">
      <aside
        className="w-72 space-y-3 rounded-[var(--radius-panel)] border border-[var(--color-hairline)] bg-[var(--color-glass-dark)] p-4 text-xs text-[var(--color-paper)] shadow-2xl backdrop-blur-[18px]"
        aria-label="Settings"
      >
        <div className="flex items-center justify-between">
          <span className="font-mono text-[11px] font-semibold tracking-[0.08em] text-[var(--color-paper-dim)] uppercase">
            Settings
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded px-1.5 py-0.5 text-[var(--color-paper-dim)] hover:bg-white/10 hover:text-[var(--color-paper)]"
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
                onClose();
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
                  onClose();
                }}
                className="rounded-lg border border-red-500/40 bg-red-500/15 px-2.5 py-1 font-medium text-red-200 hover:bg-red-500/25"
              >
                Stop camera
              </button>
            )}
          </div>
      </aside>
    </div>
  );
}
