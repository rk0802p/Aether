export type GestureLabel = "none" | "point" | "pinch" | "fist" | "open";

export type LandmarkTuple = [number, number, number];

export type HandFrameData = {
  handedness: "Left" | "Right";
  landmarks: LandmarkTuple[];
  gesture: GestureLabel;
};

export type HandStore = {
  cursorNdc: [number, number];
  isPinching: boolean;
  isGrabbing: boolean;
  scaleFactor: number;
  rotateRad: number;
  hands: HandFrameData[];
  lastFrameMs: number;
  inferenceMs: number;
  latencyMs: number;
};

/**
 * Mutable per-frame store read by the 60 Hz render/overlay loop.
 * Never store this in React state or call React setters on frame updates.
 */
export const handStore: HandStore = {
  cursorNdc: [0, 0],
  isPinching: false,
  isGrabbing: false,
  scaleFactor: 1,
  rotateRad: 0,
  hands: [],
  lastFrameMs: 0,
  inferenceMs: 0,
  latencyMs: 0,
};
