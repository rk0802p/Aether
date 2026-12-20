import { describe, expect, it } from "vitest";
import { scoreImageQuality } from "../../src/tracking/quality";
import {
  computeSlowFrameCooldownMs,
  getTargetInferenceIntervalMs,
  shouldProcessVideoFrame,
} from "../../src/tracking/trackingLoop";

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
  it("steps inference rate from 30 Hz down to 20 Hz and 15 Hz based on inference time only", () => {
    expect(getTargetInferenceIntervalMs(8)).toBeCloseTo(1000 / 30);
    expect(getTargetInferenceIntervalMs(22)).toBeCloseTo(1000 / 20);
    expect(getTargetInferenceIntervalMs(32)).toBeCloseTo(1000 / 15);
  });
});

describe("computeSlowFrameCooldownMs", () => {
  it("returns 0 when inference finishes within the target budget", () => {
    expect(computeSlowFrameCooldownMs(20, 33.3)).toBe(0);
    expect(computeSlowFrameCooldownMs(66.7, 66.7)).toBe(0);
  });

  it("yields a bounded cooldown when inference exceeds the target budget", () => {
    expect(computeSlowFrameCooldownMs(80, 66.7)).toBe(20);
    expect(computeSlowFrameCooldownMs(70, 66.7)).toBe(17.5);
    expect(computeSlowFrameCooldownMs(400, 66.7)).toBe(50);
  });
});

describe("shouldProcessVideoFrame", () => {
  it("accepts jittered ~33.3ms frame arrivals using 0.85 tolerance", () => {
    const targetInterval = 1000 / 30;
    // Slight jitter: arrives at 29ms (< 33.3ms but >= 0.85 * 33.3ms = 28.33ms)
    expect(
      shouldProcessVideoFrame({
        useRVFC: true,
        currentVideoTime: 0.033,
        lastVideoTime: 0,
        nowMs: 1029,
        lastInferenceMs: 1000,
        targetIntervalMs: targetInterval,
      }),
    ).toBe(true);

    // Too early: arrives at 20ms (< 28.33ms)
    expect(
      shouldProcessVideoFrame({
        useRVFC: true,
        currentVideoTime: 0.033,
        lastVideoTime: 0,
        nowMs: 1020,
        lastInferenceMs: 1000,
        targetIntervalMs: targetInterval,
      }),
    ).toBe(false);
  });

  it("skips duplicate video frames when not using rVFC", () => {
    expect(
      shouldProcessVideoFrame({
        useRVFC: false,
        currentVideoTime: 1.5,
        lastVideoTime: 1.5,
        nowMs: 2000,
        lastInferenceMs: 1000,
        targetIntervalMs: 1000 / 30,
      }),
    ).toBe(false);
  });

  it("processes a simulated jittered 30fps stream without dropping every other frame", () => {
    const targetInterval = 1000 / 30;
    const arrivals = [0, 31, 63, 99, 130, 165, 196, 232, 264, 298];
    let lastInf = -Infinity;
    let processed = 0;
    for (let i = 0; i < arrivals.length; i++) {
      const t = arrivals[i] ?? 0;
      if (
        shouldProcessVideoFrame({
          useRVFC: true,
          currentVideoTime: t / 1000,
          lastVideoTime: -1,
          nowMs: t,
          lastInferenceMs: lastInf,
          targetIntervalMs: targetInterval,
        })
      ) {
        processed += 1;
        lastInf = t;
      }
    }
    expect(processed).toBe(arrivals.length);
  });
});
