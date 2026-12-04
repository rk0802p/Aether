import type { GestureLabel } from "../store/handStore";
import { GESTURE_CONFIG, type GestureConfig } from "./config";

export type HandStateSnapshot = {
  current: GestureLabel;
  previous: GestureLabel;
  changed: boolean;
  isLost: boolean;
};

export type HandStateMachine = {
  update: (rawGesture: GestureLabel | null, timestampMs: number) => HandStateSnapshot;
  reset: () => void;
  getCurrent: () => GestureLabel;
};

/**
 * Per-hand hysteresis state machine: requires `MIN_FRAMES_ENTER` consecutive frames
 * to enter a new gesture, `MIN_FRAMES_EXIT` frames to release pinch/fist, and holds
 * state through brief tracking dropouts up to `TRACKING_LOST_GRACE_MS`.
 */
export function createHandStateMachine(
  config: Pick<
    GestureConfig,
    "MIN_FRAMES_ENTER" | "MIN_FRAMES_EXIT" | "TRACKING_LOST_GRACE_MS"
  > = GESTURE_CONFIG,
): HandStateMachine {
  let current: GestureLabel = "none";
  let candidate: GestureLabel = "none";
  let candidateFrames = 0;
  let lostSinceMs: number | null = null;

  const snapshot: HandStateSnapshot = {
    current: "none",
    previous: "none",
    changed: false,
    isLost: true,
  };

  const reset = (): void => {
    current = "none";
    candidate = "none";
    candidateFrames = 0;
    lostSinceMs = null;
    snapshot.current = "none";
    snapshot.previous = "none";
    snapshot.changed = false;
    snapshot.isLost = true;
  };

  const update = (
    rawGesture: GestureLabel | null,
    timestampMs: number,
  ): HandStateSnapshot => {
    snapshot.previous = current;
    snapshot.changed = false;

    if (rawGesture === null) {
      if (lostSinceMs === null) {
        lostSinceMs = timestampMs;
      }
      const elapsed = timestampMs - lostSinceMs;
      if (elapsed >= config.TRACKING_LOST_GRACE_MS) {
        if (current !== "none") {
          current = "none";
          snapshot.current = "none";
          snapshot.changed = true;
        }
        candidate = "none";
        candidateFrames = 0;
        snapshot.isLost = true;
      } else {
        snapshot.current = current;
        snapshot.isLost = false;
      }
      return snapshot;
    }

    lostSinceMs = null;
    snapshot.isLost = false;

    if (rawGesture === current) {
      candidate = current;
      candidateFrames = 0;
      snapshot.current = current;
      return snapshot;
    }

    if (rawGesture === candidate) {
      candidateFrames += 1;
    } else {
      candidate = rawGesture;
      candidateFrames = 1;
    }

    const requiredFrames =
      current === "pinch" || current === "fist"
        ? config.MIN_FRAMES_EXIT
        : config.MIN_FRAMES_ENTER;

    if (candidateFrames >= requiredFrames) {
      current = candidate;
      candidateFrames = 0;
      snapshot.current = current;
      snapshot.changed = true;
    } else {
      snapshot.current = current;
    }

    return snapshot;
  };

  return {
    update,
    reset,
    getCurrent: () => current,
  };
}
