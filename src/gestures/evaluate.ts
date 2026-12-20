import type { GestureLabel } from "../store/handStore";
import type { HandFrame } from "../tracking/types";
import { createGestureEngine } from "./index";

export type EvalFrame = {
  t: number;
  videoWidth: number;
  videoHeight: number;
  label?: GestureLabel;
  hands: Array<{
    handedness: "Left" | "Right";
    landmarks: number[][];
    worldLandmarks?: number[][];
  }>;
};

export type EvalSuite = {
  name: string;
  expected: GestureLabel;
  frames: EvalFrame[];
};

export type GestureMetrics = {
  precision: number;
  recall: number;
  tp: number;
  fp: number;
  fn: number;
};

export type EvaluationReport = {
  mode: "2d" | "3d";
  matrix: Record<GestureLabel, Record<GestureLabel, number>>;
  perGesture: Record<GestureLabel, GestureMetrics>;
  swipeFalsePositives: number;
  pinchFalsePositives: number;
  avgMsPerFrame: number;
  totalFrames: number;
  accuracyPct: number;
  has3dData: boolean;
};

export const EVAL_LABELS: readonly GestureLabel[] = [
  "point",
  "pinch",
  "fist",
  "open",
  "none",
];

/**
 * Replays gesture suites through `createGestureEngine()` and computes confusion matrix,
 * per-gesture precision/recall, swipe false triggers, and accidental pinch false triggers
 * for either the 2D landmark path or the 3D world-landmark path.
 */
export function evaluateGestureSuites(
  suites: readonly EvalSuite[],
  mode: "2d" | "3d" = "2d",
): EvaluationReport {
  const matrix = {} as Record<GestureLabel, Record<GestureLabel, number>>;
  for (const exp of EVAL_LABELS) {
    matrix[exp] = { point: 0, pinch: 0, fist: 0, open: 0, none: 0 };
  }

  let totalFrames = 0;
  let correctFrames = 0;
  let swipeFalsePositives = 0;
  let pinchFalsePositives = 0;
  let totalEngineMs = 0;
  let has3dData = false;

  for (const suite of suites) {
    const engine = createGestureEngine();
    for (let i = 0; i < suite.frames.length; i++) {
      const raw = suite.frames[i];
      if (!raw) continue;
      const expectedLabel = raw.label ?? suite.expected;
      const frame: HandFrame = {
        timestampMs: raw.t,
        inferenceMs: 0,
        videoWidth: raw.videoWidth,
        videoHeight: raw.videoHeight,
        hands: raw.hands.map((h) => {
          const landmarks = h.landmarks.map(([x = 0, y = 0, z = 0]) => ({ x, y, z }));
          if (mode === "3d" && h.worldLandmarks && h.worldLandmarks.length >= 21) {
            has3dData = true;
            return {
              handedness: h.handedness,
              landmarks,
              worldLandmarks: h.worldLandmarks.map(([x = 0, y = 0, z = 0]) => ({ x, y, z })),
            };
          }
          return { handedness: h.handedness, landmarks };
        }),
      };

      const t0 = performance.now();
      const state = engine.processFrame(frame, (e) => {
        if (e.type === "room-change" && expectedLabel !== "open") {
          swipeFalsePositives += 1;
        }
        if (e.type === "grab-start" && expectedLabel !== "pinch") {
          pinchFalsePositives += 1;
        }
      });
      totalEngineMs += performance.now() - t0;

      // Skip initial MIN_FRAMES_ENTER warmup (first 2 frames)
      if (i >= 2) {
        totalFrames += 1;
        matrix[expectedLabel][state.primaryGesture] += 1;
        if (state.primaryGesture === expectedLabel) {
          correctFrames += 1;
        }
      }
    }
  }

  const perGesture = {} as Record<GestureLabel, GestureMetrics>;
  for (const label of EVAL_LABELS) {
    const tp = matrix[label][label];
    let fp = 0;
    let fn = 0;
    for (const other of EVAL_LABELS) {
      if (other === label) continue;
      fp += matrix[other][label];
      fn += matrix[label][other];
    }
    perGesture[label] = {
      tp,
      fp,
      fn,
      precision: tp + fp > 0 ? tp / (tp + fp) : 0,
      recall: tp + fn > 0 ? tp / (tp + fn) : 0,
    };
  }

  return {
    mode,
    matrix,
    perGesture,
    swipeFalsePositives,
    pinchFalsePositives,
    avgMsPerFrame: totalFrames > 0 ? totalEngineMs / totalFrames : 0,
    totalFrames,
    accuracyPct: totalFrames > 0 ? (correctFrames / totalFrames) * 100 : 0,
    has3dData,
  };
}
