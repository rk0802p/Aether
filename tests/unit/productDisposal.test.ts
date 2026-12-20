import { describe, expect, it } from "vitest";
import { ownsModelResources } from "../../src/scene/productDisposal";

describe("ownsModelResources", () => {
  it("returns true only for ephemeral blob: custom models", () => {
    expect(ownsModelResources("blob:https://example.com/1234-5678")).toBe(true);
    expect(ownsModelResources("blob:http://localhost:5173/abcd")).toBe(true);
  });

  it("returns false for shared cached default GLTF URLs", () => {
    expect(ownsModelResources("/assets/product.glb?v=ddef3208")).toBe(false);
    expect(ownsModelResources("/assets/product.glb")).toBe(false);
  });
});
