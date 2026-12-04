import { describe, expect, it } from "vitest";
import {
  mapCameraPointToNdc,
  mapToActiveRegion,
  mirrorX,
  normalizedToNdc,
} from "../../src/input/mapping";

describe("mapping", () => {
  const region = { x: 0.15, y: 0.15, w: 0.7, h: 0.7 };

  it("mirrors normalized horizontal coordinates once", () => {
    expect(mirrorX(0.2)).toBeCloseTo(0.8);
    expect(mirrorX(0.5)).toBeCloseTo(0.5);
  });

  it("remaps active region edges to [0, 1] and clamps outside", () => {
    expect(mapToActiveRegion(0.15, 0.15, region)).toEqual([0, 0]);
    expect(mapToActiveRegion(0.85, 0.85, region)).toEqual([1, 1]);
    expect(mapToActiveRegion(0.0, 1.0, region)).toEqual([0, 1]);
  });

  it("converts normalized [0..1] to Three.js NDC [-1, 1]", () => {
    expect(normalizedToNdc(0.5, 0.5)).toEqual([0, 0]);
    expect(normalizedToNdc(0, 0)).toEqual([-1, 1]);
    expect(normalizedToNdc(1, 1)).toEqual([1, -1]);
  });

  it("mirrors, remaps, and converts to NDC into an existing tuple", () => {
    const out: [number, number] = [0, 0];
    const result = mapCameraPointToNdc(0.15, 0.15, region, out);
    expect(result).toBe(out);
    // rawX=0.15 -> mirrored=0.85 (right edge of region -> ndcX=1), rawY=0.15 -> top edge -> ndcY=1
    expect(out[0]).toBeCloseTo(1);
    expect(out[1]).toBeCloseTo(1);
  });
});
