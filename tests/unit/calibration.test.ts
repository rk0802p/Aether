import { describe, expect, it } from "vitest";
import {
  deriveExtensionCalibration,
  derivePinchCalibration,
  deriveSwipeCalibration,
} from "../../src/calibration";

describe("derivePinchCalibration", () => {
  it("derives clamped enter/exit thresholds from clean open and closed samples", () => {
    const open = [0.75, 0.78, 0.74, 0.76, 0.77];
    const closed = [0.12, 0.14, 0.13, 0.11, 0.15];
    const res = derivePinchCalibration(open, closed);

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.pinchEnter).toBeGreaterThanOrEqual(0.12);
      expect(res.pinchEnter).toBeLessThanOrEqual(0.35);
      expect(res.pinchExit).toBeGreaterThanOrEqual(res.pinchEnter + 0.1);
      expect(res.pinchExit).toBeLessThanOrEqual(0.55);
    }
  });

  it("rejects samples when open/closed range is too small", () => {
    const res = derivePinchCalibration(
      [0.35, 0.36, 0.34, 0.35, 0.37],
      [0.2, 0.21, 0.19, 0.2, 0.22],
    );
    expect(res.ok).toBe(false);
  });

  it("rejects noisy samples with high MAD", () => {
    const res = derivePinchCalibration(
      [0.2, 1.2, 0.1, 1.4, 0.8],
      [0.1, 0.12, 0.11, 0.1, 0.12],
    );
    expect(res.ok).toBe(false);
  });

  it("rejects insufficient sample counts", () => {
    const res = derivePinchCalibration([0.8, 0.8], [0.1, 0.1]);
    expect(res.ok).toBe(false);
  });

  it("derives clamped extension margin and swipe speed thresholds", () => {
    const ext = deriveExtensionCalibration([1.4, 1.45, 1.38, 1.42, 1.41]);
    expect(ext).not.toBeNull();
    expect(ext ?? 0).toBeGreaterThanOrEqual(1.04);
    expect(ext ?? 0).toBeLessThanOrEqual(1.25);

    const swipe = deriveSwipeCalibration([2.2, 2.4, 2.0]);
    expect(swipe).toBeCloseTo(2.2 * 0.65);
    expect(deriveSwipeCalibration([1.0])).toBeNull();
  });
});
