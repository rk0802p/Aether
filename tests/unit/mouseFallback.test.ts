import { afterEach, describe, expect, it } from "vitest";
import {
  clientToNdc,
  computeTouchPinchTransform,
  isUiEventTarget,
  shouldIgnoreKeyboardTarget,
  type RectLike,
} from "../../src/input/mouseFallback";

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

describe("UI & keyboard target guards", () => {
  const originalElement = globalThis.Element;

  afterEach(() => {
    globalThis.Element = originalElement;
  });

  it("safely returns false for null/non-Element targets", () => {
    expect(isUiEventTarget(null)).toBe(false);
    expect(shouldIgnoreKeyboardTarget(null)).toBe(false);
  });

  it("detects UI elements and editable keyboard controls via closest()", () => {
    class MockElement {
      private readonly matches: Set<string>;
      constructor(matches: string[]) {
        this.matches = new Set(matches);
      }
      closest(selector: string): this | null {
        const parts = selector.split(",").map((s) => s.trim());
        return parts.some((p) => this.matches.has(p)) ? this : null;
      }
    }

    globalThis.Element = MockElement as unknown as typeof Element;

    const button = new MockElement(["button"]);
    const slider = new MockElement(["input"]);
    const canvas = new MockElement(["canvas"]);

    expect(isUiEventTarget(button as unknown as EventTarget)).toBe(true);
    expect(isUiEventTarget(canvas as unknown as EventTarget)).toBe(false);

    expect(shouldIgnoreKeyboardTarget(slider as unknown as EventTarget)).toBe(true);
    expect(shouldIgnoreKeyboardTarget(button as unknown as EventTarget)).toBe(false);
  });

  it("computes two-finger pinch scale and rotation relative to start state", () => {
    // Initial distance 100px, angle 0, starting at scale 1.2 and rotate 0.3 rad
    // New distance 150px (1.5x -> 1.8), rotated +90deg (+PI/2)
    const res = computeTouchPinchTransform(100, 0, 1.2, 0.3, 0, 0, 0, 150);
    expect(res.factor).toBeCloseTo(1.8);
    expect(res.rotateRad).toBeCloseTo(0.3 + Math.PI / 2);

    // Clamps extreme pinch distances to [0.5, 2.5]
    expect(computeTouchPinchTransform(100, 0, 1, 0, 0, 0, 500, 0).factor).toBe(2.5);
    expect(computeTouchPinchTransform(100, 0, 1, 0, 0, 0, 10, 0).factor).toBe(0.5);
  });
});
