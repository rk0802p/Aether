import { describe, expect, it } from "vitest";
import { mapHandedness } from "../../src/tracking/handedness";

describe("mapHandedness", () => {
  it("flips MediaPipe labels when input video is un-mirrored", () => {
    expect(mapHandedness("Left", false)).toBe("Right");
    expect(mapHandedness("Right", false)).toBe("Left");
  });

  it("preserves MediaPipe labels when input video is already mirrored", () => {
    expect(mapHandedness("Left", true)).toBe("Left");
    expect(mapHandedness("Right", true)).toBe("Right");
  });
});
