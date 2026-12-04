import type { HandLandmarker } from "@mediapipe/tasks-vision";
import { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { playSfx } from "./audio/sfx";
import { loadCalibration } from "./calibration";
import { createGestureEngine, type GestureEngine } from "./gestures";
import { createGestureConfig } from "./gestures/config";
import { inputBus } from "./input/inputBus";
import { attachMouseFallback } from "./input/mouseFallback";
import { log } from "./lib/log";
import {
  downloadCanvasScreenshot,
  pickSupportedMimeType,
  startClipRecording,
  type ClipRecorderHandle,
} from "./recorder/clipRecorder";
import { LIGHTING_PRESETS, MATERIAL_PRESETS } from "./scene/presets";
import { handStore, type GestureLabel } from "./store/handStore";
import { useUiStore } from "./store/uiStore";
import { startCamera, type CameraSession } from "./tracking/camera";
import { createHandLandmarker } from "./tracking/handLandmarker";
import { createQualitySampler } from "./tracking/quality";
import { startTrackingLoop, type TrackingLoopHandle } from "./tracking/trackingLoop";
import type { HandFrame, TrackedHand } from "./tracking/types";
import { Backdrop } from "./ui/Backdrop";
import { CalibrationModal } from "./ui/CalibrationModal";
import { DebugPanel, type RecordedFrame } from "./ui/DebugPanel";
import { Frame } from "./ui/Frame";
import { GestureHud } from "./ui/GestureHud";
import { HandOverlay } from "./ui/HandOverlay";
import { Onboarding } from "./ui/Onboarding";
import { PermissionGate } from "./ui/PermissionGate";
import { SettingsDrawer } from "./ui/SettingsDrawer";

const Scene = lazy(() =>
  import("./scene/Scene").then((m) => ({ default: m.Scene })),
);
const BenchmarkPage = lazy(() =>
  import("./ui/BenchmarkPage").then((m) => ({ default: m.BenchmarkPage })),
);

const ROOM_META = [
  {
    name: "Showroom",
    hint: "Fist to orbit · Pinch to move · Two-hand pinch / wheel to scale · Swipe or ←/→ for rooms",
  },
  {
    name: "Materials",
    hint: "Point + dwell or click a swatch to change finish · Swipe or ←/→ for rooms",
  },
  {
    name: "Studio",
    hint: "Pinch-drag the light orb · Dwell or click a lighting preset · Swipe or ←/→ for rooms",
  },
] as const;

export function App() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const handsRef = useRef<TrackedHand[]>([]);

  const gestureConfigRef = useRef(
    (() => {
      const saved = loadCalibration();
      return createGestureConfig(
        saved
          ? { PINCH_ENTER: saved.pinchEnter, PINCH_EXIT: saved.pinchExit }
          : undefined,
      );
    })(),
  );
  const engineRef = useRef<GestureEngine>(
    createGestureEngine(gestureConfigRef.current, {
      clutchEnabled: useUiStore.getState().clutchEnabled,
    }),
  );
  const lastGestureRef = useRef<GestureLabel>("none");
  const lastClutchEngagedRef = useRef<boolean>(false);

  const qualitySamplerRef = useRef<ReturnType<typeof createQualitySampler> | null>(null);
  const lastQualitySampleMsRef = useRef(0);
  const poorSinceMsRef = useRef<number | null>(null);

  const isRecordingRef = useRef(false);
  const recordedFramesRef = useRef<RecordedFrame[]>([]);
  const replayTimerRef = useRef<number | null>(null);

  const sessionRef = useRef<{
    camera: CameraSession | null;
    landmarker: HandLandmarker | null;
    loop: TrackingLoopHandle | null;
    cancelled: boolean;
  }>({ camera: null, landmarker: null, loop: null, cancelled: false });

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [handDetected, setHandDetected] = useState(false);
  const [showLostHint, setShowLostHint] = useState(false);
  const [calibrationOpen, setCalibrationOpen] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isReplaying, setIsReplaying] = useState(false);
  const [recordedCount, setRecordedCount] = useState(0);
  const [isBenchRoute, setIsBenchRoute] = useState(
    () => window.location.hash === "#bench",
  );
  const [clipRecording, setClipRecording] = useState(false);
  const [clipUrl, setClipUrl] = useState<string | null>(null);
  const clipRecorderRef = useRef<ClipRecorderHandle | null>(null);
  const clipSupported = pickSupportedMimeType() !== null;

  const roomIndex = useUiStore((state) => state.roomIndex);
  const materialIndex = useUiStore((state) => state.materialIndex);
  const lightingIndex = useUiStore((state) => state.lightingIndex);
  const trackingStatus = useUiStore((state) => state.trackingStatus);
  const clutchEnabled = useUiStore((state) => state.clutchEnabled);
  const clutchEngaged = useUiStore((state) => state.clutchEngaged);
  const showOverlay = useUiStore((state) => state.showOverlay);
  const qualityLevel = useUiStore((state) => state.qualityLevel);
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
    const primary = frame.hands[0];
    if (primary) {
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
      handStore.ghostActive = false;
    }

    const state = engineRef.current.processFrame(frame, (event) => {
      inputBus.emit(event);
    });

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
      handStore.latencyMs = Math.max(0, now - frame.timestampMs);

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

  const stopTracking = useCallback((nextStatus: "idle" | "lost" = "idle") => {
    const s = sessionRef.current;
    s.cancelled = true;
    s.loop?.stop();
    s.loop = null;
    s.camera?.stop();
    s.camera = null;
    s.landmarker?.close();
    s.landmarker = null;
    handsRef.current = [];
    handStore.dwellProgress = 0;
    handStore.clutchProgress = 0;
    poorSinceMsRef.current = null;
    engineRef.current.reset();
    lastGestureRef.current = "none";
    useUiStore.getState().setCurrentGesture("none");
    useUiStore.getState().setQuality("good", null);
    useUiStore.getState().setTrackingStatus(nextStatus);
  }, []);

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

  const handleStartCamera = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;

    stopReplay();
    stopTracking("idle");
    sessionRef.current.cancelled = false;
    setErrorMessage(null);
    useUiStore.getState().setTrackingStatus("requesting");

    void (async () => {
      try {
        const [camResult, landmarker] = await Promise.all([
          startCamera(video, () => {
            setErrorMessage("Camera disconnected. Using mouse/touch fallback.");
            stopTracking("lost");
          }),
          createHandLandmarker(),
        ]);

        if (sessionRef.current.cancelled) {
          if (camResult.ok) camResult.session.stop();
          landmarker.close();
          return;
        }

        if (!camResult.ok) {
          landmarker.close();
          setErrorMessage(camResult.reason);
          useUiStore.getState().setTrackingStatus(camResult.status);
          return;
        }

        sessionRef.current.camera = camResult.session;
        sessionRef.current.landmarker = landmarker;
        sessionRef.current.loop = startTrackingLoop(video, landmarker, (frame) => {
          processTrackedFrame(frame, true);
        });
        useUiStore.getState().setTrackingStatus("ready");
      } catch (error) {
        log.error("Failed to initialize hand tracking", error);
        if (!sessionRef.current.cancelled) {
          setErrorMessage("Failed to initialize hand tracking model.");
          stopTracking("idle");
          useUiStore.getState().setTrackingStatus("unavailable");
        }
      }
    })();
  }, [processTrackedFrame, stopReplay, stopTracking]);

  const handleToggleRecord = useCallback(() => {
    if (isRecordingRef.current) {
      isRecordingRef.current = false;
      setIsRecording(false);
      setRecordedCount(recordedFramesRef.current.length);
    } else {
      recordedFramesRef.current = [];
      setRecordedCount(0);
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
    URL.revokeObjectURL(url);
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
    const updateCursor = (ndc: [number, number]): void => {
      const now = performance.now();
      const dtSec = Math.max((now - lastCursorMs) / 1000, 0.008);
      lastCursorMs = now;
      handStore.cursorVelNdc[0] = (ndc[0] - handStore.cursorNdc[0]) / dtSec;
      handStore.cursorVelNdc[1] = (ndc[1] - handStore.cursorNdc[1]) / dtSec;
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
    (pinchEnter: number, pinchExit: number) => {
      gestureConfigRef.current.PINCH_ENTER = pinchEnter;
      gestureConfigRef.current.PINCH_EXIT = pinchExit;
    },
    [],
  );

  useEffect(() => {
    const onHash = (): void => {
      setIsBenchRoute(window.location.hash === "#bench");
    };
    window.addEventListener("hashchange", onHash);
    return () => {
      window.removeEventListener("hashchange", onHash);
    };
  }, []);

  useEffect(() => {
    return () => {
      clipRecorderRef.current?.stop();
      if (clipUrl) URL.revokeObjectURL(clipUrl);
    };
  }, [clipUrl]);

  const handleToggleClip = useCallback(() => {
    if (clipRecording) {
      clipRecorderRef.current?.stop();
      clipRecorderRef.current = null;
      setClipRecording(false);
      return;
    }
    const canvas = stageRef.current?.querySelector("canvas");
    if (!canvas) return;
    if (clipUrl) {
      URL.revokeObjectURL(clipUrl);
      setClipUrl(null);
    }
    setClipRecording(true);
    clipRecorderRef.current = startClipRecording(
      canvas,
      videoRef.current,
      () => useUiStore.getState().currentGesture.toUpperCase(),
      (url) => {
        clipRecorderRef.current = null;
        setClipRecording(false);
        setClipUrl(url);
      },
      () => {
        clipRecorderRef.current = null;
        setClipRecording(false);
      },
    );
  }, [clipRecording, clipUrl]);

  const currentRoom = ROOM_META[roomIndex] ?? ROOM_META[0];
  const activeMaterial = MATERIAL_PRESETS[materialIndex]?.name ?? "";
  const activeLighting = LIGHTING_PRESETS[lightingIndex]?.name ?? "";

  if (isBenchRoute) {
    return (
      <Suspense
        fallback={
          <div className="flex min-h-screen items-center justify-center bg-neutral-950 text-xs text-neutral-400">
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
    >
      <Backdrop />

      <Suspense
        fallback={
          <div className="fixed inset-0 z-0 flex items-center justify-center text-xs tracking-wider text-[var(--color-paper-dim)] uppercase">
            Loading 3D Showcase...
          </div>
        }
      >
        <Scene />
      </Suspense>

      <Frame />

      <video
        ref={videoRef}
        className="pointer-events-none fixed bottom-6 left-6 z-10 h-28 w-36 -scale-x-100 rounded-lg border border-neutral-800 object-cover opacity-70"
        style={{ display: trackingStatus === "ready" ? "block" : "none" }}
        muted
        playsInline
      />

      <HandOverlay
        active={showOverlay && (trackingStatus === "ready" || isReplaying)}
        handsRef={handsRef}
      />

      <header className="fixed top-6 left-6 z-20 max-w-lg space-y-2 rounded-xl border border-neutral-800 bg-neutral-900/80 px-4 py-3 backdrop-blur">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-xs font-semibold tracking-wider text-neutral-300 uppercase">
            Aether
          </span>
          {ROOM_META.map((room, idx) => (
            <button
              key={room.name}
              type="button"
              onClick={() => {
                useUiStore.getState().setRoomIndex(idx);
              }}
              className={`rounded-md px-2.5 py-0.5 text-xs font-medium transition focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none ${
                roomIndex === idx
                  ? "bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-500/40"
                  : "text-neutral-400 hover:bg-neutral-800 hover:text-neutral-200"
              }`}
            >
              {room.name}
            </button>
          ))}
          {trackingStatus === "ready" && (
            <span
              className={`ml-1 rounded px-1.5 py-0.5 text-[10px] font-medium uppercase ${
                qualityLevel === "good"
                  ? "bg-emerald-500/15 text-emerald-300"
                  : qualityLevel === "fair"
                    ? "bg-amber-500/15 text-amber-300"
                    : "bg-red-500/20 text-red-200"
              }`}
            >
              {qualityLevel}
            </span>
          )}
          {clipSupported && (
            <button
              type="button"
              onClick={handleToggleClip}
              className={`ml-1 rounded px-2 py-0.5 text-[11px] font-medium transition ${
                clipRecording
                  ? "bg-red-500/25 text-red-200 ring-1 ring-red-500/50"
                  : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700"
              }`}
            >
              {clipRecording ? "Stop Clip" : "Record 10s"}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              const canvas = stageRef.current?.querySelector("canvas");
              if (canvas) downloadCanvasScreenshot(canvas);
            }}
            className="rounded bg-neutral-800 px-2 py-0.5 text-[11px] font-medium text-neutral-300 hover:bg-neutral-700"
          >
            Snap
          </button>
          <a
            href="#bench"
            className="rounded px-1.5 py-0.5 text-[11px] text-neutral-400 hover:bg-neutral-800 hover:text-neutral-200"
          >
            #bench
          </a>
        </div>
        <p className="text-xs text-neutral-400">
          {currentRoom.hint}
          {roomIndex === 1 && activeMaterial ? ` · ${activeMaterial}` : ""}
          {roomIndex === 2 && activeLighting ? ` · ${activeLighting}` : ""}
        </p>
      </header>

      <PermissionGate
        status={trackingStatus}
        errorMessage={errorMessage}
        onStartCamera={handleStartCamera}
        onStopCamera={() => {
          stopTracking("idle");
        }}
      />

      <SettingsDrawer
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

      <GestureHud />

      <Onboarding />

      {trackingStatus === "ready" && showLostHint && !handDetected && (
        <div
          className="pointer-events-none fixed top-24 left-1/2 z-20 -translate-x-1/2 rounded-full border border-neutral-800 bg-neutral-900/85 px-4 py-1.5 text-xs text-neutral-300 backdrop-blur"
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
            className="pointer-events-none fixed top-24 left-1/2 z-20 -translate-x-1/2 rounded-full border border-cyan-500/30 bg-neutral-900/85 px-4 py-1.5 text-xs text-cyan-200 backdrop-blur"
            role="status"
          >
            Hold an open palm still to engage
          </div>
        )}

      {qualityHint && (
        <div
          className="pointer-events-none fixed top-36 left-1/2 z-20 -translate-x-1/2 rounded-full border border-amber-500/40 bg-amber-950/80 px-4 py-1.5 text-xs text-amber-200 backdrop-blur"
          role="status"
        >
          {qualityHint}
        </div>
      )}

      {clipUrl && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-neutral-950/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Recorded clip preview"
        >
          <div className="w-full max-w-md space-y-3 rounded-2xl border border-neutral-800 bg-neutral-900 p-4 shadow-2xl">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-neutral-200">
                10s Clip Preview (on-device)
              </span>
              <button
                type="button"
                onClick={() => {
                  URL.revokeObjectURL(clipUrl);
                  setClipUrl(null);
                }}
                className="text-neutral-400 hover:text-neutral-100"
              >
                Close
              </button>
            </div>
            <video src={clipUrl} controls autoPlay loop className="w-full rounded-lg bg-black" />
            <div className="flex gap-2">
              <a
                href={clipUrl}
                download={`aether_clip_${String(Date.now())}.webm`}
                className="flex-1 rounded-lg bg-cyan-500/20 py-1.5 text-center text-xs font-medium text-cyan-200 hover:bg-cyan-500/30"
              >
                Download
              </a>
              <button
                type="button"
                onClick={() => {
                  URL.revokeObjectURL(clipUrl);
                  setClipUrl(null);
                }}
                className="flex-1 rounded-lg border border-neutral-700 bg-neutral-800 py-1.5 text-xs font-medium text-neutral-200 hover:bg-neutral-700"
              >
                Retake
              </button>
            </div>
          </div>
        </div>
      )}

      <DebugPanel
        config={gestureConfigRef.current}
        isRecording={isRecording}
        isReplaying={isReplaying}
        recordedCount={recordedCount}
        onToggleRecord={handleToggleRecord}
        onExportRecording={handleExportRecording}
        onReplayFile={handleReplayFile}
        onStopReplay={stopReplay}
      />
    </div>
  );
}
