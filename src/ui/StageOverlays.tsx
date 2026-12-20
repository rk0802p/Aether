import { inputBus } from "../input/inputBus";
import { formatLookHash } from "../lib/shareLook";
import { downloadCanvasScreenshot } from "../recorder/clipRecorder";
import { LIGHTING_PRESETS, MATERIAL_PRESETS } from "../scene/presets";
import { useUiStore } from "../store/uiStore";
import { ActionDock } from "./ActionDock";

/**
 * Screen-reader live region announcing room/material/lighting changes.
 * Isolated leaf subscriber so changes never re-render App.
 */
export function LiveAnnouncer() {
  const roomIndex = useUiStore((state) => state.roomIndex);
  const materialIndex = useUiStore((state) => state.materialIndex);
  const lightingIndex = useUiStore((state) => state.lightingIndex);

  return (
    <div className="sr-only" aria-live="polite" aria-atomic="true">
      {`Room ${["Showroom", "Materials", "Studio"][roomIndex] ?? "Showroom"}. Material ${MATERIAL_PRESETS[materialIndex]?.name ?? "Original Finish"}. Lighting ${LIGHTING_PRESETS[lightingIndex]?.name ?? "Daybreak"}.`}
    </div>
  );
}

/**
 * Displays the active custom model name with a quick Reset button.
 */
export function CustomModelBadge({ onReset }: { onReset: () => void }) {
  const customModelName = useUiStore((state) => state.customModelName);
  if (!customModelName) return null;

  return (
    <div
      className="fixed bottom-6 left-1/2 z-20 hidden -translate-x-1/2 items-center gap-2 rounded-full border border-[var(--color-hairline)] bg-[var(--color-glass)] px-3 py-1 font-mono text-[11px] text-[var(--color-paper-dim)] backdrop-blur-[12px] sm:flex"
      role="status"
    >
      <span className="max-w-[180px] truncate">{customModelName}</span>
      <button
        type="button"
        onClick={onReset}
        className="text-[var(--color-accent)] hover:underline focus-visible:outline-none"
      >
        Reset
      </button>
    </div>
  );
}

/**
 * Status banners for lost hand, clutch engagement prompt, and lighting quality hints.
 */
export function TrackingStatusBanners({
  showLostHint,
  handDetected,
}: {
  showLostHint: boolean;
  handDetected: boolean;
}) {
  const trackingStatus = useUiStore((state) => state.trackingStatus);
  const clutchEnabled = useUiStore((state) => state.clutchEnabled);
  const clutchEngaged = useUiStore((state) => state.clutchEngaged);
  const qualityHint = useUiStore((state) => state.qualityHint);

  return (
    <>
      {trackingStatus === "ready" && showLostHint && !handDetected && (
        <div
          className="pointer-events-none fixed top-24 left-1/2 z-20 -translate-x-1/2 rounded-full border border-[var(--color-hairline)] bg-[var(--color-glass)] px-4 py-1.5 text-xs text-[var(--color-paper)] backdrop-blur-[12px]"
          role="status"
        >
          Show your hand to the camera
        </div>
      )}

      {trackingStatus === "ready" &&
        clutchEnabled &&
        !clutchEngaged &&
        handDetected && (
          <div
            className="pointer-events-none fixed top-24 left-1/2 z-20 -translate-x-1/2 rounded-full border border-[var(--color-sky)]/35 bg-[var(--color-glass)] px-4 py-1.5 text-xs text-[var(--color-paper)] backdrop-blur-[12px]"
            role="status"
          >
            Hold an open palm still to engage
          </div>
        )}

      {qualityHint && (
        <div
          className="pointer-events-none fixed top-36 left-1/2 z-20 -translate-x-1/2 rounded-full border border-[var(--color-quality-fair)]/40 bg-[var(--color-glass-dark)] px-4 py-1.5 text-xs text-[var(--color-accent)] backdrop-blur-[12px]"
          role="status"
        >
          {qualityHint}
        </div>
      )}
    </>
  );
}

/**
 * Leaf wrapper around ActionDock so wireframe/customModel/look selectors
 * stay out of App.
 */
export function StageActionDock({
  stageRef,
  clipSupported,
  clipRecording,
  onLoadModel,
  onClearModel,
  onToggleClip,
  onOpenSettings,
}: {
  stageRef: React.RefObject<HTMLDivElement | null>;
  clipSupported: boolean;
  clipRecording: boolean;
  onLoadModel: () => void;
  onClearModel: () => void;
  onToggleClip: () => void;
  onOpenSettings: () => void;
}) {
  const customModelUrl = useUiStore((state) => state.customModelUrl);
  const wireframeMode = useUiStore((state) => state.wireframeMode);

  return (
    <ActionDock
      clipSupported={clipSupported}
      clipRecording={clipRecording}
      hasCustomModel={customModelUrl !== null}
      wireframeMode={wireframeMode}
      onSnap={() => {
        const canvas = stageRef.current?.querySelector("canvas");
        if (!canvas) return;
        const ui = useUiStore.getState();
        const roomName = ["Showroom", "Materials", "Studio"][ui.roomIndex] ?? "Showroom";
        const matName = MATERIAL_PRESETS[ui.materialIndex]?.name ?? "Original Finish";
        downloadCanvasScreenshot(canvas, `Aether · ${roomName} · ${matName}`);
      }}
      onResetView={() => {
        inputBus.emit({ type: "reset-view" });
      }}
      onCopyLink={() => {
        const ui = useUiStore.getState();
        const nextHash = formatLookHash(
          ui.roomIndex,
          ui.materialIndex,
          ui.lightingIndex,
        );
        window.history.replaceState(null, "", nextHash);
        void navigator.clipboard
          .writeText(window.location.href)
          .catch(() => undefined);
      }}
      onLoadModel={onLoadModel}
      onClearModel={onClearModel}
      onToggleWireframe={() => {
        useUiStore.getState().toggleWireframeMode();
      }}
      onToggleClip={onToggleClip}
      onOpenSettings={onOpenSettings}
    />
  );
}
