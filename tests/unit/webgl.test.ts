import { describe, expect, it } from "vitest";
import { isWebGLAvailable } from "../../src/scene/webgl";

describe("isWebGLAvailable", () => {
  it("returns true when webgl2 is available", () => {
    expect(isWebGLAvailable((id) => (id === "webgl2" ? {} : null))).toBe(true);
  });

  it("falls back to webgl1 when webgl2 is unavailable", () => {
    expect(isWebGLAvailable((id) => (id === "webgl" ? {} : null))).toBe(true);
  });

  it("returns false when neither context is available", () => {
    expect(isWebGLAvailable(() => null)).toBe(false);
  });

  it("returns false when context creation throws", () => {
    expect(
      isWebGLAvailable(() => {
        throw new Error("WebGL disabled");
      }),
    ).toBe(false);
  });
});
