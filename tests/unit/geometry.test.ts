import { describe, expect, it } from "vitest";
import {
  dist2,
  handSize,
  isFingerExtended,
  palmCenter,
  pinchRatio,
} from "../../src/gestures/geometry";
import type { Landmark } from "../../src/tracking/types";

function makeBlankHand(): Landmark[] {
  return Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
}

describe("gestures/geometry", () => {
  it("applies aspect ratio correction to horizontal distances", () => {
    const a: Landmark = { x: 0, y: 0, z: 0 };
    const b: Landmark = { x: 0.3, y: 0, z: 0 };
    expect(dist2(a, b, 4 / 3)).toBeCloseTo(0.4);
    expect(dist2(a, b, 1)).toBeCloseTo(0.3);
  });

  it("computes handSize from wrist (0) to middle MCP (9)", () => {
    const lm = makeBlankHand();
    lm[0] = { x: 0.5, y: 0.8, z: 0 };
    lm[9] = { x: 0.5, y: 0.6, z: 0 };
    expect(handSize(lm, 4 / 3)).toBeCloseTo(0.2);
  });

  it("normalizes pinchRatio by handSize", () => {
    const lm = makeBlankHand();
    lm[0] = { x: 0.5, y: 0.8, z: 0 };
    lm[9] = { x: 0.5, y: 0.6, z: 0 }; // handSize = 0.2
    lm[4] = { x: 0.5, y: 0.5, z: 0 };
    lm[8] = { x: 0.5, y: 0.52, z: 0 }; // dist = 0.02 -> ratio = 0.1
    expect(pinchRatio(lm, 4 / 3)).toBeCloseTo(0.1);
  });

  it("detects finger extension relative to PIP distance from wrist", () => {
    const lm = makeBlankHand();
    lm[0] = { x: 0.5, y: 0.8, z: 0 };
    lm[6] = { x: 0.5, y: 0.6, z: 0 }; // dist = 0.2
    lm[8] = { x: 0.5, y: 0.45, z: 0 }; // dist = 0.35 > 0.2 * 1.1
    expect(isFingerExtended(lm, 8, 6, 4 / 3)).toBe(true);

    lm[8] = { x: 0.5, y: 0.7, z: 0 }; // curled: dist = 0.1
    expect(isFingerExtended(lm, 8, 6, 4 / 3)).toBe(false);
  });

  it("computes palmCenter as midpoint of wrist and middle MCP", () => {
    const lm = makeBlankHand();
    lm[0] = { x: 0.4, y: 0.8, z: 0 };
    lm[9] = { x: 0.6, y: 0.6, z: 0 };
    expect(palmCenter(lm)).toEqual([0.5, 0.7]);
  });
});
