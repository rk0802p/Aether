import { describe, expect, it } from "vitest";
import { createSfxRateLimiter } from "../../src/audio/sfx";
import { applyAimAssist } from "../../src/input/aimAssist";
import { computeLookahead } from "../../src/input/lookahead";
import {
  evaluateQualityTier,
  MAX_QUALITY_DELTA_MS,
  shouldSampleQualityDelta,
} from "../../src/lib/adaptiveQuality";

describe("Feel layer", () => {
  it("applies monotonic aim-assist pull and sticky exit hysteresis", () => {
    const targets = [{ id: "swatch-1", xPx: 500, yPx: 300, radiusPx: 40 }];

    // Inside attraction radius (80px): pulls toward 500
    const near = applyAimAssist(460, 300, targets, null, true);
    expect(near.hoveredId).toBe("swatch-1");
    expect(near.xPx).toBeGreaterThan(460);
    expect(near.xPx).toBeLessThan(500);

    // Sticky hover: at 95px (> 80px, < 80 * 1.3 = 104px), stays hovered if previously hovered
    const sticky = applyAimAssist(405, 300, targets, "swatch-1", true);
    expect(sticky.hoveredId).toBe("swatch-1");

    // Not previously hovered at 95px -> not hovered
    const fresh = applyAimAssist(405, 300, targets, null, true);
    expect(fresh.hoveredId).toBeNull();
  });

  it("computes clamped lookahead without mutating the filtered select point on velocity spikes", () => {
    const filtered: [number, number] = [0.2, -0.3];
    const predicted = computeLookahead(filtered[0], filtered[1], 50, -50, 30, true);
    // Visual prediction shifts with velocity (clamped to MAX_LOOKAHEAD_OFFSET_NDC = 0.08)
    expect(predicted[0]).toBeCloseTo(filtered[0] + 0.08);
    expect(predicted[1]).toBeCloseTo(filtered[1] - 0.08);
    // Filtered hit-test/select point remains untouched
    expect(filtered).toEqual([0.2, -0.3]);
  });

  it("rate-limits rapid identical SFX calls", () => {
    const limiter = createSfxRateLimiter();
    expect(limiter.canPlay("hover", 0)).toBe(true);
    expect(limiter.canPlay("hover", 40)).toBe(false);
    expect(limiter.canPlay("hover", 150)).toBe(true);
  });

  it("steps quality tier down on low FPS and up on 60 Hz displays with cooldown", () => {
    const down = evaluateQualityTier("high", 25, 5000, 0); // 40 FPS
    expect(down).toEqual({ tier: "medium", changed: true });

    // Inside cooldown -> no change
    const cooldown = evaluateQualityTier("medium", 25, 6000, 5000);
    expect(cooldown).toEqual({ tier: "medium", changed: false });

    // 60 Hz display (~16.67 ms / 60 FPS) after cooldown -> step up
    const up = evaluateQualityTier("medium", 16.67, 9000, 5000);
    expect(up).toEqual({ tier: "high", changed: true });

    // Periodic upgrade probe when hovering near 50-54 FPS
    const noProbeYet = evaluateQualityTier("low", 19.2, 9000, 5000);
    expect(noProbeYet).toEqual({ tier: "low", changed: false });

    const probe = evaluateQualityTier("low", 19.2, 21000, 5000);
    expect(probe).toEqual({ tier: "medium", changed: true });
  });

  it("ignores idle gaps > MAX_QUALITY_DELTA_MS so demand frameloop pauses never downgrade", () => {
    expect(shouldSampleQualityDelta(16.67, true)).toBe(true);
    expect(shouldSampleQualityDelta(MAX_QUALITY_DELTA_MS, true)).toBe(true);
    expect(shouldSampleQualityDelta(MAX_QUALITY_DELTA_MS + 1, true)).toBe(false);
    expect(shouldSampleQualityDelta(5000, true)).toBe(false);
    expect(shouldSampleQualityDelta(16.67, false)).toBe(false);
    expect(shouldSampleQualityDelta(0, true)).toBe(false);
  });
});
