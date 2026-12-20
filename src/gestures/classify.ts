import type { GestureLabel } from "../store/handStore";
import type { Landmark } from "../tracking/types";
import { GESTURE_CONFIG, type GestureConfig } from "./config";
import {
  FINGER_JOINTS,
  isFingerExtended,
  isFingerExtended3,
  pinchRatio,
  pinchRatio3,
} from "./geometry";

/**
 * Classifies a single hand's 21 landmarks into a raw gesture candidate.
 * Uses priority order (pinch > fist > point > open > none) and hysteresis on pinch.
 * Prefers metric 3D `worldLandmarks` when available, falling back to 2D.
 */
export function classifyHand(
  landmarks: readonly Landmark[],
  currentGesture: GestureLabel,
  aspect = 4 / 3,
  config: Pick<
    GestureConfig,
    "PINCH_ENTER" | "PINCH_EXIT" | "EXTENDED_MARGIN"
  > = GESTURE_CONFIG,
  worldLandmarks?: readonly Landmark[],
): GestureLabel {
  if (landmarks.length < 21) return "none";

  const use3D = worldLandmarks !== undefined && worldLandmarks.length >= 21;
  const ratio = use3D ? pinchRatio3(worldLandmarks) : pinchRatio(landmarks, aspect);

  const pinchThreshold =
    currentGesture === "pinch" ? config.PINCH_EXIT : config.PINCH_ENTER;
  if (ratio < pinchThreshold) {
    return "pinch";
  }

  const checkExt = (tipIdx: number, pipIdx: number): boolean =>
    use3D
      ? isFingerExtended3(worldLandmarks, tipIdx, pipIdx, config.EXTENDED_MARGIN)
      : isFingerExtended(landmarks, tipIdx, pipIdx, aspect, config.EXTENDED_MARGIN);

  const indexExt = checkExt(FINGER_JOINTS.index[0], FINGER_JOINTS.index[1]);
  const middleExt = checkExt(FINGER_JOINTS.middle[0], FINGER_JOINTS.middle[1]);
  const ringExt = checkExt(FINGER_JOINTS.ring[0], FINGER_JOINTS.ring[1]);
  const pinkyExt = checkExt(FINGER_JOINTS.pinky[0], FINGER_JOINTS.pinky[1]);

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
