import { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { useClipRecording } from "./hooks/useClipRecording";
import { useCustomModel } from "./hooks/useCustomModel";
import { useGlobalShortcuts } from "./hooks/useGlobalShortcuts";
import { useLookHash } from "./hooks/useLookHash";
import { useTrackingSession } from "./hooks/useTrackingSession";
import { isWebGLAvailable } from "./scene/webgl";
import { useUiStore } from "./store/uiStore";
import { Backdrop } from "./ui/Backdrop";
import { CalibrationModal } from "./ui/CalibrationModal";
import { CameraChip } from "./ui/CameraChip";
import { ClipPreviewDialog } from "./ui/ClipPreviewDialog";
import { DebugPanel } from "./ui/DebugPanel";
import { Frame } from "./ui/Frame";
import { GestureHud } from "./ui/GestureHud";
import { HandOverlay } from "./ui/HandOverlay";
import { HintBar } from "./ui/HintBar";
import { LightReadout } from "./ui/LightReadout";
import { MaterialPreview2D } from "./ui/MaterialPreview2D";
import { MaterialReadout } from "./ui/MaterialReadout";
import { OfflineNotice } from "./ui/OfflineNotice";
import { Onboarding } from "./ui/Onboarding";
import { PermissionGate } from "./ui/PermissionGate";
import { PresetBar } from "./ui/PresetBar";
import { ProductHotspots } from "./ui/ProductHotspots";
import { RoomIndicator } from "./ui/RoomIndicator";
import { RoomTabs } from "./ui/RoomTabs";
import { SceneErrorBoundary } from "./ui/SceneErrorBoundary";
import { SettingsDrawer } from "./ui/SettingsDrawer";
import {
  CustomModelBadge,
  LiveAnnouncer,
  StageActionDock,
  TrackingStatusBanners,
} from "./ui/StageOverlays";

const Scene = lazy(() =>
  import("./scene/Scene").then((m) => ({ default: m.Scene })),
);
const BenchmarkPage = lazy(() =>
  import("./ui/BenchmarkPage").then((m) => ({ default: m.BenchmarkPage })),
);

export function App() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [calibrationOpen, setCalibrationOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [welcomeOpen, setWelcomeOpen] = useState(true);
  const [webglAvailable] = useState(() => isWebGLAvailable());

  const { isBenchRoute } = useLookHash();
  const customModel = useCustomModel();
  const clip = useClipRecording(stageRef, videoRef);
  const tracking = useTrackingSession(videoRef);
  const showOverlay = useUiStore((state) => state.showOverlay);

  const { stopReplay, stopTracking, setHandDetected } = tracking;
  const handleShortcutCleanup = useCallback(() => {
    stopReplay();
    stopTracking("idle");
  }, [stopReplay, stopTracking]);

  useGlobalShortcuts(stageRef, setHandDetected, handleShortcutCleanup);

  useEffect(() => {
    if (!welcomeOpen) return;
    const prefetch = (): void => {
      void import("./scene/Scene");
      const assetVer =
        typeof __ASSET_VERSION__ !== "undefined" ? __ASSET_VERSION__ : "dev";
      void fetch(`/assets/product.glb?v=${assetVer}`).catch(() => undefined);
    };
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(prefetch);
      return () => {
        window.cancelIdleCallback(id);
      };
    }
    const timer = window.setTimeout(prefetch, 200);
    return () => {
      window.clearTimeout(timer);
    };
  }, [welcomeOpen]);

  if (isBenchRoute) {
    return (
      <Suspense
        fallback={
          <div className="flex min-h-screen items-center justify-center bg-[var(--color-ink)] font-mono text-xs text-[var(--color-paper-dim)]">
            Loading Benchmark...
          </div>
        }
      >
        <BenchmarkPage />
      </Suspense>
    );
  }

  return (
    <div
      ref={stageRef}
      className="relative h-screen w-screen touch-none overflow-hidden text-[var(--color-paper)] select-none"
      aria-label="Aether spatial showcase"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          customModel.setIsDraggingGlb(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) {
          customModel.setIsDraggingGlb(false);
        }
      }}
      onDrop={(e) => {
        e.preventDefault();
        customModel.setIsDraggingGlb(false);
        const file = e.dataTransfer.files[0];
        if (file) customModel.loadCustomModelFile(file);
      }}
    >
      <input
        ref={customModel.modelInputRef}
        type="file"
        accept=".glb,.gltf"
        className="hidden"
        aria-label="Upload local 3D model"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) customModel.loadCustomModelFile(file);
          e.target.value = "";
        }}
      />
      <Backdrop />

      {!welcomeOpen &&
        (webglAvailable ? (
          <SceneErrorBoundary>
            <Suspense
              fallback={
                <div className="fixed inset-0 z-0 flex items-center justify-center text-xs tracking-wider text-[var(--color-paper-dim)] uppercase">
                  Loading 3D Showcase...
                </div>
              }
            >
              <Scene />
            </Suspense>
          </SceneErrorBoundary>
        ) : (
          <MaterialPreview2D
            title="WebGL Not Available"
            message="Your browser or device does not support WebGL rendering. You can still preview all material finishes in 2D below."
          />
        ))}

      <Frame />

      <video
        ref={videoRef}
        className="pointer-events-none fixed bottom-6 left-6 z-10 h-28 w-36 -scale-x-100 rounded-lg border border-[var(--color-hairline)] object-cover opacity-70"
        style={{ display: tracking.trackingStatus === "ready" ? "block" : "none" }}
        muted
        playsInline
      />

      <HandOverlay
        active={
          showOverlay &&
          (tracking.trackingStatus === "ready" || tracking.isReplaying)
        }
        handsRef={tracking.handsRef}
      />

      <RoomTabs />
      <PresetBar />
      <RoomIndicator />
      <LiveAnnouncer />
      <ProductHotspots visible={!welcomeOpen} />

      {!welcomeOpen && (
        <CameraChip
          status={tracking.trackingStatus}
          errorMessage={tracking.errorMessage}
          onStartCamera={() => {
            tracking.handleStartCamera();
          }}
          onStopCamera={() => {
            tracking.stopTracking("idle");
          }}
        />
      )}

      <PermissionGate
        open={welcomeOpen}
        onStartCamera={() => {
          setWelcomeOpen(false);
          tracking.handleStartCamera();
        }}
        onUseMouse={() => {
          setWelcomeOpen(false);
        }}
      />

      <StageActionDock
        stageRef={stageRef}
        clipSupported={clip.clipSupported}
        clipRecording={clip.clipRecording}
        onLoadModel={() => {
          customModel.modelInputRef.current?.click();
        }}
        onClearModel={customModel.clearCustomModel}
        onToggleClip={clip.toggleClip}
        onOpenSettings={() => {
          setSettingsOpen((prev) => !prev);
        }}
      />

      <SettingsDrawer
        open={settingsOpen}
        cameraDevices={tracking.cameraDevices}
        onSelectCamera={(deviceId) => {
          useUiStore.getState().setSelectedCameraId(deviceId);
          if (
            tracking.trackingStatus === "ready" ||
            tracking.trackingStatus === "lost"
          ) {
            tracking.handleStartCamera(deviceId);
          }
        }}
        onClose={() => {
          setSettingsOpen(false);
        }}
        onOpenCalibration={() => {
          setCalibrationOpen(true);
        }}
        onResetCalibration={tracking.applyCalibrationThresholds}
        onStopCamera={() => {
          tracking.stopTracking("idle");
        }}
      />

      <CalibrationModal
        open={calibrationOpen}
        handsRef={tracking.handsRef}
        onApply={tracking.applyCalibrationThresholds}
        onClose={() => {
          setCalibrationOpen(false);
        }}
      />

      <MaterialReadout raised={tracking.trackingStatus === "ready"} />
      <LightReadout raised={tracking.trackingStatus === "ready"} />

      <HintBar />
      <GestureHud />
      <Onboarding />

      <TrackingStatusBanners
        showLostHint={tracking.showLostHint}
        handDetected={tracking.handDetected}
      />

      {clip.clipUrl && (
        <ClipPreviewDialog clipUrl={clip.clipUrl} onClose={clip.closeClip} />
      )}

      {customModel.isDraggingGlb && (
        <div
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[var(--color-ink)]/75 backdrop-blur-sm"
          role="status"
        >
          <div className="rounded-[var(--radius-panel)] border border-[var(--color-accent)] bg-[var(--color-glass-dark)] px-6 py-4 text-sm font-medium text-[var(--color-paper)]">
            Drop a local .glb / .gltf model to preview
          </div>
        </div>
      )}

      <CustomModelBadge onReset={customModel.clearCustomModel} />

      {customModel.toastMessage && (
        <div
          className="fixed top-24 left-1/2 z-50 -translate-x-1/2 rounded-full border border-[var(--color-rose)]/50 bg-[var(--color-glass-dark)] px-4 py-1.5 text-xs text-[var(--color-rose)] backdrop-blur-[12px]"
          role="alert"
        >
          {customModel.toastMessage}
        </div>
      )}

      <OfflineNotice />

      <DebugPanel
        config={tracking.gestureConfigRef.current}
        isRecording={tracking.isRecording}
        isReplaying={tracking.isReplaying}
        recordedCount={tracking.recordedCount}
        recordCapReached={tracking.recordCapReached}
        recordLabel={tracking.recordLabel}
        recordLighting={tracking.recordLighting}
        onRecordLabelChange={tracking.handleRecordLabelChange}
        onRecordLightingChange={tracking.setRecordLighting}
        onToggleRecord={tracking.handleToggleRecord}
        onExportRecording={tracking.handleExportRecording}
        onReplayFile={tracking.handleReplayFile}
        onStopReplay={tracking.stopReplay}
      />
    </div>
  );
}
