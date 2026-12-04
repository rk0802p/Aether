import type { Landmark } from "../tracking/types";
import { GESTURE_CONFIG } from "./config";

export const FINGER_JOINTS = {
  index: [8, 6],
  middle: [12, 10],
  ring: [16, 14],
  pinky: [20, 18],
} as const;

const MIN_HAND_SIZE = 1e-4;

/**
 * Computes aspect-ratio-corrected 2D Euclidean distance between two normalized landmarks.
 * @param a First landmark (normalized 0..1).
 * @param b Second landmark (normalized 0..1).
 * @param aspect Video width / height ratio (default 4/3).
 */
export function dist2(a: Landmark, b: Landmark, aspect = 4 / 3): number {
  const dx = (a.x - b.x) * aspect;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

/**
 * Computes hand size as the 2D distance from wrist (0) to middle-finger MCP (9).
 * Used to normalize gesture distances across camera distances.
 */
export function handSize(landmarks: readonly Landmark[], aspect = 4 / 3): number {
  const wrist = landmarks[0];
  const middleMcp = landmarks[9];
  if (!wrist || !middleMcp) return MIN_HAND_SIZE;
  return Math.max(dist2(wrist, middleMcp, aspect), MIN_HAND_SIZE);
}

/**
 * Computes thumb tip (4) to index tip (8) distance normalized by hand size.
 */
export function pinchRatio(landmarks: readonly Landmark[], aspect = 4 / 3): number {
  const thumbTip = landmarks[4];
  const indexTip = landmarks[8];
  if (!thumbTip || !indexTip) return Number.POSITIVE_INFINITY;
  return dist2(thumbTip, indexTip, aspect) / handSize(landmarks, aspect);
}

/**
 * Returns true if the finger's tip is farther from the wrist than its PIP joint
 * by at least `margin` (default `GESTURE_CONFIG.EXTENDED_MARGIN`).
 */
export function isFingerExtended(
  landmarks: readonly Landmark[],
  tipIndex: number,
  pipIndex: number,
  aspect = 4 / 3,
  margin: number = GESTURE_CONFIG.EXTENDED_MARGIN,
): boolean {
  const wrist = landmarks[0];
  const tip = landmarks[tipIndex];
  const pip = landmarks[pipIndex];
  if (!wrist || !tip || !pip) return false;
  return dist2(tip, wrist, aspect) > dist2(pip, wrist, aspect) * margin;
}

/**
 * Computes the 2D palm center (average of wrist 0 and middle MCP 9) in normalized [0..1] coords.
 */
export function palmCenter(
  landmarks: readonly Landmark[],
  out: [number, number] = [0, 0],
): [number, number] {
  const wrist = landmarks[0];
  const middleMcp = landmarks[9];
  if (!wrist || !middleMcp) {
    out[0] = 0.5;
    out[1] = 0.5;
    return out;
  }
  out[0] = (wrist.x + middleMcp.x) * 0.5;
  out[1] = (wrist.y + middleMcp.y) * 0.5;
  return out;
}
