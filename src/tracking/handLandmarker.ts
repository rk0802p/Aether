import { FilesetResolver, HandLandmarker } from "@mediapipe/tasks-vision";

/**
 * Creates a GPU-accelerated MediaPipe HandLandmarker configured for VIDEO mode
 * using self-hosted WASM and model assets in /wasm and /models.
 */
export async function createHandLandmarker(): Promise<HandLandmarker> {
  const fileset = await FilesetResolver.forVisionTasks("/wasm");
  return HandLandmarker.createFromOptions(fileset, {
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
