import { describe, expect, it } from "vitest";
import {
  DEFAULT_MATERIAL,
  MATERIAL_PRESETS,
  resolveMaterialParams,
  type OriginalMaterialProps,
} from "../../src/scene/presets";

const ORIGINAL: OriginalMaterialProps = {
  color: "#d4c3b1",
  metalness: 0.25,
  roughness: 0.72,
  clearcoat: 0.4,
};

describe("resolveMaterialParams", () => {
  it("restores all original GLB properties when preset is original", () => {
    const params = resolveMaterialParams(DEFAULT_MATERIAL, ORIGINAL);
    expect(params).toEqual({
      color: "#d4c3b1",
      metalness: 0.25,
      roughness: 0.72,
      clearcoat: 0.4,
    });
  });

  it("applies preset color, metalness, roughness, and clearcoat for non-original presets", () => {
    const cobalt = MATERIAL_PRESETS.find((p) => p.id === "cobalt");
    expect(cobalt).toBeDefined();
    if (!cobalt) return;

    const params = resolveMaterialParams(cobalt, ORIGINAL);
    expect(params).toEqual({
      color: cobalt.color,
      metalness: cobalt.metalness,
      roughness: cobalt.roughness,
      clearcoat: cobalt.clearcoat,
    });
  });

  it("falls back to preset defaults if original props are unavailable", () => {
    const params = resolveMaterialParams(DEFAULT_MATERIAL, undefined);
    expect(params).toEqual({
      color: DEFAULT_MATERIAL.color,
      metalness: DEFAULT_MATERIAL.metalness,
      roughness: DEFAULT_MATERIAL.roughness,
      clearcoat: DEFAULT_MATERIAL.clearcoat,
    });
  });
});
