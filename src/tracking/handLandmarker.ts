import type { HandLandmarker } from "@mediapipe/tasks-vision";

/**
 * Dynamically loads MediaPipe Tasks Vision and creates a GPU-accelerated
 * HandLandmarker configured for VIDEO mode using self-hosted WASM and model assets.
 */
export async function createHandLandmarker(): Promise<HandLandmarker> {
  const { FilesetResolver, HandLandmarker: Landmarker } = await import(
    "@mediapipe/tasks-vision"
  );
  const fileset = await FilesetResolver.forVisionTasks("/wasm");
  return Landmarker.createFromOptions(fileset, {
    baseOptions: {
      modelAssetPath: "/models/hand_landmarker.task",
      delegate: "GPU",
    },
    runningMode: "VIDEO",
    numHands: 2,
    minHandDetectionConfidence: 0.5,
    minHandPresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });
}
