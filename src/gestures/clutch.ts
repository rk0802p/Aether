import type { GestureLabel } from "../store/handStore";
import { GESTURE_CONFIG, type GestureConfig } from "./config";

export type ClutchState = {
  engaged: boolean;
  progress: number;
  changed: boolean;
};

export type ClutchController = {
  update: (
    gesture: GestureLabel,
    hasHand: boolean,
    palmX: number,
    palmY: number,
    timestampMs: number,
  ) => ClutchState;
  forceDisengage: () => void;
  isEngaged: () => boolean;
  reset: () => void;
};

/**
 * Engage/disengage clutch state machine:
 * - Disengaged by default so incidental hand movement never moves the 3D scene.
 * - Hold a still open palm for `CLUTCH_ENGAGE_MS` (800 ms) to engage.
 * - Auto-disengages after `CLUTCH_IDLE_MS` (4000 ms) of no hand or `none` gesture.
 */
export function createClutch(
  config: Pick<
    GestureConfig,
    "CLUTCH_ENGAGE_MS" | "CLUTCH_STILL_RADIUS" | "CLUTCH_IDLE_MS"
  > = GESTURE_CONFIG,
): ClutchController {
  let engaged = false;
  let holdStartMs: number | null = null;
  let anchorX = 0;
  let anchorY = 0;
  let idleStartMs: number | null = null;

  const state: ClutchState = {
    engaged: false,
    progress: 0,
    changed: false,
  };

  const reset = (): void => {
    engaged = false;
    holdStartMs = null;
    idleStartMs = null;
    state.engaged = false;
    state.progress = 0;
    state.changed = false;
  };

  const forceDisengage = (): void => {
    const wasEngaged = engaged;
    engaged = false;
    holdStartMs = null;
    idleStartMs = null;
    state.engaged = false;
    state.progress = 0;
    state.changed = wasEngaged;
  };

  const update = (
    gesture: GestureLabel,
    hasHand: boolean,
    palmX: number,
    palmY: number,
    timestampMs: number,
  ): ClutchState => {
    state.changed = false;

    if (!engaged) {
      idleStartMs = null;
      if (!hasHand || gesture !== "open") {
        holdStartMs = null;
        state.progress = 0;
        state.engaged = false;
        return state;
      }

      if (holdStartMs === null) {
        holdStartMs = timestampMs;
        anchorX = palmX;
        anchorY = palmY;
        state.progress = 0;
        state.engaged = false;
        return state;
      }

      const drift = Math.hypot(palmX - anchorX, palmY - anchorY);
      if (drift > config.CLUTCH_STILL_RADIUS) {
        holdStartMs = timestampMs;
        anchorX = palmX;
        anchorY = palmY;
        state.progress = 0;
        state.engaged = false;
        return state;
      }

      const elapsed = timestampMs - holdStartMs;
      const progress = Math.min(1, elapsed / Math.max(config.CLUTCH_ENGAGE_MS, 1));
      state.progress = progress;

      if (progress >= 1) {
        engaged = true;
        holdStartMs = null;
        state.engaged = true;
        state.progress = 1;
        state.changed = true;
      }
      return state;
    }

    // Engaged: auto-disengage after CLUTCH_IDLE_MS with no hand or idle `none` gesture.
    state.progress = 1;
    if (!hasHand || gesture === "none") {
      if (idleStartMs === null) {
        idleStartMs = timestampMs;
      } else if (timestampMs - idleStartMs >= config.CLUTCH_IDLE_MS) {
        engaged = false;
        idleStartMs = null;
        state.engaged = false;
        state.progress = 0;
        state.changed = true;
      }
    } else {
      idleStartMs = null;
    }

    return state;
  };

  return {
    update,
    forceDisengage,
    isEngaged: () => engaged,
    reset,
  };
}
