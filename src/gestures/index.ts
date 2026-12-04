import { OneEuroFilter } from "../filters/oneEuro";
import type { InputEvent } from "../input/inputBus";
import { mapCameraPointToNdc, mirrorX } from "../input/mapping";
import type { GestureLabel } from "../store/handStore";
import type { HandFrame } from "../tracking/types";
import { classifyHand } from "./classify";
import { createClutch } from "./clutch";
import { GESTURE_CONFIG, type GestureConfig } from "./config";
import { palmCenter } from "./geometry";
import { createHandStateMachine } from "./stateMachine";
import { createSwipeDetector } from "./swipe";
import { createTwoHandTracker } from "./twoHand";

export type GestureEngineState = {
  primaryGesture: GestureLabel;
  dwellProgress: number;
  isTwoHand: boolean;
  clutchEngaged: boolean;
  clutchProgress: number;
  cursorNdc: [number, number];
};

export type GestureEngineOptions = {
  clutchEnabled?: boolean;
};

export type GestureEngine = {
  processFrame: (
    frame: HandFrame,
    emit: (event: InputEvent) => void,
  ) => GestureEngineState;
  setClutchEnabled: (enabled: boolean) => void;
  forceDisengage: () => void;
  reset: () => void;
};

/**
 * Pure gesture engine: converts HandFrame landmarks into discrete and continuous
 * InputEvents with One Euro filtering, per-hand hysteresis, optional engage clutch,
 * dwell, swipe, and two-hand scale/rotate.
 */
