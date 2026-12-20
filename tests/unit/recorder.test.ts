import { describe, expect, it, vi } from "vitest";
import {
  createClipLifecycle,
  pickSupportedMimeType,
} from "../../src/recorder/clipRecorder";

describe("clipRecorder", () => {
  it("picks the first supported mime type in priority order", () => {
    const mime = pickSupportedMimeType(
      (m) => m === "video/webm;codecs=vp8" || m === "video/mp4",
    );
    expect(mime).toBe("video/webm;codecs=vp8");
  });

  it("returns null when MediaRecorder supports no candidate mime types", () => {
    expect(pickSupportedMimeType(() => false)).toBeNull();
  });

  it("re-recording revokes the previous URL without stopping the new recorder", () => {
    const revoke = vi.fn();
    const stop1 = vi.fn();
    const stop2 = vi.fn();
    const lifecycle = createClipLifecycle(revoke);

    const finishers: Array<(url: string) => void> = [];
    expect(
      lifecycle.start((onComplete) => {
        finishers.push(onComplete);
        return { stop: stop1 };
      }),
    ).toBe(true);
    finishers[0]?.("blob:clip-1");
    expect(lifecycle.getUrl()).toBe("blob:clip-1");
    expect(lifecycle.isRecording()).toBe(false);

    // Starting clip 2 revokes blob:clip-1 and leaves recorder 2 running
    expect(
      lifecycle.start(() => ({ stop: stop2 })),
    ).toBe(true);
    expect(revoke).toHaveBeenCalledWith("blob:clip-1");
    expect(revoke).toHaveBeenCalledTimes(1);
    expect(stop2).not.toHaveBeenCalled();
    expect(lifecycle.isRecording()).toBe(true);

    // Stopping finishes recorder 2 once; dispose cleans up
    lifecycle.dispose();
    expect(stop2).toHaveBeenCalledTimes(1);
  });
});
