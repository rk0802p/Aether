import { OneEuroFilter } from "../filters/oneEuro";
import type { InputEvent } from "../input/inputBus";
import { mapCameraPointToNdc, mirrorX } from "../input/mapping";
import type { GestureLabel } from "../store/handStore";
import type { Handedness, HandFrame, TrackedHand } from "../tracking/types";
import { classifyHand } from "./classify";
import { createClutch } from "./clutch";
import { GESTURE_CONFIG, type GestureConfig } from "./config";
import { createDepthPushDetector } from "./depthPush";
import { handSize, palmCenter, pinchRatio, pinchRatio3 } from "./geometry";
import { createHandStateMachine } from "./stateMachine";
import { createSwipeDetector } from "./swipe";
import { createTwoHandTracker } from "./twoHand";

export type PreferredHandedness = "auto" | "Left" | "Right";

export type GestureEngineState = {
  primaryGesture: GestureLabel;
  primaryHandIndex: number;
  dwellProgress: number;
  isTwoHand: boolean;
  clutchEngaged: boolean;
  clutchProgress: number;
  cursorNdc: [number, number];
};

export type GestureEngineOptions = {
  clutchEnabled?: boolean;
  depthPushEnabled?: boolean;
  preferredHandedness?: PreferredHandedness;
  /** Optional getter for current scene transform (keeps engine free of store imports). */
  getTransform?: () => { scaleFactor: number; rotateRad: number };
};

export type GestureEngine = {
  processFrame: (
    frame: HandFrame,
    emit: (event: InputEvent) => void,
  ) => GestureEngineState;
  setClutchEnabled: (enabled: boolean) => void;
  setDepthPushEnabled: (enabled: boolean) => void;
  setPreferredHandedness: (preferred: PreferredHandedness) => void;
  forceDisengage: () => void;
  reset: () => void;
};

const PRE_PINCH_BUFFER_SIZE = 5;
const distNdcScratch: [number, number] = [0, 0];

function selectPrimaryHandIndex(
  hands: readonly TrackedHand[],
  preferred: PreferredHandedness,
  hasPrevCursor: boolean,
  prevCursorNdc: readonly [number, number],
  activeRegion: GestureConfig["ACTIVE_REGION"],
): number {
  if (hands.length === 0) return -1;
  const h0 = hands[0];
  const h1 = hands[1];
  if (!h0) return -1;
  if (!h1) return 0;

  if (preferred !== "auto") {
    const m0 = h0.handedness === preferred;
    const m1 = h1.handedness === preferred;
    if (m0 && !m1) return 0;
    if (m1 && !m0) return 1;
  }

  if (hasPrevCursor) {
    const tip0 = h0.landmarks[8];
    const tip1 = h1.landmarks[8];
    if (tip0 && tip1) {
      mapCameraPointToNdc(tip0.x, tip0.y, activeRegion, distNdcScratch);
      const d0 = Math.hypot(
        distNdcScratch[0] - prevCursorNdc[0],
        distNdcScratch[1] - prevCursorNdc[1],
      );
      mapCameraPointToNdc(tip1.x, tip1.y, activeRegion, distNdcScratch);
      const d1 = Math.hypot(
        distNdcScratch[0] - prevCursorNdc[0],
        distNdcScratch[1] - prevCursorNdc[1],
      );
      return d1 < d0 ? 1 : 0;
    }
  }

  return 0;
}

type HandSlotTracker = {
  active: boolean;
  wristX: number;
  wristY: number;
  handedness: Handedness;
};

/**
 * Matches up to 2 incoming hands to persistent slots using nearest wrist
 * distance with handedness match as a tiebreaker so per-hand state machines
 * stay bound to the same physical hand when array order swaps.
 */
