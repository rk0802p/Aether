const CANDIDATE_MIME_TYPES = [
  "video/webm;codecs=vp9",
  "video/webm;codecs=vp8",
  "video/webm",
  "video/mp4",
] as const;

export const MAX_CLIP_DURATION_MS = 10_000;

/**
 * Selects the best supported MediaRecorder mime type, or null if unsupported.
 */
export function pickSupportedMimeType(
  isSupported: (mime: string) => boolean = (m) =>
    typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m),
): string | null {
  for (const mime of CANDIDATE_MIME_TYPES) {
    if (isSupported(mime)) {
      return mime;
    }
  }
  return null;
}

export type ClipRecorderHandle = {
  stop: () => void;
};

export type ClipLifecycle = {
  start: (factory: (onComplete: (url: string) => void) => ClipRecorderHandle | null) => boolean;
  stop: () => void;
  clearUrl: () => void;
  dispose: () => void;
  getUrl: () => string | null;
  isRecording: () => boolean;
};

/**
 * Pure lifecycle controller for clip re-recording: revoking a previous clip URL
 * never stops a newly started recorder, and disposing stops any active recorder
 * and revokes the current URL once.
 */
export function createClipLifecycle(revokeUrl: (url: string) => void): ClipLifecycle {
  let activeRecorder: ClipRecorderHandle | null = null;
  let currentUrl: string | null = null;

  const revokeCurrent = (): void => {
    if (currentUrl !== null) {
      const old = currentUrl;
      currentUrl = null;
      revokeUrl(old);
    }
  };

  const start = (
    factory: (onComplete: (url: string) => void) => ClipRecorderHandle | null,
  ): boolean => {
    // Stop any previous recorder first, then revoke the previous preview URL
    // BEFORE assigning the new recorder so URL cleanup cannot stop the new one.
    if (activeRecorder) {
      const prev = activeRecorder;
      activeRecorder = null;
      prev.stop();
    }
    revokeCurrent();

    const handle = factory((url) => {
      activeRecorder = null;
      revokeCurrent();
      currentUrl = url;
    });
    activeRecorder = handle;
    return handle !== null;
  };

  const stop = (): void => {
    if (activeRecorder) {
      const prev = activeRecorder;
      activeRecorder = null;
      prev.stop();
    }
  };

  const clearUrl = (): void => {
    revokeCurrent();
  };

  const dispose = (): void => {
    stop();
    revokeCurrent();
  };

  return {
    start,
    stop,
    clearUrl,
    dispose,
    getUrl: () => currentUrl,
    isRecording: () => activeRecorder !== null,
  };
}

/**
 * Composites the WebGL canvas, optional webcam video inset, and gesture label
 * onto a 2D canvas at 30 fps and records up to 10 seconds via MediaRecorder.
 */
export function startClipRecording(
  webglCanvas: HTMLCanvasElement,
  video: HTMLVideoElement | null,
  getLabel: () => string,
  onComplete: (blobUrl: string) => void,
  onError: (reason: string) => void,
  maxDurationMs: number = MAX_CLIP_DURATION_MS,
): ClipRecorderHandle | null {
  const mimeType = pickSupportedMimeType();
  if (!mimeType) {
    onError("MediaRecorder is not supported in this browser.");
    return null;
  }

  const outCanvas = document.createElement("canvas");
  outCanvas.width = Math.min(webglCanvas.width || 1280, 1280);
  outCanvas.height = Math.min(webglCanvas.height || 720, 720);
  const ctx = outCanvas.getContext("2d");
  if (!ctx) {
    onError("Unable to create 2D compositor context.");
    return null;
  }

  const stream = outCanvas.captureStream(30);
  const recorder = new MediaRecorder(stream, { mimeType });
  const chunks: BlobPart[] = [];

  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  recorder.onstop = () => {
    const blob = new Blob(chunks, { type: mimeType });
    onComplete(URL.createObjectURL(blob));
  };

  let stopped = false;
  let rafId = 0;

  const drawFrame = (): void => {
    if (stopped) return;
    ctx.drawImage(webglCanvas, 0, 0, outCanvas.width, outCanvas.height);

    if (video && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      const pipW = 192;
      const pipH = 144;
      const pad = 20;
      ctx.save();
      ctx.translate(pad + pipW, outCanvas.height - pipH - pad);
      ctx.scale(-1, 1);
      ctx.drawImage(video, 0, 0, pipW, pipH);
      ctx.restore();
    }

    const label = getLabel();
    if (label) {
      ctx.fillStyle = "rgba(15, 23, 42, 0.75)";
      ctx.fillRect(20, 20, 140, 28);
      ctx.fillStyle = "#67e8f9";
      ctx.font = "13px monospace";
      ctx.fillText(label, 30, 39);
    }

    rafId = requestAnimationFrame(drawFrame);
  };

  recorder.start(250);
  rafId = requestAnimationFrame(drawFrame);

  const stop = (): void => {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(rafId);
    window.clearTimeout(maxTimer);
    if (recorder.state !== "inactive") {
      recorder.stop();
    }
    for (const track of stream.getTracks()) {
      track.stop();
    }
  };

  const maxTimer = window.setTimeout(stop, maxDurationMs);

  return { stop };
}

/**
 * Captures a PNG screenshot from the WebGL canvas and triggers download.
 * When `caption` is provided, composites a subtle client-side branded caption bar.
 */
export function downloadCanvasScreenshot(
  canvas: HTMLCanvasElement,
  caption?: string,
): void {
  let source: HTMLCanvasElement = canvas;
  if (caption && canvas.width > 0 && canvas.height > 0) {
    const out = document.createElement("canvas");
    const barH = Math.max(36, Math.round(canvas.height * 0.06));
    out.width = canvas.width;
    out.height = canvas.height + barH;
    const ctx = out.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#0B0D18";
      ctx.fillRect(0, 0, out.width, out.height);
      ctx.drawImage(canvas, 0, 0);
      ctx.fillStyle = "#F4C99E";
      ctx.font = `600 ${String(Math.max(12, Math.round(barH * 0.36)))}px system-ui, sans-serif`;
      ctx.textBaseline = "middle";
      ctx.fillText(caption, 18, canvas.height + barH / 2);
      source = out;
    }
  }
  source.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `aether_snapshot_${String(Date.now())}.png`;
    a.click();
    window.setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 0);
  }, "image/png");
}
