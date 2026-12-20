import { describe, expect, it } from "vitest";
import { extractGltfVariants, formatVariantLabel } from "../../src/scene/variants";

describe("KHR_materials_variants helpers", () => {
  it("extracts variant names from GLTFLoader userData", () => {
    const userData = {
      gltfExtensions: {
        KHR_materials_variants: {
          variants: [{ name: "midnight" }, { name: "beach" }, { name: "street" }],
        },
      },
    };
    expect(extractGltfVariants(userData)).toEqual(["midnight", "beach", "street"]);
  });

  it("returns an empty array when extension is absent or malformed", () => {
    expect(extractGltfVariants(null)).toEqual([]);
    expect(extractGltfVariants({})).toEqual([]);
    expect(
      extractGltfVariants({ gltfExtensions: { KHR_materials_variants: { variants: [{}] } } }),
    ).toEqual([]);
  });

  it("formats variant labels cleanly", () => {
    expect(formatVariantLabel("midnight")).toBe("Midnight");
    expect(formatVariantLabel("")).toBe("");
  });
});
