import type { HandLandmarker } from "@mediapipe/tasks-vision";
import { useCallback, useEffect, useRef, useState } from "react";
import { playSfx } from "../audio/sfx";
import { loadCalibration } from "../calibration";
import { createGestureEngine, type GestureEngine } from "../gestures";
import { createGestureConfig } from "../gestures/config";
import { pinchRatio, pinchRatio3 } from "../gestures/geometry";
import { inputBus } from "../input/inputBus";
import { log } from "../lib/log";
import { handStore, type GestureLabel } from "../store/handStore";
import { useUiStore } from "../store/uiStore";
import {
  listCameraDevices,
  startCamera,
  subscribeCameraDeviceChange,
  type CameraDevice,
  type CameraSession,
} from "../tracking/camera";
import { createHandLandmarker } from "../tracking/handLandmarker";
import { createQualitySampler } from "../tracking/quality";
import {
  createTrackingSessionController,
  type TrackingSessionController,
} from "../tracking/sessionController";
import { startTrackingLoop } from "../tracking/trackingLoop";
import type { HandFrame, TrackedHand } from "../tracking/types";
import type { RecordedEnvelopeV2, RecordedFrame } from "../ui/DebugPanel";

const MAX_RECORDED_FRAMES = 3600;

/**
 * Owns camera/HandLandmarker lifecycle, GestureEngine processing, quality sampling,
 * clutch/visibility sync, debug frame recording, and fixture replay.
 */
export function useTrackingSession(
  videoRef: React.RefObject<HTMLVideoElement | null>,
) {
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
  const recordLabelRef = useRef<GestureLabel>("none");
  const recordedFramesRef = useRef<RecordedFrame[]>([]);
  const replayTimerRef = useRef<number | null>(null);

  const sessionControllerRef = useRef<TrackingSessionController | null>(null);
  const pendingDeviceIdRef = useRef<string | null>(null);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [handDetected, setHandDetected] = useState(false);
  const [showLostHint, setShowLostHint] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordLabel, setRecordLabel] = useState<GestureLabel>("none");
  const [recordLighting, setRecordLighting] = useState<"low" | "normal" | "bright">("normal");
  const [isReplaying, setIsReplaying] = useState(false);
  const [recordedCount, setRecordedCount] = useState(0);
  const [recordCapReached, setRecordCapReached] = useState(false);
  const [cameraDevices, setCameraDevices] = useState<CameraDevice[]>([]);

  const trackingStatus = useUiStore((state) => state.trackingStatus);
  const clutchEnabled = useUiStore((state) => state.clutchEnabled);
  const dominantHand = useUiStore((state) => state.dominantHand);
  const reducedMotionOverride = useUiStore((state) => state.reducedMotionOverride);

  useEffect(() => {
    engineRef.current.setPreferredHandedness(dominantHand);
  }, [dominantHand]);

  useEffect(() => {
    document.documentElement.dataset.reducedMotion = reducedMotionOverride;
  }, [reducedMotionOverride]);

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
    if (!isLive) {
      handStore.lastFrameMs = frame.timestampMs;
    }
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
        label: recordLabelRef.current,
        hands: frame.hands.map((h) => ({
          handedness: h.handedness,
          landmarks: h.landmarks.map((l) => [l.x, l.y, l.z]),
          ...(h.worldLandmarks && h.worldLandmarks.length >= 21
            ? { worldLandmarks: h.worldLandmarks.map((l) => [l.x, l.y, l.z]) }
            : {}),
        })),
      });
    }
  }, [videoRef]);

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
  }, [processTrackedFrame, refreshCameraDevices, resetTrackingUiState, videoRef]);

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
    [ensureSessionController, stopReplay, videoRef],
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

  const handleRecordLabelChange = useCallback((label: GestureLabel) => {
    recordLabelRef.current = label;
    setRecordLabel(label);
  }, []);

  const handleExportRecording = useCallback(() => {
    const ui = useUiStore.getState();
    const activeCam = cameraDevices.find((d) => d.deviceId === ui.selectedCameraId);
    const envelope: RecordedEnvelopeV2 = {
      version: 2,
      metadata: {
        recordedAt: new Date().toISOString(),
        camera: activeCam?.label || "default",
        lighting: recordLighting,
        handedness: ui.dominantHand,
      },
      frames: recordedFramesRef.current,
    };
    const data = JSON.stringify(envelope, null, 2);
    const blob = new Blob([data], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `gesture_recording_${String(Date.now())}.json`;
    a.click();
    window.setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 0);
  }, [cameraDevices, recordLighting]);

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

  return {
    handsRef,
    gestureConfigRef,
    errorMessage,
    handDetected,
    setHandDetected,
    showLostHint,
    isRecording,
    isReplaying,
    recordedCount,
    recordCapReached,
    recordLabel,
    recordLighting,
    handleRecordLabelChange,
    setRecordLighting,
    cameraDevices,
    trackingStatus,
    handleStartCamera,
    stopTracking,
    stopReplay,
    handleToggleRecord,
    handleExportRecording,
    handleReplayFile,
    applyCalibrationThresholds,
  };
}
