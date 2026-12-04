import type { HandLandmarker } from "@mediapipe/tasks-vision";
import { useCallback, useEffect, useRef, useState } from "react";
import { OneEuroFilter } from "./filters/oneEuro";
import { GESTURE_CONFIG } from "./gestures/config";
import { inputBus, type InputEvent } from "./input/inputBus";
import { mapCameraPointToNdc } from "./input/mapping";
import { attachMouseFallback } from "./input/mouseFallback";
import { log } from "./lib/log";
import { handStore } from "./store/handStore";
import { ROOM_COUNT, useUiStore } from "./store/uiStore";
import { startCamera, type CameraSession } from "./tracking/camera";
import { createHandLandmarker } from "./tracking/handLandmarker";
import { startTrackingLoop, type TrackingLoopHandle } from "./tracking/trackingLoop";
import type { HandFrame, TrackedHand } from "./tracking/types";
import { HandOverlay } from "./ui/HandOverlay";
import { PermissionGate } from "./ui/PermissionGate";

const ROOM_NAMES = ["Showroom", "Materials", "Studio"] as const;

function formatEvent(event: InputEvent): string {
  switch (event.type) {
    case "hover":
    case "select":
    case "grab-start":
    case "grab-move":
    case "grab-end":
      return `${event.type} [${event.ndc[0].toFixed(3)}, ${event.ndc[1].toFixed(3)}]`;
    case "rotate":
      return `rotate dx=${event.dx.toFixed(4)} dy=${event.dy.toFixed(4)}`;
    case "scale":
      return `scale factor=${event.factor.toFixed(3)} rot=${event.rotateRad.toFixed(3)}`;
    case "room-change":
      return `room-change direction=${String(event.direction)}`;
    case "tracking":
      return `tracking status=${event.status}`;
  }
}

export function App() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const dotRef = useRef<HTMLDivElement | null>(null);
  const eventTextRef = useRef<HTMLParagraphElement | null>(null);
  const handsRef = useRef<TrackedHand[]>([]);

  const sessionRef = useRef<{
    camera: CameraSession | null;
    landmarker: HandLandmarker | null;
    loop: TrackingLoopHandle | null;
    cancelled: boolean;
  }>({ camera: null, landmarker: null, loop: null, cancelled: false });

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const roomIndex = useUiStore((state) => state.roomIndex);
  const trackingStatus = useUiStore((state) => state.trackingStatus);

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
    useUiStore.getState().setTrackingStatus(nextStatus);
  }, []);

  const handleStartCamera = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;

    stopTracking("idle");
    sessionRef.current.cancelled = false;
    setErrorMessage(null);
    useUiStore.getState().setTrackingStatus("requesting");

    const filterX = new OneEuroFilter();
    const filterY = new OneEuroFilter();
    const ndcScratch: [number, number] = [0, 0];
    let hadHand = false;

    const onFrame = (frame: HandFrame): void => {
      handsRef.current = frame.hands;
      const primary = frame.hands[0];

      if (!primary) {
        if (hadHand) {
          hadHand = false;
          filterX.reset();
          filterY.reset();
          inputBus.emit({ type: "tracking", status: "lost" });
        }
        return;
      }

      if (!hadHand) {
        hadHand = true;
        inputBus.emit({ type: "tracking", status: "found" });
      }

      const indexTip = primary.landmarks[8];
      if (!indexTip) return;

      const fx = filterX.filter(indexTip.x, frame.timestampMs);
      const fy = filterY.filter(indexTip.y, frame.timestampMs);
      mapCameraPointToNdc(fx, fy, GESTURE_CONFIG.ACTIVE_REGION, ndcScratch);
      inputBus.emit({ type: "hover", ndc: ndcScratch });
    };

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
        sessionRef.current.loop = startTrackingLoop(video, landmarker, onFrame);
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
  }, [stopTracking]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const updateDot = (ndc: [number, number]): void => {
      handStore.cursorNdc[0] = ndc[0];
      handStore.cursorNdc[1] = ndc[1];
      const dot = dotRef.current;
      if (!dot) return;
      const xPct = (ndc[0] + 1) * 50;
      const yPct = (1 - ndc[1]) * 50;
      dot.style.left = `${xPct.toFixed(2)}%`;
      dot.style.top = `${yPct.toFixed(2)}%`;
    };

    const unsubscribeBus = inputBus.subscribe((event) => {
      if (eventTextRef.current) {
        eventTextRef.current.textContent = formatEvent(event);
      }

      switch (event.type) {
        case "hover":
        case "select":
        case "grab-move":
          updateDot(event.ndc);
          break;
        case "grab-start":
          handStore.isGrabbing = true;
          updateDot(event.ndc);
          dotRef.current?.classList.add("scale-75", "bg-amber-400");
          dotRef.current?.classList.remove("bg-cyan-400");
          break;
        case "grab-end":
          handStore.isGrabbing = false;
          updateDot(event.ndc);
          dotRef.current?.classList.remove("scale-75", "bg-amber-400");
          dotRef.current?.classList.add("bg-cyan-400");
          break;
        case "room-change":
          useUiStore.getState().stepRoom(event.direction);
          break;
        default:
          break;
      }
    });

    const detachFallback = attachMouseFallback(stage, inputBus);

    return () => {
      detachFallback();
      unsubscribeBus();
      stopTracking("idle");
    };
  }, [stopTracking]);

  return (
    <div
      ref={stageRef}
      className="relative h-screen w-screen overflow-hidden bg-neutral-950 text-neutral-100 select-none"
      aria-label="Aether spatial input stage"
    >
      <video
        ref={videoRef}
        className="pointer-events-none fixed bottom-6 left-6 z-10 h-28 w-36 -scale-x-100 rounded-lg border border-neutral-800 object-cover opacity-70"
        style={{ display: trackingStatus === "ready" ? "block" : "none" }}
        muted
        playsInline
      />

      <HandOverlay active={trackingStatus === "ready"} handsRef={handsRef} />

      <div className="pointer-events-none fixed top-6 left-6 z-20 space-y-2 rounded-xl border border-neutral-800 bg-neutral-900/80 px-4 py-3 backdrop-blur">
        <div className="flex items-center gap-3 text-xs tracking-wider text-neutral-400 uppercase">
          <span>Aether</span>
          <span className="text-neutral-600">|</span>
          <span>
            Room {roomIndex + 1}/{ROOM_COUNT}: {ROOM_NAMES[roomIndex]}
          </span>
          <span className="text-neutral-600">|</span>
          <span>Tracking: {trackingStatus}</span>
        </div>
        <p ref={eventTextRef} className="font-mono text-sm text-cyan-300">
          Move, click, drag, wheel, ArrowLeft/ArrowRight, or enable camera
        </p>
      </div>

      <PermissionGate
        status={trackingStatus}
        errorMessage={errorMessage}
        onStartCamera={handleStartCamera}
        onStopCamera={() => {
          stopTracking("idle");
        }}
      />

      <div
        ref={dotRef}
        className="pointer-events-none absolute top-1/2 left-1/2 z-20 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan-400 shadow-[0_0_16px_rgba(34,211,238,0.8)] transition-transform duration-75"
      />
    </div>
  );
}