function matchHandSlots(
  hands: readonly TrackedHand[],
  slots: readonly [HandSlotTracker, HandSlotTracker],
  out: [number, number],
): void {
  out[0] = -1;
  out[1] = -1;
  const h0 = hands[0];
  const h1 = hands[1];
  const s0 = slots[0];
  const s1 = slots[1];

  if (!h0) return;

  const cost = (hand: TrackedHand, slot: HandSlotTracker): number => {
    if (!slot.active) return 10;
    const w = hand.landmarks[0];
    if (!w) return 10;
    const d = Math.hypot(w.x - slot.wristX, w.y - slot.wristY);
    return hand.handedness === slot.handedness ? d : d + 0.08;
  };

  if (!h1) {
    const c0 = cost(h0, s0);
    const c1 = cost(h0, s1);
    out[c1 < c0 ? 1 : 0] = 0;
    return;
  }

  const straightCost = cost(h0, s0) + cost(h1, s1);
  const swappedCost = cost(h0, s1) + cost(h1, s0);
  if (swappedCost < straightCost) {
    out[0] = 1;
    out[1] = 0;
  } else {
    out[0] = 0;
    out[1] = 1;
  }
}

/**
 * Pure gesture engine: converts HandFrame landmarks into discrete and continuous
 * InputEvents with One Euro filtering, persistent hand-slot tracking,
 * per-hand hysteresis, optional engage clutch, dwell, pinch-tap, swipe,
 * and two-hand scale/rotate.
 */
