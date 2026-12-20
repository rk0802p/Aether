export type GestureLabel = "none" | "point" | "pinch" | "fist" | "open";

export type LandmarkTuple = [number, number, number];

export type HandFrameData = {
  handedness: "Left" | "Right";
  landmarks: LandmarkTuple[];
  gesture: GestureLabel;
};

export type HandStore = {
  cursorNdc: [number, number];
  cursorVelNdc: [number, number];
  isPinching: boolean;
  isGrabbing: boolean;
  isHovering: boolean;
  dwellProgress: number;
  clutchEngaged: boolean;
  clutchProgress: number;
  ghostActive: boolean;
  ghostLandmarks: Float32Array;
  scaleFactor: number;
  rotateRad: number;
  lightPos: [number, number, number];
  hands: HandFrameData[];
  lastFrameMs: number;
  inferenceMs: number;
  latencyMs: number;
  latencySource: "rvfc" | "est";
  renderedFrames: number;
  rawHandedness: "Left" | "Right" | "--";
  correctedHandedness: "Left" | "Right" | "--";
  pinchRatio2d: number;
  pinchRatio3d: number | null;
};

/**
 * Mutable per-frame store read by the 60 Hz render/overlay loop.
 * Never store this in React state or call React setters on frame updates.
 */
export const handStore: HandStore = {
  cursorNdc: [0, 0],
  cursorVelNdc: [0, 0],
  isPinching: false,
  isGrabbing: false,
  isHovering: false,
  dwellProgress: 0,
  clutchEngaged: false,
  clutchProgress: 0,
  ghostActive: false,
  ghostLandmarks: new Float32Array(63),
  scaleFactor: 1,
  rotateRad: 0,
  lightPos: [3, 4, 4],
  hands: [],
  lastFrameMs: 0,
  inferenceMs: 0,
  latencyMs: 0,
  latencySource: "est",
  renderedFrames: 0,
  rawHandedness: "--",
  correctedHandedness: "--",
  pinchRatio2d: 0,
  pinchRatio3d: null,
};
