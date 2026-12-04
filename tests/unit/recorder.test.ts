import { describe, expect, it } from "vitest";
import { pickSupportedMimeType } from "../../src/recorder/clipRecorder";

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
});
