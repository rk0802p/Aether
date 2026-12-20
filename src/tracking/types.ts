import type { TrackingStatus } from "../store/uiStore";

export type Landmark = {
  x: number;
  y: number;
  z: number;
};

export type Handedness = "Left" | "Right";

export type TrackedHand = {
  landmarks: Landmark[];
  worldLandmarks?: Landmark[];
  handedness: Handedness;
};

export type HandFrame = {
  timestampMs: number;
  inferenceMs: number;
  videoWidth: number;
  videoHeight: number;
  hands: TrackedHand[];
  captureTimeMs?: number;
  expectedDisplayTimeMs?: number;
};

export type { TrackingStatus };
