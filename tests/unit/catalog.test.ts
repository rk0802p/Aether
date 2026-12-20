import { describe, expect, it } from "vitest";
import {
  DEFAULT_PRODUCT_ID,
  getCatalogProduct,
  PRODUCT_CATALOG,
} from "../../src/config/catalog";

describe("PRODUCT_CATALOG", () => {
  it("lists the hero product with real KHR_materials_variants and 3 hotspots", () => {
    const hero = getCatalogProduct(DEFAULT_PRODUCT_ID);
    expect(hero.modelPath).toBe("/assets/product.glb");
    expect(hero.variants).toEqual(["midnight", "beach", "street"]);
    expect(hero.hotspots).toHaveLength(3);
  });

  it("falls back to the first catalog entry for unknown IDs", () => {
    expect(getCatalogProduct("nonexistent").id).toBe(PRODUCT_CATALOG[0]?.id);
  });
});
