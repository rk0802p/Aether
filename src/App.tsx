import type { HandLandmarker } from "@mediapipe/tasks-vision";
import { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { playSfx } from "./audio/sfx";
import { loadCalibration } from "./calibration";
import { createGestureEngine, type GestureEngine } from "./gestures";
import { createGestureConfig } from "./gestures/config";
import { pinchRatio, pinchRatio3 } from "./gestures/geometry";
import { inputBus } from "./input/inputBus";
import { attachMouseFallback } from "./input/mouseFallback";
import { log } from "./lib/log";
import { formatLookHash, parseLookHash } from "./lib/shareLook";
import {
  createClipLifecycle,
  downloadCanvasScreenshot,
  pickSupportedMimeType,
  startClipRecording,
} from "./recorder/clipRecorder";
import { LIGHTING_PRESETS, MATERIAL_PRESETS } from "./scene/presets";
import { handStore, type GestureLabel } from "./store/handStore";
import { useUiStore } from "./store/uiStore";
import {
  listCameraDevices,
  startCamera,
  subscribeCameraDeviceChange,
  type CameraDevice,
  type CameraSession,
} from "./tracking/camera";
import { createHandLandmarker } from "./tracking/handLandmarker";
import { createQualitySampler } from "./tracking/quality";
import {
  createTrackingSessionController,
  type TrackingSessionController,
} from "./tracking/sessionController";
import { startTrackingLoop } from "./tracking/trackingLoop";
import type { HandFrame, TrackedHand } from "./tracking/types";
import { ActionDock } from "./ui/ActionDock";
import { Backdrop } from "./ui/Backdrop";
import { CalibrationModal } from "./ui/CalibrationModal";
import { CameraChip } from "./ui/CameraChip";
import { ClipPreviewDialog } from "./ui/ClipPreviewDialog";
import { DebugPanel, type RecordedFrame } from "./ui/DebugPanel";
import { Frame } from "./ui/Frame";
import { GestureHud } from "./ui/GestureHud";
import { HandOverlay } from "./ui/HandOverlay";
import { HintBar } from "./ui/HintBar";
import { LightReadout } from "./ui/LightReadout";
import { MaterialReadout } from "./ui/MaterialReadout";
import { OfflineNotice } from "./ui/OfflineNotice";
import { Onboarding } from "./ui/Onboarding";
import { PermissionGate } from "./ui/PermissionGate";
import { PresetBar } from "./ui/PresetBar";
import { RoomIndicator } from "./ui/RoomIndicator";
import { RoomTabs } from "./ui/RoomTabs";
import { SettingsDrawer } from "./ui/SettingsDrawer";

const MAX_CUSTOM_MODEL_BYTES = 50 * 1024 * 1024;
const MAX_RECORDED_FRAMES = 3600;

const Scene = lazy(() =>
  import("./scene/Scene").then((m) => ({ default: m.Scene })),
);
const BenchmarkPage = lazy(() =>
  import("./ui/BenchmarkPage").then((m) => ({ default: m.BenchmarkPage })),
);

export function App() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const handsRef = useRef<TrackedHand[]>([]);

  const [gestureConfig] = useState(() => {
    const saved = loadCalibration();
    return createGestureConfig(
      saved
        ? {
            PINCH_ENTER: saved.pinchEnter,
            PINCH_EXIT: saved.pinchExit,
            ...(saved.extendedMargin !== undefined
              ? { EXTENDED_MARGIN: saved.extendedMargin }
              : {}),
            ...(saved.swipeMinSpeed !== undefined
              ? { SWIPE_MIN_SPEED: saved.swipeMinSpeed }
              : {}),
          }
        : undefined,
    );
  });
  const gestureConfigRef = useRef(gestureConfig);
  const [engine] = useState<GestureEngine>(() =>
    createGestureEngine(gestureConfig, {
      clutchEnabled: useUiStore.getState().clutchEnabled,
      getTransform: () => ({
        scaleFactor: handStore.scaleFactor,
        rotateRad: handStore.rotateRad,
      }),
    }),
  );
  const engineRef = useRef<GestureEngine>(engine);
  const lastGestureRef = useRef<GestureLabel>("none");
  const lastClutchEngagedRef = useRef<boolean>(false);

  const qualitySamplerRef = useRef<ReturnType<typeof createQualitySampler> | null>(null);
  const lastQualitySampleMsRef = useRef(0);
  const poorSinceMsRef = useRef<number | null>(null);

  const isRecordingRef = useRef(false);
  const recordedFramesRef = useRef<RecordedFrame[]>([]);
  const replayTimerRef = useRef<number | null>(null);

  const sessionControllerRef = useRef<TrackingSessionController | null>(null);
  const pendingDeviceIdRef = useRef<string | null>(null);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [handDetected, setHandDetected] = useState(false);
  const [showLostHint, setShowLostHint] = useState(false);
  const [calibrationOpen, setCalibrationOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [welcomeOpen, setWelcomeOpen] = useState(true);
  const [isRecording, setIsRecording] = useState(false);
  const [isReplaying, setIsReplaying] = useState(false);
  const [recordedCount, setRecordedCount] = useState(0);
  const [recordCapReached, setRecordCapReached] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isBenchRoute, setIsBenchRoute] = useState(
    () => window.location.hash === "#bench",
  );
  const [clipRecording, setClipRecording] = useState(false);
  const [clipUrl, setClipUrl] = useState<string | null>(null);
  const [isDraggingGlb, setIsDraggingGlb] = useState(false);
  const [cameraDevices, setCameraDevices] = useState<CameraDevice[]>([]);
  const [clipLifecycle] = useState(() =>
    createClipLifecycle((url) => {
      URL.revokeObjectURL(url);
    }),
  );
  const clipLifecycleRef = useRef(clipLifecycle);
  const modelInputRef = useRef<HTMLInputElement | null>(null);
  const clipSupported = pickSupportedMimeType() !== null;

  const trackingStatus = useUiStore((state) => state.trackingStatus);
  const customModelUrl = useUiStore((state) => state.customModelUrl);
  const customModelName = useUiStore((state) => state.customModelName);
  const wireframeMode = useUiStore((state) => state.wireframeMode);
  const roomIndex = useUiStore((state) => state.roomIndex);
  const materialIndex = useUiStore((state) => state.materialIndex);
  const lightingIndex = useUiStore((state) => state.lightingIndex);
  const clutchEnabled = useUiStore((state) => state.clutchEnabled);
  const clutchEngaged = useUiStore((state) => state.clutchEngaged);
  const dominantHand = useUiStore((state) => state.dominantHand);
  const reducedMotionOverride = useUiStore((state) => state.reducedMotionOverride);

  useEffect(() => {
    engineRef.current.setPreferredHandedness(dominantHand);
  }, [dominantHand]);

  useEffect(() => {
    document.documentElement.dataset.reducedMotion = reducedMotionOverride;
  }, [reducedMotionOverride]);
  const showOverlay = useUiStore((state) => state.showOverlay);
  const qualityHint = useUiStore((state) => state.qualityHint);

  useEffect(() => {
    engineRef.current.setClutchEnabled(clutchEnabled);
    handStore.clutchEngaged = !clutchEnabled;
    lastClutchEngagedRef.current = !clutchEnabled;
    useUiStore.getState().setClutchEngaged(!clutchEnabled);
  }, [clutchEnabled]);

  useEffect(() => {
    const onVisibility = (): void => {
      if (document.hidden) {
        engineRef.current.forceDisengage();
        handStore.clutchEngaged = false;
        handStore.clutchProgress = 0;
        lastClutchEngagedRef.current = false;
        useUiStore.getState().setClutchEngaged(false);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  useEffect(() => {
    if (trackingStatus !== "ready" || handDetected) {
      setShowLostHint(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setShowLostHint(true);
    }, 1500);
    return () => {
      window.clearTimeout(timer);
    };
  }, [trackingStatus, handDetected]);

  const processTrackedFrame = useCallback((frame: HandFrame, isLive: boolean) => {
    handsRef.current = frame.hands;
    const state = engineRef.current.processFrame(frame, (event) => {
      inputBus.emit(event);
    });

    const primary =
      state.primaryHandIndex >= 0 ? frame.hands[state.primaryHandIndex] : undefined;
    if (primary) {
      const aspect =
        frame.videoHeight > 0 ? frame.videoWidth / frame.videoHeight : 4 / 3;
      handStore.pinchRatio2d = pinchRatio(primary.landmarks, aspect);
      handStore.pinchRatio3d =
        primary.worldLandmarks && primary.worldLandmarks.length >= 21
          ? pinchRatio3(primary.worldLandmarks)
          : null;
      handStore.ghostActive = true;
      for (let i = 0; i < 21; i++) {
        const lm = primary.landmarks[i];
        if (!lm) continue;
        const base = i * 3;
        handStore.ghostLandmarks[base] = lm.x;
        handStore.ghostLandmarks[base + 1] = lm.y;
        handStore.ghostLandmarks[base + 2] = lm.z;
      }
    } else {
      handStore.pinchRatio2d = 0;
      handStore.pinchRatio3d = null;
      handStore.ghostActive = false;
    }

    handStore.dwellProgress = state.dwellProgress;
    handStore.clutchEngaged = state.clutchEngaged;
    handStore.clutchProgress = state.clutchProgress;

    if (state.clutchEngaged !== lastClutchEngagedRef.current) {
      lastClutchEngagedRef.current = state.clutchEngaged;
      useUiStore.getState().setClutchEngaged(state.clutchEngaged);
      if (useUiStore.getState().clutchEnabled) {
        playSfx(
          state.clutchEngaged ? "engage" : "disengage",
          useUiStore.getState().soundEnabled,
        );
      }
    }

    if (state.primaryGesture !== lastGestureRef.current) {
      lastGestureRef.current = state.primaryGesture;
      useUiStore.getState().setCurrentGesture(state.primaryGesture);
    }

    if (isLive) {
      const now = performance.now();
      if (
        frame.expectedDisplayTimeMs !== undefined &&
        frame.captureTimeMs !== undefined &&
        frame.expectedDisplayTimeMs >= frame.captureTimeMs
      ) {
        handStore.latencyMs = frame.expectedDisplayTimeMs - frame.captureTimeMs;
        handStore.latencySource = "rvfc";
      } else if (frame.captureTimeMs !== undefined) {
        handStore.latencyMs = Math.max(0, now - frame.captureTimeMs);
        handStore.latencySource = "rvfc";
      } else {
        handStore.latencyMs = Math.max(0, now - frame.timestampMs);
        handStore.latencySource = "est";
      }

      if (now - lastQualitySampleMsRef.current >= 500 && videoRef.current) {
        lastQualitySampleMsRef.current = now;
        qualitySamplerRef.current ??= createQualitySampler();
        const report = qualitySamplerRef.current(
          videoRef.current,
          frame.hands.length > 0,
        );
        if (report.level === "poor") {
          poorSinceMsRef.current ??= now;
          const showHint = now - poorSinceMsRef.current >= 2000;
          useUiStore
            .getState()
            .setQuality(report.level, showHint ? report.hint : null);
        } else {
          poorSinceMsRef.current = null;
          useUiStore.getState().setQuality(report.level, null);
        }
      }
    }

    if (isRecordingRef.current) {
      if (recordedFramesRef.current.length >= MAX_RECORDED_FRAMES) {
        isRecordingRef.current = false;
        setIsRecording(false);
        setRecordedCount(recordedFramesRef.current.length);
        setRecordCapReached(true);
        return;
      }
      recordedFramesRef.current.push({
        t: Math.round(frame.timestampMs),
        videoWidth: frame.videoWidth,
        videoHeight: frame.videoHeight,
        hands: frame.hands.map((h) => ({
          handedness: h.handedness,
          landmarks: h.landmarks.map((l) => [l.x, l.y, l.z]),
        })),
      });
    }
  }, []);

  const refreshCameraDevices = useCallback(async () => {
    const devices = await listCameraDevices();
    setCameraDevices(devices);
  }, []);

  useEffect(() => {
    void refreshCameraDevices();
    return subscribeCameraDeviceChange(() => {
      void refreshCameraDevices();
    });
  }, [refreshCameraDevices]);

  const resetTrackingUiState = useCallback((nextStatus: "idle" | "lost") => {
    handsRef.current = [];
    handStore.dwellProgress = 0;
    handStore.clutchProgress = 0;
    poorSinceMsRef.current = null;
    engineRef.current.reset();
    lastGestureRef.current = "none";
    useUiStore.getState().setCurrentGesture("none");
    useUiStore.getState().setQuality("good", null);
    if (nextStatus === "lost") {
      setErrorMessage("Camera disconnected. Using mouse/touch fallback.");
    }
    useUiStore.getState().setTrackingStatus(nextStatus);
  }, []);

  const ensureSessionController = useCallback((): TrackingSessionController => {
    sessionControllerRef.current ??= createTrackingSessionController<
      CameraSession,
      HandLandmarker
    >({
      startCamera: (onDisconnect) => {
        const video = videoRef.current;
        if (!video) {
          return Promise.resolve({
            ok: false,
            reason: "Video element not ready.",
            status: "unavailable",
          });
        }
        return startCamera(video, onDisconnect, pendingDeviceIdRef.current);
      },
      createLandmarker: () => createHandLandmarker(),
      startLoop: (landmarker, isCurrent) => {
        const video = videoRef.current;
        if (!video) {
          return { stop: () => undefined };
        }
        return startTrackingLoop(video, landmarker, (frame) => {
          if (!isCurrent()) return;
          processTrackedFrame(frame, true);
        });
      },
      onReady: () => {
        void refreshCameraDevices();
        useUiStore.getState().setTrackingStatus("ready");
      },
      onCameraError: (reason, status) => {
        setErrorMessage(reason);
        useUiStore.getState().setTrackingStatus(status);
      },
      onInitError: (error) => {
        log.error("Failed to initialize hand tracking", error);
        setErrorMessage("Failed to initialize hand tracking model.");
        useUiStore.getState().setTrackingStatus("unavailable");
      },
      onStop: (nextStatus) => {
        resetTrackingUiState(nextStatus);
      },
    });
    return sessionControllerRef.current;
  }, [processTrackedFrame, refreshCameraDevices, resetTrackingUiState]);

  const stopTracking = useCallback(
    (nextStatus: "idle" | "lost" = "idle") => {
      if (sessionControllerRef.current) {
        sessionControllerRef.current.stop(nextStatus);
      } else {
        resetTrackingUiState(nextStatus);
      }
    },
    [resetTrackingUiState],
  );

  const stopReplay = useCallback(() => {
    if (replayTimerRef.current !== null) {
      window.clearTimeout(replayTimerRef.current);
      replayTimerRef.current = null;
    }
    handsRef.current = [];
    handStore.dwellProgress = 0;
    engineRef.current.reset();
    lastGestureRef.current = "none";
    useUiStore.getState().setCurrentGesture("none");
    setIsReplaying(false);
  }, []);

  const handleStartCamera = useCallback(
    (overrideDeviceId?: string | null) => {
      if (!videoRef.current) return;
      pendingDeviceIdRef.current =
        overrideDeviceId !== undefined
          ? overrideDeviceId
          : useUiStore.getState().selectedCameraId;

      stopReplay();
      setErrorMessage(null);
      useUiStore.getState().setTrackingStatus("requesting");
      void ensureSessionController().start();
    },
    [ensureSessionController, stopReplay],
  );

  const handleToggleRecord = useCallback(() => {
    if (isRecordingRef.current) {
      isRecordingRef.current = false;
      setIsRecording(false);
      setRecordedCount(recordedFramesRef.current.length);
    } else {
      recordedFramesRef.current = [];
      setRecordedCount(0);
      setRecordCapReached(false);
      isRecordingRef.current = true;
      setIsRecording(true);
    }
  }, []);

  const handleExportRecording = useCallback(() => {
    const data = JSON.stringify(recordedFramesRef.current, null, 2);
    const blob = new Blob([data], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `gesture_recording_${String(Date.now())}.json`;
    a.click();
    window.setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 0);
  }, []);

  const handleReplayFile = useCallback(
    (frames: RecordedFrame[]) => {
      if (frames.length === 0) return;
      stopReplay();
      engineRef.current.reset();
      setIsReplaying(true);

      let index = 0;
      const scheduleStep = (): void => {
        const current = frames[index];
        if (!current) {
          stopReplay();
          return;
        }

        const handFrame: HandFrame = {
          timestampMs: current.t,
          inferenceMs: 0,
          videoWidth: current.videoWidth || 640,
          videoHeight: current.videoHeight || 480,
          hands: current.hands.map((h) => ({
            handedness: h.handedness,
            landmarks: h.landmarks.map(([x, y, z]) => ({ x, y, z })),
          })),
        };
        processTrackedFrame(handFrame, false);

        index += 1;
        const next = frames[index];
        if (!next) {
          replayTimerRef.current = window.setTimeout(stopReplay, 250);
          return;
        }
        const delayMs = Math.max(1, next.t - current.t);
        replayTimerRef.current = window.setTimeout(scheduleStep, delayMs);
      };

      scheduleStep();
    },
    [processTrackedFrame, stopReplay],
  );

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    let lastCursorMs = performance.now();
    const updateCursor = (ndc: readonly [number, number]): void => {
      const now = performance.now();
      const dtSec = Math.max((now - lastCursorMs) / 1000, 0.008);
      lastCursorMs = now;
      handStore.cursorVelNdc[0] = (ndc[0] - handStore.cursorNdc[0]) / dtSec;
      handStore.cursorVelNdc[1] = (ndc[1] - handStore.cursorNdc[1]) / dtSec;
      // Keep handStore.cursorNdc as the filtered, NON-predicted point for hit-testing & select.
      handStore.cursorNdc[0] = ndc[0];
      handStore.cursorNdc[1] = ndc[1];
    };

    const unsubscribeBus = inputBus.subscribe((event) => {
      const ui = useUiStore.getState();
      switch (event.type) {
        case "hover":
        case "grab-move":
          updateCursor(event.ndc);
          break;
        case "select":
          updateCursor(event.ndc);
          playSfx("select", ui.soundEnabled);
          break;
        case "grab-start":
          handStore.isGrabbing = true;
          updateCursor(event.ndc);
          playSfx("grab", ui.soundEnabled);
          break;
        case "grab-end":
          handStore.isGrabbing = false;
          updateCursor(event.ndc);
          playSfx("release", ui.soundEnabled);
          break;
        case "scale":
          handStore.scaleFactor = event.factor;
          handStore.rotateRad = event.rotateRad;
          break;
        case "reset-view":
          handStore.scaleFactor = 1;
          handStore.rotateRad = 0;
          handStore.lightPos[0] = 3;
          handStore.lightPos[1] = 4;
          handStore.lightPos[2] = 4;
          break;
        case "toggle-wireframe":
          ui.toggleWireframeMode();
          playSfx("select", ui.soundEnabled);
          break;
        case "preset-select":
          if (ui.roomIndex === 1 && event.index < MATERIAL_PRESETS.length) {
            ui.setMaterialIndex(event.index);
            playSfx("select", ui.soundEnabled);
          } else if (
            ui.roomIndex === 2 &&
            event.index < LIGHTING_PRESETS.length
          ) {
            ui.setLightingIndex(event.index);
            playSfx("select", ui.soundEnabled);
          }
          break;
        case "room-change":
          ui.stepRoom(event.direction);
          playSfx(
            "whoosh",
            ui.soundEnabled,
            ui.reducedMotionOverride === "on",
          );
          break;
        case "tracking":
          setHandDetected(event.status === "found");
          break;
        default:
          break;
      }
    });

    const detachFallback = attachMouseFallback(stage, inputBus);

    return () => {
      detachFallback();
      unsubscribeBus();
      stopReplay();
      stopTracking("idle");
    };
  }, [stopReplay, stopTracking]);

  const applyCalibrationThresholds = useCallback(
    (
      pinchEnter: number,
      pinchExit: number,
      extendedMargin?: number,
      swipeMinSpeed?: number,
    ) => {
      const defaults = createGestureConfig();
      gestureConfigRef.current.PINCH_ENTER = pinchEnter;
      gestureConfigRef.current.PINCH_EXIT = pinchExit;
      gestureConfigRef.current.EXTENDED_MARGIN =
        extendedMargin ?? defaults.EXTENDED_MARGIN;
      gestureConfigRef.current.SWIPE_MIN_SPEED =
        swipeMinSpeed ?? defaults.SWIPE_MIN_SPEED;
    },
    [],
  );

  useEffect(() => {
    const applyHash = (): void => {
      if (window.location.hash === "#bench") {
        setIsBenchRoute(true);
        return;
      }
      setIsBenchRoute(false);
      const parsed = parseLookHash(window.location.hash);
      const ui = useUiStore.getState();
      if (parsed.roomIndex !== undefined) ui.setRoomIndex(parsed.roomIndex);
      if (parsed.materialIndex !== undefined) ui.setMaterialIndex(parsed.materialIndex);
      if (parsed.lightingIndex !== undefined) ui.setLightingIndex(parsed.lightingIndex);
    };
    applyHash();
    window.addEventListener("hashchange", applyHash);
    return () => {
      window.removeEventListener("hashchange", applyHash);
    };
  }, []);

  useEffect(() => {
    if (isBenchRoute) return;
    const nextHash = formatLookHash(roomIndex, materialIndex, lightingIndex);
    if (window.location.hash !== nextHash) {
      window.history.replaceState(null, "", nextHash);
    }
  }, [isBenchRoute, roomIndex, materialIndex, lightingIndex]);

  useEffect(() => {
    const lifecycle = clipLifecycleRef.current;
    return () => {
      lifecycle.dispose();
    };
  }, []);

  useEffect(() => {
    return () => {
      if (customModelUrl) URL.revokeObjectURL(customModelUrl);
    };
  }, [customModelUrl]);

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

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => {
      setToastMessage(null);
    }, 4500);
    return () => {
      window.clearTimeout(timer);
    };
  }, [toastMessage]);

  const loadCustomModelFile = useCallback((file: File) => {
    const lower = file.name.toLowerCase();
    if (!lower.endsWith(".glb") && !lower.endsWith(".gltf")) {
      setToastMessage("Unsupported file type. Please choose a .glb or self-contained .gltf file.");
      return;
    }
    if (file.size > MAX_CUSTOM_MODEL_BYTES) {
      setToastMessage("Model exceeds the 50 MB size limit.");
      return;
    }
    if (lower.endsWith(".gltf")) {
      void file.text().then((raw) => {
        try {
          const parsed = JSON.parse(raw) as {
            buffers?: Array<{ uri?: string }>;
            images?: Array<{ uri?: string }>;
          };
          const hasExternalBuffer = parsed.buffers?.some(
            (b) => typeof b.uri === "string" && !b.uri.startsWith("data:"),
          );
          const hasExternalImage = parsed.images?.some(
            (i) => typeof i.uri === "string" && !i.uri.startsWith("data:"),
          );
          if (hasExternalBuffer || hasExternalImage) {
            setToastMessage(
              "External .gltf resources are not supported. Export as a single .glb file.",
            );
            return;
          }
          const nextUrl = URL.createObjectURL(file);
          useUiStore.getState().setCustomModel(nextUrl, file.name);
          inputBus.emit({ type: "reset-view" });
        } catch {
          setToastMessage("Invalid .gltf JSON file.");
        }
      });
      return;
    }
    const nextUrl = URL.createObjectURL(file);
    useUiStore.getState().setCustomModel(nextUrl, file.name);
    inputBus.emit({ type: "reset-view" });
  }, []);

  const handleToggleClip = useCallback(() => {
    const lifecycle = clipLifecycleRef.current;
    if (lifecycle.isRecording()) {
      lifecycle.stop();
      setClipRecording(false);
      return;
    }
    const canvas = stageRef.current?.querySelector("canvas");
    if (!canvas) return;
    setClipUrl(null);
    const started = lifecycle.start((onComplete) =>
      startClipRecording(
        canvas,
        videoRef.current,
        () => useUiStore.getState().currentGesture.toUpperCase(),
        (url) => {
          onComplete(url);
          setClipRecording(false);
          setClipUrl(lifecycle.getUrl());
        },
        () => {
          lifecycle.stop();
          setClipRecording(false);
        },
      ),
    );
    setClipRecording(started);
  }, []);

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
      className="relative h-screen w-screen overflow-hidden text-[var(--color-paper)] select-none"
      aria-label="Aether spatial showcase"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          setIsDraggingGlb(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) {
          setIsDraggingGlb(false);
        }
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDraggingGlb(false);
        const file = e.dataTransfer.files[0];
        if (file) loadCustomModelFile(file);
      }}
    >
      <input
        ref={modelInputRef}
        type="file"
        accept=".glb,.gltf"
        className="hidden"
        aria-label="Upload local 3D model"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) loadCustomModelFile(file);
          e.target.value = "";
        }}
      />
      <Backdrop />

      {!welcomeOpen && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-0 flex items-center justify-center text-xs tracking-wider text-[var(--color-paper-dim)] uppercase">
              Loading 3D Showcase...
            </div>
          }
        >
          <Scene />
        </Suspense>
      )}

      <Frame />

      <video
        ref={videoRef}
        className="pointer-events-none fixed bottom-6 left-6 z-10 h-28 w-36 -scale-x-100 rounded-lg border border-[var(--color-hairline)] object-cover opacity-70"
        style={{ display: trackingStatus === "ready" ? "block" : "none" }}
        muted
        playsInline
      />

      <HandOverlay
        active={showOverlay && (trackingStatus === "ready" || isReplaying)}
        handsRef={handsRef}
      />

      <RoomTabs />
      <PresetBar />
      <RoomIndicator />

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {`Room ${["Showroom", "Materials", "Studio"][roomIndex] ?? "Showroom"}. Material ${MATERIAL_PRESETS[materialIndex]?.name ?? "Original Finish"}. Lighting ${LIGHTING_PRESETS[lightingIndex]?.name ?? "Daybreak"}.`}
      </div>

      {!welcomeOpen && (
        <CameraChip
          status={trackingStatus}
          errorMessage={errorMessage}
          onStartCamera={() => {
            handleStartCamera();
          }}
          onStopCamera={() => {
            stopTracking("idle");
          }}
        />
      )}

      <PermissionGate
        open={welcomeOpen}
        onStartCamera={() => {
          setWelcomeOpen(false);
          handleStartCamera();
        }}
        onUseMouse={() => {
          setWelcomeOpen(false);
        }}
      />

      <ActionDock
        clipSupported={clipSupported}
        clipRecording={clipRecording}
        hasCustomModel={customModelUrl !== null}
        wireframeMode={wireframeMode}
        onSnap={() => {
          const canvas = stageRef.current?.querySelector("canvas");
          if (canvas) downloadCanvasScreenshot(canvas);
        }}
        onResetView={() => {
          inputBus.emit({ type: "reset-view" });
        }}
        onCopyLink={() => {
          const nextHash = formatLookHash(roomIndex, materialIndex, lightingIndex);
          window.history.replaceState(null, "", nextHash);
          void navigator.clipboard.writeText(window.location.href).catch(() => undefined);
        }}
        onLoadModel={() => {
          modelInputRef.current?.click();
        }}
        onClearModel={() => {
          useUiStore.getState().setCustomModel(null, null);
          inputBus.emit({ type: "reset-view" });
        }}
        onToggleWireframe={() => {
          useUiStore.getState().toggleWireframeMode();
        }}
        onToggleClip={handleToggleClip}
        onOpenSettings={() => {
          setSettingsOpen((prev) => !prev);
        }}
      />

      <SettingsDrawer
        open={settingsOpen}
        cameraDevices={cameraDevices}
        onSelectCamera={(deviceId) => {
          useUiStore.getState().setSelectedCameraId(deviceId);
          if (trackingStatus === "ready" || trackingStatus === "lost") {
            handleStartCamera(deviceId);
          }
        }}
        onClose={() => {
          setSettingsOpen(false);
        }}
        onOpenCalibration={() => {
          setCalibrationOpen(true);
        }}
        onResetCalibration={applyCalibrationThresholds}
        onStopCamera={() => {
          stopTracking("idle");
        }}
      />

      <CalibrationModal
        open={calibrationOpen}
        handsRef={handsRef}
        onApply={applyCalibrationThresholds}
        onClose={() => {
          setCalibrationOpen(false);
        }}
      />

      <MaterialReadout raised={trackingStatus === "ready"} />
      <LightReadout raised={trackingStatus === "ready"} />

      <HintBar />
      <GestureHud />

      <Onboarding />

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

      {clipUrl && (
        <ClipPreviewDialog
          clipUrl={clipUrl}
          onClose={() => {
            clipLifecycleRef.current.clearUrl();
            setClipUrl(null);
          }}
        />
      )}

      {isDraggingGlb && (
        <div
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[var(--color-ink)]/75 backdrop-blur-sm"
          role="status"
        >
          <div className="rounded-[var(--radius-panel)] border border-[var(--color-accent)] bg-[var(--color-glass-dark)] px-6 py-4 text-sm font-medium text-[var(--color-paper)]">
            Drop a local .glb / .gltf model to preview
          </div>
        </div>
      )}

      {customModelName && (
        <div
          className="fixed bottom-6 left-1/2 z-20 hidden -translate-x-1/2 items-center gap-2 rounded-full border border-[var(--color-hairline)] bg-[var(--color-glass)] px-3 py-1 font-mono text-[11px] text-[var(--color-paper-dim)] backdrop-blur-[12px] sm:flex"
          role="status"
        >
          <span className="truncate max-w-[180px]">{customModelName}</span>
          <button
            type="button"
            onClick={() => {
              useUiStore.getState().setCustomModel(null, null);
            }}
            className="text-[var(--color-accent)] hover:underline focus-visible:outline-none"
          >
            Reset
          </button>
        </div>
      )}

      {toastMessage && (
        <div
          className="fixed top-24 left-1/2 z-50 -translate-x-1/2 rounded-full border border-[var(--color-rose)]/50 bg-[var(--color-glass-dark)] px-4 py-1.5 text-xs text-[var(--color-rose)] backdrop-blur-[12px]"
          role="alert"
        >
          {toastMessage}
        </div>
      )}

      <OfflineNotice />

      <DebugPanel
        config={gestureConfigRef.current}
        isRecording={isRecording}
        isReplaying={isReplaying}
        recordedCount={recordedCount}
        recordCapReached={recordCapReached}
        onToggleRecord={handleToggleRecord}
        onExportRecording={handleExportRecording}
        onReplayFile={handleReplayFile}
        onStopReplay={stopReplay}
      />
    </div>
  );
}