export function createGestureEngine(
  config: GestureConfig = { ...GESTURE_CONFIG },
  options: GestureEngineOptions = {},
): GestureEngine {
  const sm0 = createHandStateMachine(config);
  const sm1 = createHandStateMachine(config);
  const handSlots: [HandSlotTracker, HandSlotTracker] = [
    { active: false, wristX: 0, wristY: 0, handedness: "Right" },
    { active: false, wristX: 0, wristY: 0, handedness: "Left" },
  ];
  const slotHandIdx: [number, number] = [-1, -1];
  const swipe = createSwipeDetector(config);
  const depthPush = createDepthPushDetector();
  const twoHand = createTwoHandTracker();
  const clutch = createClutch(config);
  const getTransform =
    options.getTransform ?? ((): { scaleFactor: number; rotateRad: number } => ({ scaleFactor: 1, rotateRad: 0 }));

  let clutchEnabled = options.clutchEnabled ?? false;
  let depthPushEnabled = options.depthPushEnabled ?? false;
  let preferredHandedness: PreferredHandedness =
    options.preferredHandedness ?? "auto";

  const filterTipX = new OneEuroFilter();
  const filterTipY = new OneEuroFilter();
  const filterWristX = new OneEuroFilter();
  const filterWristY = new OneEuroFilter();

  const ndcScratch: [number, number] = [0, 0];
  const grabStartNdcScratch: [number, number] = [0, 0];
  const palmScratch: [number, number] = [0, 0];

  const prePinchRingX = new Float64Array(PRE_PINCH_BUFFER_SIZE);
  const prePinchRingY = new Float64Array(PRE_PINCH_BUFFER_SIZE);
  let prePinchWriteIdx = 0;
  let prePinchCount = 0;

  let wasTracking = false;
  let wasGrabbing = false;
  let pinchStartMs = 0;
  let pinchStartX = 0;
  let pinchStartY = 0;
  let pinchMaxMove = 0;
  let hasPrevCursor = false;
  let lastWristX: number | null = null;
  let lastWristY: number | null = null;

  let dwellStartMs: number | null = null;
  let dwellAnchorX = 0;
  let dwellAnchorY = 0;
  let dwellFired = false;

  const engineState: GestureEngineState = {
    primaryGesture: "none",
    primaryHandIndex: -1,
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

  const resetPrePinch = (): void => {
    prePinchWriteIdx = 0;
    prePinchCount = 0;
  };

  const resetInteractionState = (): void => {
    filterTipX.reset();
    filterTipY.reset();
    filterWristX.reset();
    filterWristY.reset();
    swipe.reset();
    depthPush.reset();
    twoHand.update(false, 0, 0, 0, 0);
    lastWristX = null;
    lastWristY = null;
    hasPrevCursor = false;
    resetPrePinch();
    resetDwell();
    engineState.isTwoHand = false;
  };

  const reset = (): void => {
    sm0.reset();
    sm1.reset();
    handSlots[0].active = false;
    handSlots[1].active = false;
    clutch.reset();
    resetInteractionState();
    wasTracking = false;
    wasGrabbing = false;
    pinchStartMs = 0;
    pinchStartX = 0;
    pinchStartY = 0;
    pinchMaxMove = 0;
    engineState.primaryGesture = "none";
    engineState.primaryHandIndex = -1;
    engineState.clutchEngaged = !clutchEnabled;
    engineState.clutchProgress = clutchEnabled ? 0 : 1;
    engineState.cursorNdc[0] = 0;
    engineState.cursorNdc[1] = 0;
  };

  const setDepthPushEnabled = (enabled: boolean): void => {
    depthPushEnabled = enabled;
    depthPush.reset();
  };

  const setPreferredHandedness = (preferred: PreferredHandedness): void => {
    preferredHandedness = preferred;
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
    // Match incoming hands to persistent slots so state machines follow physical hands.
    matchHandSlots(frame.hands, handSlots, slotHandIdx);
    const slotHand0 = slotHandIdx[0] >= 0 ? frame.hands[slotHandIdx[0]] : undefined;
    const slotHand1 = slotHandIdx[1] >= 0 ? frame.hands[slotHandIdx[1]] : undefined;

    if (slotHand0?.landmarks[0]) {
      handSlots[0].active = true;
      handSlots[0].wristX = slotHand0.landmarks[0].x;
      handSlots[0].wristY = slotHand0.landmarks[0].y;
      handSlots[0].handedness = slotHand0.handedness;
    } else {
      handSlots[0].active = false;
    }
    if (slotHand1?.landmarks[0]) {
      handSlots[1].active = true;
      handSlots[1].wristX = slotHand1.landmarks[0].x;
      handSlots[1].wristY = slotHand1.landmarks[0].y;
      handSlots[1].handedness = slotHand1.handedness;
    } else {
      handSlots[1].active = false;
    }

    const rawSlot0 = slotHand0
      ? classifyHand(slotHand0.landmarks, sm0.getCurrent(), aspect, config, slotHand0.worldLandmarks)
      : null;
    const rawSlot1 = slotHand1
      ? classifyHand(slotHand1.landmarks, sm1.getCurrent(), aspect, config, slotHand1.worldLandmarks)
      : null;

    const snapSlot0 = sm0.update(rawSlot0, frame.timestampMs);
    const snapSlot1 = sm1.update(rawSlot1, frame.timestampMs);

    const primaryIdx = selectPrimaryHandIndex(
      frame.hands,
      preferredHandedness,
      hasPrevCursor,
      engineState.cursorNdc,
      config.ACTIVE_REGION,
    );
    const primarySlot =
      primaryIdx >= 0 && slotHandIdx[1] === primaryIdx ? 1 : 0;
    const hand0 = primaryIdx >= 0 ? frame.hands[primaryIdx] : undefined;
    const hand1 =
      primaryIdx >= 0 ? frame.hands[primaryIdx === 0 ? 1 : 0] : undefined;
    const snap0 = primarySlot === 0 ? snapSlot0 : snapSlot1;
    const snap1 = primarySlot === 0 ? snapSlot1 : snapSlot0;
    engineState.primaryHandIndex = primaryIdx;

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
    const thumb0 = hand0.landmarks[4];
    const wrist0 = hand0.landmarks[0];
    if (!tip0 || !wrist0) {
      return engineState;
    }

    const ratio0 =
      hand0.worldLandmarks && hand0.worldLandmarks.length >= 21
        ? pinchRatio3(hand0.worldLandmarks)
        : pinchRatio(hand0.landmarks, aspect);
    const useMidpoint =
      thumb0 !== undefined &&
      (gesture0 === "pinch" || ratio0 < config.PINCH_EXIT);
    const rawCursorX = useMidpoint ? (tip0.x + thumb0.x) * 0.5 : tip0.x;
    const rawCursorY = useMidpoint ? (tip0.y + thumb0.y) * 0.5 : tip0.y;

    const fx = filterTipX.filter(rawCursorX, frame.timestampMs);
    const fy = filterTipY.filter(rawCursorY, frame.timestampMs);
    mapCameraPointToNdc(fx, fy, config.ACTIVE_REGION, ndcScratch);
    engineState.cursorNdc[0] = ndcScratch[0];
    engineState.cursorNdc[1] = ndcScratch[1];
    hasPrevCursor = true;

    if (gesture0 !== "pinch" && !wasGrabbing && ratio0 >= config.PINCH_EXIT) {
      prePinchRingX[prePinchWriteIdx] = ndcScratch[0];
      prePinchRingY[prePinchWriteIdx] = ndcScratch[1];
      prePinchWriteIdx = (prePinchWriteIdx + 1) % PRE_PINCH_BUFFER_SIZE;
      if (prePinchCount < PRE_PINCH_BUFFER_SIZE) {
        prePinchCount += 1;
      }
    }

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

        const currentTransform = getTransform();
        const twoResult = twoHand.update(
          true,
          mirrorX(tip0.x),
          tip0.y,
          mirrorX(tip1.x),
          tip1.y,
          currentTransform.scaleFactor,
          currentTransform.rotateRad,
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
        pinchStartMs = frame.timestampMs;
        pinchStartX = ndcScratch[0];
        pinchStartY = ndcScratch[1];
        pinchMaxMove = 0;
        if (prePinchCount > 0) {
          const oldestIdx =
            prePinchCount < PRE_PINCH_BUFFER_SIZE ? 0 : prePinchWriteIdx;
          grabStartNdcScratch[0] = prePinchRingX[oldestIdx] ?? ndcScratch[0];
          grabStartNdcScratch[1] = prePinchRingY[oldestIdx] ?? ndcScratch[1];
        } else {
          grabStartNdcScratch[0] = ndcScratch[0];
          grabStartNdcScratch[1] = ndcScratch[1];
        }
        emit({ type: "grab-start", ndc: grabStartNdcScratch });
      } else if (ratio0 < config.PINCH_EXIT) {
        const moveDist = Math.hypot(
          ndcScratch[0] - pinchStartX,
          ndcScratch[1] - pinchStartY,
        );
        if (moveDist > pinchMaxMove) pinchMaxMove = moveDist;
        emit({ type: "grab-move", ndc: ndcScratch });
      } else {
        emit({ type: "grab-move", ndc: ndcScratch });
      }
      return engineState;
    }

    if (wasGrabbing) {
      wasGrabbing = false;
      const pinchDuration = frame.timestampMs - pinchStartMs;
      emit({ type: "grab-end", ndc: ndcScratch });
      if (
        pinchDuration <= config.PINCH_TAP_MAX_MS &&
        pinchMaxMove < config.PINCH_TAP_MAX_MOVE_NDC
      ) {
        emit({ type: "select", ndc: grabStartNdcScratch });
      }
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

    // Open palm -> swipe detection & optional push-palm-forward depth-select
    if (gesture0 === "open") {
      palmCenter(hand0.landmarks, palmScratch);
      const dir = swipe.update(true, mirrorX(palmScratch[0]), frame.timestampMs);
      if (dir !== null) {
        emit({ type: "room-change", direction: dir });
      }
      if (depthPushEnabled) {
        const size = handSize(hand0.landmarks, aspect);
        if (depthPush.update(true, size, frame.timestampMs)) {
          emit({ type: "select", ndc: ndcScratch });
        }
      }
    } else {
      swipe.update(false, 0, frame.timestampMs);
      if (depthPushEnabled) {
        depthPush.update(false, 0, frame.timestampMs);
      }
    }

    return engineState;
  };

  return {
    processFrame,
    setClutchEnabled,
    setDepthPushEnabled,
    setPreferredHandedness,
    forceDisengage,
    reset,
  };
}
