import type { HandLandmarker } from "@mediapipe/tasks-vision";
import { log } from "../lib/log";

/**
 * Dynamically loads MediaPipe Tasks Vision and creates a HandLandmarker configured
 * for VIDEO mode using self-hosted WASM and model assets, falling back to CPU
 * if GPU delegate initialization fails (e.g. headless CI environments).
 */
export async function createHandLandmarker(): Promise<HandLandmarker> {
  const { FilesetResolver, HandLandmarker: Landmarker } = await import(
    "@mediapipe/tasks-vision"
  );
  const fileset = await FilesetResolver.forVisionTasks("/wasm");

  const assetVer = typeof __ASSET_VERSION__ !== "undefined" ? __ASSET_VERSION__ : "dev";
  const modelAssetPath = `/models/hand_landmarker.task?v=${assetVer}`;

  const base = {
    runningMode: "VIDEO" as const,
    numHands: 2,
    minHandDetectionConfidence: 0.5,
    minHandPresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  };

  try {
    return await Landmarker.createFromOptions(fileset, {
      ...base,
      baseOptions: {
        modelAssetPath,
        delegate: "GPU",
      },
    });
  } catch (error) {
    log.warn("GPU HandLandmarker init failed, falling back to CPU", error);
    return Landmarker.createFromOptions(fileset, {
      ...base,
      baseOptions: {
        modelAssetPath,
        delegate: "CPU",
      },
    });
  }
}
