import { describe, expect, it } from "vitest";
import {
  computeResponsiveCameraZ,
  DEFAULT_CAMERA_FOV_DEG,
  DEFAULT_CAMERA_Z,
  MIN_VISIBLE_HEIGHT,
  MIN_VISIBLE_WIDTH,
} from "../../src/scene/cameraMath";

function visibleSizeAt(z: number, aspect: number, fovDeg: number): { width: number; height: number } {
  const halfVFovRad = (fovDeg * Math.PI) / 360;
  const height = 2 * z * Math.tan(halfVFovRad);
  return { width: height * aspect, height };
}

describe("computeResponsiveCameraZ", () => {
  const viewports: Array<[string, number]> = [
    ["9:19.5 (phone portrait)", 9 / 19.5],
    ["3:4 (tablet portrait)", 3 / 4],
    ["16:9 (desktop)", 16 / 9],
    ["21:9 (ultrawide)", 21 / 9],
  ];

  for (const [label, aspect] of viewports) {
    it(`fits min width (${String(MIN_VISIBLE_WIDTH)}) and height (${String(MIN_VISIBLE_HEIGHT)}) at ${label}`, () => {
      const z = computeResponsiveCameraZ(aspect);
      expect(z).toBeGreaterThanOrEqual(DEFAULT_CAMERA_Z);
      const { width, height } = visibleSizeAt(z, aspect, DEFAULT_CAMERA_FOV_DEG);
      expect(width + 1e-6).toBeGreaterThanOrEqual(MIN_VISIBLE_WIDTH);
      expect(height + 1e-6).toBeGreaterThanOrEqual(MIN_VISIBLE_HEIGHT);
    });
  }

  it("pulls back further on narrow portrait screens than on desktop", () => {
    const zPhone = computeResponsiveCameraZ(9 / 19.5);
    const zTablet = computeResponsiveCameraZ(3 / 4);
    const zDesktop = computeResponsiveCameraZ(16 / 9);
    expect(zPhone).toBeGreaterThan(zTablet);
    expect(zTablet).toBeGreaterThan(zDesktop);
    expect(zDesktop).toBe(DEFAULT_CAMERA_Z);
  });
});
