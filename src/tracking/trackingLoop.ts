import type { HandLandmarker } from "@mediapipe/tasks-vision";
import type { QualityTier } from "../lib/adaptiveQuality";
import { handStore } from "../store/handStore";
import { useUiStore } from "../store/uiStore";
import type { HandFrame, Handedness, Landmark, TrackedHand } from "./types";

const MAX_HANDS = 2;
const LANDMARKS_PER_HAND = 21;

export function getTargetInferenceIntervalMs(
  qualityTier: QualityTier,
  avgInferenceMs: number,
): number {
  if (qualityTier === "low" || avgInferenceMs > 28) {
    return 1000 / 15;
  }
  if (qualityTier === "medium" || avgInferenceMs > 18) {
    return 1000 / 20;
  }
  return 1000 / 30;
}

type VideoWithRVFC = HTMLVideoElement & {
  requestVideoFrameCallback?: (
    callback: (now: number, metadata: VideoFrameCallbackMetadata) => void,
  ) => number;
  cancelVideoFrameCallback?: (handle: number) => void;
};

function createLandmarkPool(): Landmark[] {
  const pool: Landmark[] = [];
  for (let i = 0; i < LANDMARKS_PER_HAND; i++) {
    pool.push({ x: 0, y: 0, z: 0 });
  }
  return pool;
}

export type TrackingLoopHandle = {
  stop: () => void;
};

/**
 * Runs HandLandmarker inference on each new video frame via requestVideoFrameCallback
 * (falling back to requestAnimationFrame), pauses when the tab is hidden,
 * and reuses preallocated landmark buffers to avoid hot-path allocations.
 */
export function startTrackingLoop(
  video: HTMLVideoElement,
  landmarker: HandLandmarker,
  onFrame: (frame: HandFrame) => void,
): TrackingLoopHandle {
  const rVfcVideo = video as VideoWithRVFC;
  const requestVfc =
    typeof rVfcVideo.requestVideoFrameCallback === "function"
      ? rVfcVideo.requestVideoFrameCallback.bind(rVfcVideo)
      : null;
  const cancelVfc =
    typeof rVfcVideo.cancelVideoFrameCallback === "function"
      ? rVfcVideo.cancelVideoFrameCallback.bind(rVfcVideo)
      : null;
  const useRVFC = requestVfc !== null && cancelVfc !== null;

  // Preallocated hand buffers so per-frame updates never allocate.
  const handPool: TrackedHand[] = [
    { landmarks: createLandmarkPool(), handedness: "Right" },
    { landmarks: createLandmarkPool(), handedness: "Left" },
  ];
  const frame: HandFrame = {
    timestampMs: 0,
    inferenceMs: 0,
    videoWidth: 0,
    videoHeight: 0,
    hands: [],
  };

  let stopped = false;
  let handleId: number | null = null;
  let lastTimestampMs = 0;
  let lastVideoTime = -1;
  let lastInferenceMs = 0;
  let emaInferenceMs = 0;

  const processFrame = (): void => {
    if (stopped) return;

    if (!document.hidden && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      const currentVideoTime = video.currentTime;
      const now = performance.now();
      const targetIntervalMs = getTargetInferenceIntervalMs(
        useUiStore.getState().qualityTier,
        emaInferenceMs,
      );
      // Avoid duplicate inference on the same video frame and throttle to 30/20/15 Hz under load.
      if (
        (useRVFC || currentVideoTime !== lastVideoTime) &&
        now - lastInferenceMs >= targetIntervalMs
      ) {
        lastVideoTime = currentVideoTime;
        lastInferenceMs = now;
        const ts = now > lastTimestampMs ? now : lastTimestampMs + 1;
        lastTimestampMs = ts;

        const t0 = performance.now();
        const result = landmarker.detectForVideo(video, ts);
        const inferenceMs = performance.now() - t0;
        emaInferenceMs =
          emaInferenceMs === 0
            ? inferenceMs
            : emaInferenceMs * 0.8 + inferenceMs * 0.2;

        frame.timestampMs = ts;
        frame.inferenceMs = inferenceMs;
        frame.videoWidth = video.videoWidth;
        frame.videoHeight = video.videoHeight;
        frame.hands.length = 0;

        const count = Math.min(result.landmarks.length, MAX_HANDS);
        for (let h = 0; h < count; h++) {
          const rawHand = result.landmarks[h];
          const targetHand = handPool[h];
          if (!rawHand || !targetHand) continue;

          const handednessLabel = result.handedness[h]?.[0]?.categoryName;
          const handedness: Handedness = handednessLabel === "Left" ? "Left" : "Right";
          targetHand.handedness = handedness;

          const lmCount = Math.min(rawHand.length, LANDMARKS_PER_HAND);
          for (let i = 0; i < lmCount; i++) {
            const src = rawHand[i];
            const dst = targetHand.landmarks[i];
            if (!src || !dst) continue;
            dst.x = src.x;
            dst.y = src.y;
            dst.z = src.z;
          }
          frame.hands.push(targetHand);
        }

        handStore.lastFrameMs = ts;
        handStore.inferenceMs = inferenceMs;
        onFrame(frame);
      }
    }

    scheduleNext();
  };

  const scheduleNext = (): void => {
    if (stopped) return;
    if (requestVfc) {
      handleId = requestVfc(() => {
        processFrame();
      });
    } else {
      handleId = requestAnimationFrame(() => {
        processFrame();
      });
    }
  };

  scheduleNext();

  return {
    stop: (): void => {
      stopped = true;
      if (handleId !== null) {
        if (cancelVfc) {
          cancelVfc(handleId);
        } else {
          cancelAnimationFrame(handleId);
        }
        handleId = null;
      }
    },
  };
}
