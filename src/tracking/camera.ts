import { log } from "../lib/log";
import type { TrackingStatus } from "./types";

export type CameraSession = {
  stream: MediaStream;
  stop: () => void;
};

export type CameraResult =
  | { ok: true; session: CameraSession }
  | { ok: false; status: Extract<TrackingStatus, "denied" | "unavailable">; reason: string };

const VIDEO_CONSTRAINTS: MediaTrackConstraints = {
  width: { ideal: 640 },
  height: { ideal: 480 },
  frameRate: { ideal: 30 },
  facingMode: "user",
};

function classifyCameraError(error: unknown): Extract<TrackingStatus, "denied" | "unavailable"> {
  if (error instanceof DOMException) {
    if (error.name === "NotAllowedError" || error.name === "PermissionDeniedError") {
      return "denied";
    }
  }
  return "unavailable";
}

/**
 * Requests webcam access at 640x480@30, binds the stream to the video element,
 * and returns a cleanup handle that stops all MediaStreamTracks on teardown.
 */
export async function startCamera(
  video: HTMLVideoElement,
  onLost?: () => void,
): Promise<CameraResult> {
  if (!("mediaDevices" in navigator) || typeof navigator.mediaDevices.getUserMedia !== "function") {
    return {
      ok: false,
      status: "unavailable",
      reason: "Camera API (getUserMedia) is not available in this browser.",
    };
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: VIDEO_CONSTRAINTS,
      audio: false,
    });

    video.srcObject = stream;
    video.playsInline = true;
    video.muted = true;
    await video.play();

    const tracks = stream.getTracks();
    const handleTrackEnded = (): void => {
      log.warn("Camera track ended unexpectedly");
      onLost?.();
    };

    for (const track of tracks) {
      track.addEventListener("ended", handleTrackEnded);
    }

    const stop = (): void => {
      for (const track of tracks) {
        track.removeEventListener("ended", handleTrackEnded);
        track.stop();
      }
      if (video.srcObject === stream) {
        video.srcObject = null;
      }
    };

    return { ok: true, session: { stream, stop } };
  } catch (error) {
    const status = classifyCameraError(error);
    const reason = error instanceof Error ? error.message : "Unable to access camera";
    log.warn("Camera start failed", status, reason);
    return { ok: false, status, reason };
  }
}
