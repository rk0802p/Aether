import type { GestureLabel } from "../store/handStore";
import type { Landmark } from "../tracking/types";
import { GESTURE_CONFIG, type GestureConfig } from "./config";
import { FINGER_JOINTS, isFingerExtended, pinchRatio } from "./geometry";

/**
 * Classifies a single hand's 21 landmarks into a raw gesture candidate.
 * Uses priority order (pinch > fist > point > open > none) and hysteresis on pinch.
 */
export function classifyHand(
  landmarks: readonly Landmark[],
  currentGesture: GestureLabel,
  aspect = 4 / 3,
  config: Pick<
    GestureConfig,
    "PINCH_ENTER" | "PINCH_EXIT" | "EXTENDED_MARGIN"
  > = GESTURE_CONFIG,
): GestureLabel {
  if (landmarks.length < 21) return "none";

  const pinchThreshold =
    currentGesture === "pinch" ? config.PINCH_EXIT : config.PINCH_ENTER;
  if (pinchRatio(landmarks, aspect) < pinchThreshold) {
    return "pinch";
  }

  const indexExt = isFingerExtended(
    landmarks,
    FINGER_JOINTS.index[0],
    FINGER_JOINTS.index[1],
    aspect,
    config.EXTENDED_MARGIN,
  );
  const middleExt = isFingerExtended(
    landmarks,
    FINGER_JOINTS.middle[0],
    FINGER_JOINTS.middle[1],
    aspect,
    config.EXTENDED_MARGIN,
  );
  const ringExt = isFingerExtended(
    landmarks,
    FINGER_JOINTS.ring[0],
    FINGER_JOINTS.ring[1],
    aspect,
    config.EXTENDED_MARGIN,
  );
  const pinkyExt = isFingerExtended(
    landmarks,
    FINGER_JOINTS.pinky[0],
    FINGER_JOINTS.pinky[1],
    aspect,
    config.EXTENDED_MARGIN,
  );

  if (!indexExt && !middleExt && !ringExt && !pinkyExt) {
    return "fist";
  }

  if (indexExt && !middleExt && !ringExt && !pinkyExt) {
    return "point";
  }

  const extendedCount =
    (indexExt ? 1 : 0) +
    (middleExt ? 1 : 0) +
    (ringExt ? 1 : 0) +
    (pinkyExt ? 1 : 0);

  if (extendedCount >= 3) {
    return "open";
  }

  return "none";
}
