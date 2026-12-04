import { describe, expect, it } from "vitest";
import { scoreImageQuality } from "../../src/tracking/quality";
import { getTargetInferenceIntervalMs } from "../../src/tracking/trackingLoop";

describe("scoreImageQuality", () => {
  it("flags dark frames as poor with a lighting hint", () => {
    const res = scoreImageQuality(40, 35, true);
    expect(res.level).toBe("poor");
    expect(res.hint).toMatch(/Too dark/i);
  });

  it("flags washed-out frames as poor", () => {
    const res = scoreImageQuality(230, 35, true);
    expect(res.level).toBe("poor");
    expect(res.hint).toMatch(/Too bright/i);
  });

  it("flags low-contrast frames as fair", () => {
    const res = scoreImageQuality(128, 12, true);
    expect(res.level).toBe("fair");
    expect(res.hint).toMatch(/Low contrast/i);
  });

  it("returns fair with no hint when lighting is good but no hand is present", () => {
    const res = scoreImageQuality(128, 45, false);
    expect(res.level).toBe("fair");
    expect(res.hint).toBeNull();
  });

  it("returns good when lighting and contrast are healthy with a hand", () => {
    const res = scoreImageQuality(130, 48, true);
    expect(res.level).toBe("good");
    expect(res.hint).toBeNull();
  });
});

describe("getTargetInferenceIntervalMs", () => {
  it("steps inference rate from 30 Hz down to 20 Hz and 15 Hz under load", () => {
    expect(getTargetInferenceIntervalMs("high", 8)).toBeCloseTo(1000 / 30);
    expect(getTargetInferenceIntervalMs("medium", 8)).toBeCloseTo(1000 / 20);
    expect(getTargetInferenceIntervalMs("high", 22)).toBeCloseTo(1000 / 20);
    expect(getTargetInferenceIntervalMs("low", 8)).toBeCloseTo(1000 / 15);
    expect(getTargetInferenceIntervalMs("high", 32)).toBeCloseTo(1000 / 15);
  });
});
