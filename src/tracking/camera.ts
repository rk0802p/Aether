import { log } from "../lib/log";
import type { TrackingStatus } from "./types";

export type CameraDevice = {
  deviceId: string;
  label: string;
};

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

export async function listCameraDevices(): Promise<CameraDevice[]> {
  if (
    typeof navigator === "undefined" ||
    !("mediaDevices" in navigator) ||
    typeof navigator.mediaDevices.enumerateDevices !== "function"
  ) {
    return [];
  }
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    let count = 0;
    return devices
      .filter((d) => d.kind === "videoinput")
      .map((d) => {
        count += 1;
        return {
          deviceId: d.deviceId,
          label: d.label || `Camera ${String(count)}`,
        };
      });
  } catch {
    return [];
  }
}

export function subscribeCameraDeviceChange(onChange: () => void): () => void {
  if (
    typeof navigator === "undefined" ||
    !("mediaDevices" in navigator) ||
    typeof navigator.mediaDevices.addEventListener !== "function"
  ) {
    return () => {};
  }
  navigator.mediaDevices.addEventListener("devicechange", onChange);
  return () => {
    navigator.mediaDevices.removeEventListener("devicechange", onChange);
  };
}

/**
 * Requests webcam access at 640x480@30 (optionally targeting a specific deviceId),
 * binds the stream to the video element, and returns a cleanup handle.
 */
export async function startCamera(
  video: HTMLVideoElement,
  onLost?: () => void,
  deviceId?: string | null,
): Promise<CameraResult> {
  if (!("mediaDevices" in navigator) || typeof navigator.mediaDevices.getUserMedia !== "function") {
    return {
      ok: false,
      status: "unavailable",
      reason: "Camera API (getUserMedia) is not available in this browser.",
    };
  }

  try {
    const constraints: MediaTrackConstraints = deviceId
      ? {
          width: VIDEO_CONSTRAINTS.width,
          height: VIDEO_CONSTRAINTS.height,
          frameRate: VIDEO_CONSTRAINTS.frameRate,
          deviceId: { ideal: deviceId },
        }
      : VIDEO_CONSTRAINTS;

    const stream = await navigator.mediaDevices.getUserMedia({
      video: constraints,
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
