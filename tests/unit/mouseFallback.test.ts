import { describe, expect, it } from "vitest";
import { clientToNdc, type RectLike } from "../../src/input/mouseFallback";

describe("clientToNdc", () => {
  const rect: RectLike = { left: 100, top: 50, width: 800, height: 600 };

  it("maps center of the element to [0, 0]", () => {
    expect(clientToNdc(500, 350, rect)).toEqual([0, 0]);
  });

  it("maps corners to [-1, 1] with +Y pointing up", () => {
    expect(clientToNdc(100, 50, rect)).toEqual([-1, 1]);
    expect(clientToNdc(900, 50, rect)).toEqual([1, 1]);
    expect(clientToNdc(100, 650, rect)).toEqual([-1, -1]);
    expect(clientToNdc(900, 650, rect)).toEqual([1, -1]);
  });

  it("clamps coordinates outside the element bounds", () => {
    expect(clientToNdc(0, 0, rect)).toEqual([-1, 1]);
    expect(clientToNdc(2000, 2000, rect)).toEqual([1, -1]);
  });

  it("returns [0, 0] for zero-sized rects", () => {
    expect(clientToNdc(100, 100, { left: 0, top: 0, width: 0, height: 0 })).toEqual([0, 0]);
  });
});