export function createGestureEngine(
  config: GestureConfig = { ...GESTURE_CONFIG },
  options: GestureEngineOptions = {},
): GestureEngine {
  const sm0 = createHandStateMachine(config);
  const sm1 = createHandStateMachine(config);
  const swipe = createSwipeDetector(config);
  const twoHand = createTwoHandTracker();
  const clutch = createClutch(config);

  let clutchEnabled = options.clutchEnabled ?? false;

  const filterTipX = new OneEuroFilter();
  const filterTipY = new OneEuroFilter();
  const filterWristX = new OneEuroFilter();
  const filterWristY = new OneEuroFilter();

  const ndcScratch: [number, number] = [0, 0];
  const palmScratch: [number, number] = [0, 0];

  let wasTracking = false;
  let wasGrabbing = false;
  let lastWristX: number | null = null;
  let lastWristY: number | null = null;

  let dwellStartMs: number | null = null;
  let dwellAnchorX = 0;
  let dwellAnchorY = 0;
  let dwellFired = false;

  const engineState: GestureEngineState = {
    primaryGesture: "none",
    dwellProgress: 0,
    isTwoHand: false,
    clutchEngaged: !clutchEnabled,
    clutchProgress: clutchEnabled ? 0 : 1,
    cursorNdc: [0, 0],
  };

  const resetDwell = (): void => {
    dwellStartMs = null;
    dwellFired = false;
    engineState.dwellProgress = 0;
  };

  const resetInteractionState = (): void => {
    filterTipX.reset();
    filterTipY.reset();
    filterWristX.reset();
    filterWristY.reset();
    swipe.reset();
    twoHand.update(false, 0, 0, 0, 0);
    lastWristX = null;
    lastWristY = null;
    resetDwell();
    engineState.isTwoHand = false;
  };

  const reset = (): void => {
    sm0.reset();
    sm1.reset();
    clutch.reset();
    resetInteractionState();
    wasTracking = false;
    wasGrabbing = false;
    engineState.primaryGesture = "none";
    engineState.clutchEngaged = !clutchEnabled;
    engineState.clutchProgress = clutchEnabled ? 0 : 1;
    engineState.cursorNdc[0] = 0;
    engineState.cursorNdc[1] = 0;
  };

  const setClutchEnabled = (enabled: boolean): void => {
    clutchEnabled = enabled;
    if (!enabled) {
      clutch.reset();
      engineState.clutchEngaged = true;
      engineState.clutchProgress = 1;
    } else {
      clutch.reset();
      engineState.clutchEngaged = false;
      engineState.clutchProgress = 0;
    }
  };

  const forceDisengage = (): void => {
    if (!clutchEnabled) return;
    clutch.forceDisengage();
    resetInteractionState();
    engineState.clutchEngaged = false;
    engineState.clutchProgress = 0;
  };

  const processFrame = (
    frame: HandFrame,
    emit: (event: InputEvent) => void,
  ): GestureEngineState => {
    const aspect =
      frame.videoHeight > 0 ? frame.videoWidth / frame.videoHeight : 4 / 3;
    const hand0 = frame.hands[0];
    const hand1 = frame.hands[1];

    const raw0 = hand0
      ? classifyHand(hand0.landmarks, sm0.getCurrent(), aspect, config)
      : null;
    const raw1 = hand1
      ? classifyHand(hand1.landmarks, sm1.getCurrent(), aspect, config)
      : null;

    const snap0 = sm0.update(raw0, frame.timestampMs);
    const snap1 = sm1.update(raw1, frame.timestampMs);

    if (snap0.isLost) {
      if (wasTracking) {
        wasTracking = false;
        if (wasGrabbing) {
          wasGrabbing = false;
          emit({ type: "grab-end", ndc: ndcScratch });
        }
        resetInteractionState();
        emit({ type: "tracking", status: "lost" });
      }
      if (clutchEnabled) {
        const c = clutch.update("none", false, 0, 0, frame.timestampMs);
        engineState.clutchEngaged = c.engaged;
        engineState.clutchProgress = c.progress;
      }
      engineState.primaryGesture = "none";
      return engineState;
    }

    if (!wasTracking) {
      wasTracking = true;
      emit({ type: "tracking", status: "found" });
    }

    const gesture0 = snap0.current;
    const gesture1 = snap1.current;
    engineState.primaryGesture = gesture0;

    if (!hand0) {
      return engineState;
    }

    if (clutchEnabled) {
      palmCenter(hand0.landmarks, palmScratch);
      const c = clutch.update(
        gesture0,
        true,
        mirrorX(palmScratch[0]),
        palmScratch[1],
        frame.timestampMs,
      );
      engineState.clutchEngaged = c.engaged;
      engineState.clutchProgress = c.progress;

      if (!c.engaged) {
        if (wasGrabbing) {
          wasGrabbing = false;
          emit({ type: "grab-end", ndc: ndcScratch });
        }
        resetInteractionState();
        return engineState;
      }
    } else {
      engineState.clutchEngaged = true;
      engineState.clutchProgress = 1;
    }

    // Suppress swipe briefly after releasing pinch or fist (relaxing hand drift).
    if (
      snap0.changed &&
      (snap0.previous === "pinch" || snap0.previous === "fist")
    ) {
      swipe.suppressUntil(
        frame.timestampMs + config.SWIPE_POST_RELEASE_SUPPRESS_MS,
      );
    }

    const tip0 = hand0.landmarks[8];
    const wrist0 = hand0.landmarks[0];
    if (!tip0 || !wrist0) {
      return engineState;
    }

    const fx = filterTipX.filter(tip0.x, frame.timestampMs);
    const fy = filterTipY.filter(tip0.y, frame.timestampMs);
    mapCameraPointToNdc(fx, fy, config.ACTIVE_REGION, ndcScratch);
    engineState.cursorNdc[0] = ndcScratch[0];
    engineState.cursorNdc[1] = ndcScratch[1];

    // Two-hand pinch takes priority over single-hand grab/rotate.
    const bothPinching =
      gesture0 === "pinch" && gesture1 === "pinch" && hand1 !== undefined;
    if (bothPinching) {
      const tip1 = hand1.landmarks[8];
      if (tip1) {
        if (wasGrabbing) {
          wasGrabbing = false;
          emit({ type: "grab-end", ndc: ndcScratch });
        }
        resetDwell();
        lastWristX = null;
        lastWristY = null;

        const twoResult = twoHand.update(
          true,
          mirrorX(tip0.x),
          tip0.y,
          mirrorX(tip1.x),
          tip1.y,
        );
        engineState.isTwoHand = true;
        if (twoResult) {
          emit({
            type: "scale",
            factor: twoResult.factor,
            rotateRad: twoResult.rotateRad,
          });
        }
        return engineState;
      }
    }

    engineState.isTwoHand = false;
    twoHand.update(false, 0, 0, 0, 0);

    // Single-hand pinch -> grab-start / grab-move / grab-end
    if (gesture0 === "pinch") {
      resetDwell();
      lastWristX = null;
      lastWristY = null;
      if (!wasGrabbing) {
        wasGrabbing = true;
        emit({ type: "grab-start", ndc: ndcScratch });
      } else {
        emit({ type: "grab-move", ndc: ndcScratch });
      }
      return engineState;
    }

    if (wasGrabbing) {
      wasGrabbing = false;
      emit({ type: "grab-end", ndc: ndcScratch });
    }

    // Single-hand fist -> rotate from wrist delta
    if (gesture0 === "fist") {
      resetDwell();
      const wx = mirrorX(filterWristX.filter(wrist0.x, frame.timestampMs));
      const wy = filterWristY.filter(wrist0.y, frame.timestampMs);
      if (lastWristX !== null && lastWristY !== null) {
        const dx = wx - lastWristX;
        const dy = wy - lastWristY;
        if (dx !== 0 || dy !== 0) {
          emit({ type: "rotate", dx, dy });
        }
      }
      lastWristX = wx;
      lastWristY = wy;
      return engineState;
    }

    lastWristX = null;
    lastWristY = null;

    // Emit hover for point / open / none
    emit({ type: "hover", ndc: ndcScratch });

    // Point -> dwell-to-select
    if (gesture0 === "point") {
      if (dwellStartMs === null) {
        dwellStartMs = frame.timestampMs;
        dwellAnchorX = ndcScratch[0];
        dwellAnchorY = ndcScratch[1];
        dwellFired = false;
        engineState.dwellProgress = 0;
      } else {
        const drift = Math.hypot(
          ndcScratch[0] - dwellAnchorX,
          ndcScratch[1] - dwellAnchorY,
        );
        if (drift > config.DWELL_RADIUS_NDC) {
          dwellStartMs = frame.timestampMs;
          dwellAnchorX = ndcScratch[0];
          dwellAnchorY = ndcScratch[1];
          dwellFired = false;
          engineState.dwellProgress = 0;
        } else if (!dwellFired) {
          const progress = Math.min(
            1,
            (frame.timestampMs - dwellStartMs) / Math.max(config.DWELL_MS, 1),
          );
          engineState.dwellProgress = progress;
          if (progress >= 1) {
            dwellFired = true;
            emit({ type: "select", ndc: ndcScratch });
          }
        }
      }
      swipe.update(false, 0, frame.timestampMs);
      return engineState;
    }

    resetDwell();

    // Open palm -> swipe detection
    if (gesture0 === "open") {
      palmCenter(hand0.landmarks, palmScratch);
      const dir = swipe.update(true, mirrorX(palmScratch[0]), frame.timestampMs);
      if (dir !== null) {
        emit({ type: "room-change", direction: dir });
      }
    } else {
      swipe.update(false, 0, frame.timestampMs);
    }

    return engineState;
  };

  return { processFrame, setClutchEnabled, forceDisengage, reset };
}
