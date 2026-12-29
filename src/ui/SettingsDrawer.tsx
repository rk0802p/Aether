import { useEffect, useRef } from "react";
import { clearCalibration } from "../calibration";
import { GESTURE_CONFIG } from "../gestures/config";
import { useUiStore } from "../store/uiStore";
import type { CameraDevice } from "../tracking/camera";
import { useFocusTrap } from "./useFocusTrap";

export type SettingsDrawerProps = {
  open: boolean;
  cameraDevices: CameraDevice[];
  onSelectCamera: (deviceId: string | null) => void;
  onClose: () => void;
  onOpenCalibration: () => void;
  onResetCalibration: (pinchEnter: number, pinchExit: number) => void;
  onStopCamera: () => void;
};

function SwitchRow({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex min-h-[44px] items-center justify-between gap-3">
      <span className="text-xs text-[var(--color-paper)]">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => {
          onChange(!checked);
        }}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border border-[var(--color-hairline)] transition-colors focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none ${
          checked ? "bg-[var(--color-accent)]" : "bg-white/10"
        }`}
      >
        <span
          className={`inline-block h-4 w-4 rounded-full transition-transform ${
            checked
              ? "translate-x-5.5 bg-[var(--color-ink)]"
              : "translate-x-1 bg-[var(--color-paper)]"
          }`}
        />
      </button>
    </div>
  );
}

/**
 * Right-side glass slide-over drawer with Tracking, Display, and Audio sections,
 * accessible switches, Escape-to-close, and initial focus management.
 */
export function SettingsDrawer({
  open,
  cameraDevices,
  onSelectCamera,
  onClose,
  onOpenCalibration,
  onResetCalibration,
  onStopCamera,
}: SettingsDrawerProps) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const drawerRef = useRef<HTMLElement | null>(null);
  useFocusTrap(drawerRef, open);

  const trackingStatus = useUiStore((state) => state.trackingStatus);
  const clutchEnabled = useUiStore((state) => state.clutchEnabled);
  const aimAssistEnabled = useUiStore((state) => state.aimAssistEnabled);
  const lookaheadMs = useUiStore((state) => state.lookaheadMs);
  const dominantHand = useUiStore((state) => state.dominantHand);
  const selectedCameraId = useUiStore((state) => state.selectedCameraId);
  const showOverlay = useUiStore((state) => state.showOverlay);
  const showHandGhost = useUiStore((state) => state.showHandGhost);
  const soundEnabled = useUiStore((state) => state.soundEnabled);
  const reducedMotionOverride = useUiStore(
    (state) => state.reducedMotionOverride,
  );
  const dragMotionEnabled = useUiStore((state) => state.dragMotionEnabled);
  const dragMotionStrength = useUiStore((state) => state.dragMotionStrength);
  const qualityTier = useUiStore((state) => state.qualityTier);

  const setClutchEnabled = useUiStore((state) => state.setClutchEnabled);
  const setAimAssistEnabled = useUiStore((state) => state.setAimAssistEnabled);
  const setLookaheadMs = useUiStore((state) => state.setLookaheadMs);
  const setDominantHand = useUiStore((state) => state.setDominantHand);
  const setShowOverlay = useUiStore((state) => state.setShowOverlay);
  const setShowHandGhost = useUiStore((state) => state.setShowHandGhost);
  const setSoundEnabled = useUiStore((state) => state.setSoundEnabled);
  const setReducedMotionOverride = useUiStore(
    (state) => state.setReducedMotionOverride,
  );
  const setDragMotionEnabled = useUiStore((state) => state.setDragMotionEnabled);
  const setDragMotionStrength = useUiStore(
    (state) => state.setDragMotionStrength,
  );

  useEffect(() => {
    if (!open) return;
    closeBtnRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const glassClass =
    qualityTier === "low"
      ? "bg-[#0B0D18]/98"
      : "bg-[#0B0D18]/95 backdrop-blur-[18px]";

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-[#090B16]/35"
      onClick={onClose}
    >
      <aside
        ref={drawerRef}
        className={`flex h-full w-80 max-w-[90vw] flex-col justify-between border-l border-white/12 p-5 text-[var(--color-paper)] shadow-[-20px_0_50px_rgba(0,0,0,0.55)] ${glassClass}`}
        aria-label="Settings"
        role="dialog"
        aria-modal="true"
        onClick={(e) => {
          e.stopPropagation();
        }}
      >
        <div className="space-y-6 overflow-y-auto pr-1">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Settings</h2>
            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label="Close settings"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--color-hairline)] text-[var(--color-paper-dim)] hover:bg-white/10 hover:text-[var(--color-paper)] focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none"
            >
              ✕
            </button>
          </div>

          {/* Tracking */}
          <section className="space-y-2">
            <h3 className="font-mono text-[11px] tracking-[0.08em] text-[var(--color-paper-dim)] uppercase">
              Tracking
            </h3>
            <SwitchRow
              label="Engage clutch (palm hold)"
              checked={clutchEnabled}
              onChange={setClutchEnabled}
            />
            <SwitchRow
              label="Aim assist"
              checked={aimAssistEnabled}
              onChange={setAimAssistEnabled}
            />
            <label className="block space-y-1.5 py-1">
              <div className="flex justify-between text-xs">
                <span>Responsiveness (lookahead)</span>
                <span className="font-mono text-[11px] text-[var(--color-paper-dim)] tabular-nums">
                  {lookaheadMs} ms
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={60}
                step={5}
                value={lookaheadMs}
                onChange={(e) => {
                  setLookaheadMs(Number(e.target.value));
                }}
                className="w-full accent-[var(--color-accent)]"
              />
            </label>
            <div className="space-y-1.5 py-1">
              <span className="text-xs">Dominant hand</span>
              <div
                className="grid grid-cols-3 gap-1 rounded-lg border border-[var(--color-hairline)] p-1"
                role="radiogroup"
                aria-label="Dominant hand"
              >
                {(["auto", "Left", "Right"] as const).map((hand) => (
                  <button
                    key={hand}
                    type="button"
                    role="radio"
                    aria-checked={dominantHand === hand}
                    onClick={() => {
                      setDominantHand(hand);
                    }}
                    className={`rounded-md py-1 font-mono text-[11px] uppercase transition-colors ${
                      dominantHand === hand
                        ? "bg-[var(--color-accent)] font-semibold text-[var(--color-ink)]"
                        : "text-[var(--color-paper-dim)] hover:text-[var(--color-paper)]"
                    }`}
                  >
                    {hand}
                  </button>
                ))}
              </div>
            </div>
            {cameraDevices.length > 0 && (
              <label className="block space-y-1.5 py-1">
                <span className="text-xs">Camera device</span>
                <select
                  aria-label="Camera device"
                  value={selectedCameraId ?? ""}
                  onChange={(e) => {
                    const nextId = e.target.value || null;
                    onSelectCamera(nextId);
                  }}
                  className="min-h-[38px] w-full rounded-lg border border-[var(--color-hairline)] bg-[var(--color-ink)] px-2.5 py-1.5 text-xs text-[var(--color-paper)] focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none"
                >
                  <option value="">System default</option>
                  {cameraDevices.map((cam) => (
                    <option key={cam.deviceId} value={cam.deviceId}>
                      {cam.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                disabled={trackingStatus !== "ready"}
                onClick={() => {
                  onClose();
                  onOpenCalibration();
                }}
                className="min-h-[36px] rounded-lg border border-[var(--color-hairline)] bg-white/10 px-3 py-1 text-xs font-medium text-[var(--color-paper)] hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none"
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
                className="min-h-[36px] rounded-lg border border-[var(--color-hairline)] px-3 py-1 text-xs text-[var(--color-paper-dim)] hover:bg-white/10 hover:text-[var(--color-paper)] focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none"
              >
                Reset defaults
              </button>
            </div>
          </section>

          {/* Display */}
          <section className="space-y-2 border-t border-[var(--color-hairline)] pt-4">
            <h3 className="font-mono text-[11px] tracking-[0.08em] text-[var(--color-paper-dim)] uppercase">
              Display
            </h3>
            <SwitchRow
              label="Hand skeleton overlay"
              checked={showOverlay}
              onChange={setShowOverlay}
            />
            <SwitchRow
              label="3D hand ghost"
              checked={showHandGhost}
              onChange={setShowHandGhost}
            />
            <SwitchRow
              label="Drag tilt & spin"
              checked={dragMotionEnabled}
              onChange={setDragMotionEnabled}
            />
            <label className="block space-y-1.5 py-1">
              <div className="flex justify-between text-xs">
                <span>Drag tilt & spin strength</span>
                <span className="font-mono text-[11px] text-[var(--color-paper-dim)] tabular-nums">
                  {dragMotionStrength}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={150}
                step={5}
                value={dragMotionStrength}
                disabled={!dragMotionEnabled}
                onChange={(e) => {
                  setDragMotionStrength(Number(e.target.value));
                }}
                className="w-full accent-[var(--color-accent)] disabled:opacity-40"
              />
            </label>
            <div className="space-y-1.5 pt-1">
              <span className="text-xs">Reduced motion</span>
              <div
                className="grid grid-cols-3 gap-1 rounded-lg border border-[var(--color-hairline)] p-1"
                role="radiogroup"
                aria-label="Reduced motion"
              >
                {(["auto", "on", "off"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    role="radio"
                    aria-checked={reducedMotionOverride === mode}
                    onClick={() => {
                      setReducedMotionOverride(mode);
                    }}
                    className={`rounded-md py-1 font-mono text-[11px] uppercase transition-colors ${
                      reducedMotionOverride === mode
                        ? "bg-[var(--color-accent)] font-semibold text-[var(--color-ink)]"
                        : "text-[var(--color-paper-dim)] hover:text-[var(--color-paper)]"
                    }`}
                  >
                    {mode === "auto" ? "System" : mode}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Audio */}
          <section className="space-y-2 border-t border-[var(--color-hairline)] pt-4">
            <h3 className="font-mono text-[11px] tracking-[0.08em] text-[var(--color-paper-dim)] uppercase">
              Audio
            </h3>
            <SwitchRow
              label="Sound effects"
              checked={soundEnabled}
              onChange={setSoundEnabled}
            />
          </section>

          {/* About / Attribution */}
          <section className="space-y-1.5 border-t border-[var(--color-hairline)] pt-4 text-[11px] leading-relaxed text-[var(--color-paper-dim)]">
            <h3 className="font-mono text-[11px] tracking-[0.08em] text-[var(--color-paper-dim)] uppercase">
              About
            </h3>
            <p>
              Hero shoe model (MaterialsVariantsShoe) by Shopify via KhronosGroup
              glTF-Sample-Assets, licensed under CC-BY 4.0.
            </p>
            <p>Hand tracking powered locally by MediaPipe HandLandmarker (Apache-2.0).</p>
          </section>
        </div>

        {trackingStatus === "ready" && (
          <div className="border-t border-[var(--color-hairline)] pt-4">
            <button
              type="button"
              onClick={() => {
                onStopCamera();
                onClose();
              }}
              className="min-h-[44px] w-full rounded-[12px] border border-[var(--color-rose)]/40 bg-[var(--color-rose)]/15 px-3 py-2 text-xs font-semibold text-[var(--color-rose)] transition-colors hover:bg-[var(--color-rose)]/25 focus-visible:ring-2 focus-visible:ring-[var(--color-rose)] focus-visible:outline-none"
            >
              Stop camera
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
