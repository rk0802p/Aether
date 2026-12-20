import { describe, expect, it } from "vitest";
import { createDepthPushDetector } from "../../src/gestures/depthPush";

describe("createDepthPushDetector", () => {
  it("triggers select on sustained rapid open-palm hand-size growth", () => {
    const detector = createDepthPushDetector();
    // Baseline hand size 0.16
    expect(detector.update(true, 0.16, 0)).toBe(false);
    // Rapid forward push: +0.025 in 40ms (~3.9x/s growth rate)
    expect(detector.update(true, 0.185, 40)).toBe(false);
    expect(detector.update(true, 0.215, 80)).toBe(true);
  });

  it("ignores stationary jitter and slow drift", () => {
    const detector = createDepthPushDetector();
    const sizes = [0.16, 0.162, 0.161, 0.164, 0.165, 0.166];
    for (let i = 0; i < sizes.length; i++) {
      expect(detector.update(true, sizes[i] ?? 0.16, i * 33)).toBe(false);
    }
  });

  it("enforces cooldown after firing and resets when inactive", () => {
    const detector = createDepthPushDetector();
    expect(detector.update(true, 0.16, 0)).toBe(false);
    expect(detector.update(true, 0.19, 40)).toBe(false);
    expect(detector.update(true, 0.22, 80)).toBe(true);

    // Within 700ms cooldown -> must not re-fire
    expect(detector.update(true, 0.26, 120)).toBe(false);
    expect(detector.update(true, 0.3, 160)).toBe(false);

    // Inactive resets baseline
    expect(detector.update(false, 0.2, 200)).toBe(false);
    // After cooldown expires -> can fire again
    expect(detector.update(true, 0.16, 900)).toBe(false);
    expect(detector.update(true, 0.19, 940)).toBe(false);
    expect(detector.update(true, 0.225, 980)).toBe(true);
  });
});
