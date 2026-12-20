import type { HandLandmarker } from "@mediapipe/tasks-vision";
import { handStore } from "../store/handStore";
import { mapHandedness } from "./handedness";
import type { HandFrame, Handedness, Landmark, TrackedHand } from "./types";

const MAX_HANDS = 2;
const LANDMARKS_PER_HAND = 21;
const THROTTLE_TOLERANCE = 0.85;

/**
 * Hand-tracking inference cadence is driven solely by measured inference time,
 * decoupled from the 3D render quality tier.
 */
export function getTargetInferenceIntervalMs(avgInferenceMs: number): number {
  if (avgInferenceMs > 28) {
    return 1000 / 15;
  }
  if (avgInferenceMs > 18) {
    return 1000 / 20;
  }
  return 1000 / 30;
}

/**
 * When synchronous inference exceeds the target frame budget, enforce a short
 * cooldown so the main thread can process clicks, keyboard input, and paint
 * instead of entering a back-to-back blocking loop.
 */
export function computeSlowFrameCooldownMs(
  inferenceMs: number,
  targetIntervalMs: number,
): number {
  if (inferenceMs <= targetIntervalMs) {
    return 0;
  }
  return Math.min(Math.max(16, inferenceMs * 0.25), 50);
}

export type FrameThrottleInput = {
  useRVFC: boolean;
  currentVideoTime: number;
  lastVideoTime: number;
  nowMs: number;
  lastInferenceMs: number;
  targetIntervalMs: number;
};

/**
 * Pure frame throttle decision with 0.85x tolerance so jittered 30 fps
 * video frame arrivals (~29-34 ms) are not unnecessarily skipped.
 */
export function shouldProcessVideoFrame(input: FrameThrottleInput): boolean {
  if (!input.useRVFC && input.currentVideoTime === input.lastVideoTime) {
    return false;
  }
  return input.nowMs - input.lastInferenceMs >= input.targetIntervalMs * THROTTLE_TOLERANCE;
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
    { landmarks: createLandmarkPool(), worldLandmarks: createLandmarkPool(), handedness: "Right" },
    { landmarks: createLandmarkPool(), worldLandmarks: createLandmarkPool(), handedness: "Left" },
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
  let nextInferenceAfterMs = 0;
  let emaInferenceMs = 0;

  const processFrame = (metadata?: VideoFrameCallbackMetadata): void => {
    if (stopped) return;

    if (!document.hidden && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      const currentVideoTime = video.currentTime;
      const now = performance.now();
      const targetIntervalMs = getTargetInferenceIntervalMs(emaInferenceMs);
      // Avoid duplicate inference on the same video frame and throttle with jitter tolerance.
      if (
        now >= nextInferenceAfterMs &&
        shouldProcessVideoFrame({
          useRVFC,
          currentVideoTime,
          lastVideoTime,
          nowMs: now,
          lastInferenceMs,
          targetIntervalMs,
        })
      ) {
        lastVideoTime = currentVideoTime;
        lastInferenceMs = now;
        const ts = now > lastTimestampMs ? now : lastTimestampMs + 1;
        lastTimestampMs = ts;

        const t0 = performance.now();
        const result = landmarker.detectForVideo(video, ts);
        const doneMs = performance.now();
        const inferenceMs = doneMs - t0;
        const cooldownMs = computeSlowFrameCooldownMs(inferenceMs, targetIntervalMs);
        nextInferenceAfterMs = cooldownMs > 0 ? doneMs + cooldownMs : 0;
        emaInferenceMs =
          emaInferenceMs === 0
            ? inferenceMs
            : emaInferenceMs * 0.8 + inferenceMs * 0.2;

        frame.timestampMs = ts;
        frame.inferenceMs = inferenceMs;
        frame.videoWidth = video.videoWidth;
        frame.videoHeight = video.videoHeight;
        frame.captureTimeMs = metadata?.captureTime;
        frame.expectedDisplayTimeMs = metadata?.expectedDisplayTime;
        frame.hands.length = 0;

        const count = Math.min(result.landmarks.length, MAX_HANDS);
        if (count === 0) {
          handStore.rawHandedness = "--";
          handStore.correctedHandedness = "--";
        }
        for (let h = 0; h < count; h++) {
          const rawHand = result.landmarks[h];
          const targetHand = handPool[h];
          if (!rawHand || !targetHand) continue;

          const handednessLabel = result.handedness[h]?.[0]?.categoryName;
          const rawHandedness: Handedness = handednessLabel === "Left" ? "Left" : "Right";
          // Raw camera video is fed un-mirrored; CSS only mirrors the preview element.
          const corrected = mapHandedness(rawHandedness, false);
          targetHand.handedness = corrected;
          if (h === 0) {
            handStore.rawHandedness = rawHandedness;
            handStore.correctedHandedness = corrected;
          }

          const lmCount = Math.min(rawHand.length, LANDMARKS_PER_HAND);
          for (let i = 0; i < lmCount; i++) {
            const src = rawHand[i];
            const dst = targetHand.landmarks[i];
            if (!src || !dst) continue;
            dst.x = src.x;
            dst.y = src.y;
            dst.z = src.z;
          }

          const rawWorld = result.worldLandmarks[h];
          const dstWorldPool = targetHand.worldLandmarks;
          if (rawWorld && dstWorldPool) {
            const worldCount = Math.min(rawWorld.length, LANDMARKS_PER_HAND);
            for (let i = 0; i < worldCount; i++) {
              const src = rawWorld[i];
              const dst = dstWorldPool[i];
              if (!src || !dst) continue;
              dst.x = src.x;
              dst.y = src.y;
              dst.z = src.z;
            }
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
      handleId = requestVfc((_now, metadata) => {
        processFrame(metadata);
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
