import { afterEach, describe, expect, it, vi } from "vitest";
import { createInputBus, type InputEvent } from "../../src/input/inputBus";
import {
  attachMouseFallback,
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

  it("allows pointer events inside the scene stage region while still blocking UI regions", () => {
    class MockElement {
      private readonly matchFn: (part: string) => boolean;
      constructor(matchFn: (part: string) => boolean) {
        this.matchFn = matchFn;
      }
      closest(selector: string): this | null {
        const parts = selector.split(",").map((s) => s.trim());
        return parts.some((p) => this.matchFn(p)) ? this : null;
      }
    }

    globalThis.Element = MockElement as unknown as typeof Element;

    // A <canvas> wrapped by <div role="region" data-scene-stage="true"> (Scene.tsx)
    const sceneCanvas = new MockElement(
      (part) => part === '[role="region"]',
    );
    // A real UI overlay region (e.g. HintBar / CameraChip)
    const uiRegion = new MockElement(
      (part) =>
        part === '[role="region"]' || part === '[role="region"]:not([data-scene-stage])',
    );

    expect(
      isUiEventTarget(sceneCanvas as unknown as EventTarget),
      "canvas inside scene stage region must NOT be blocked as UI",
    ).toBe(false);
    expect(
      isUiEventTarget(uiRegion as unknown as EventTarget),
      "UI panel with role=region must remain blocked",
    ).toBe(true);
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

function createMockEventTarget() {
  const listeners = new Map<string, Set<(e: unknown) => void>>();
  return {
    addEventListener(type: string, fn: (e: unknown) => void) {
      let set = listeners.get(type);
      if (!set) {
        set = new Set();
        listeners.set(type, set);
      }
      set.add(fn);
    },
    removeEventListener(type: string, fn: (e: unknown) => void) {
      listeners.get(type)?.delete(fn);
    },
    dispatch(type: string, event: unknown) {
      for (const fn of listeners.get(type) ?? []) fn(event);
    },
    hasListener(type: string) {
      return (listeners.get(type)?.size ?? 0) > 0;
    },
  };
}

describe("attachMouseFallback (Pointer Events parity)", () => {
  const origWindow = globalThis.window;

  afterEach(() => {
    globalThis.window = origWindow;
  });

  function setup() {
    const win = createMockEventTarget();
    globalThis.window = win as unknown as Window & typeof globalThis;
    const captured: number[] = [];
    const released: number[] = [];
    const target = createMockEventTarget();
    const element = {
      ...target,
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
      setPointerCapture: vi.fn((id: number) => {
        captured.push(id);
      }),
      releasePointerCapture: vi.fn((id: number) => {
        released.push(id);
      }),
    };
    const bus = createInputBus();
    const events: InputEvent[] = [];
    bus.subscribe((e) => events.push(e));
    const detach = attachMouseFallback(element as unknown as HTMLElement, bus);
    return { element, win, events, captured, released, detach };
  }

  it("registers pointer event listeners instead of legacy mouse/touch listeners", () => {
    const { element, detach } = setup();
    expect(element.hasListener("pointerdown")).toBe(true);
    expect(element.hasListener("pointermove")).toBe(true);
    expect(element.hasListener("mousedown")).toBe(false);
    expect(element.hasListener("touchstart")).toBe(false);
    detach();
    expect(element.hasListener("pointerdown")).toBe(false);
  });

  it("handles mouse, pen, and touch tap/drag with pointer capture parity", () => {
    for (const pointerType of ["mouse", "pen", "touch"] as const) {
      const { element, events, captured, released, detach } = setup();
      // Tap
      element.dispatch("pointerdown", {
        pointerId: 1,
        pointerType,
        button: 0,
        buttons: 1,
        clientX: 400,
        clientY: 300,
        target: null,
      });
      element.dispatch("pointerup", {
        pointerId: 1,
        pointerType,
        button: 0,
        buttons: 0,
        clientX: 400,
        clientY: 300,
        target: null,
      });
      expect(events.some((e) => e.type === "select"), `${pointerType} tap should select`).toBe(true);
      expect(captured).toContain(1);
      expect(released).toContain(1);

      // Drag
      events.length = 0;
      element.dispatch("pointerdown", {
        pointerId: 2,
        pointerType,
        button: 0,
        buttons: 1,
        clientX: 400,
        clientY: 300,
        target: null,
      });
      element.dispatch("pointermove", {
        pointerId: 2,
        pointerType,
        button: 0,
        buttons: 1,
        clientX: 440,
        clientY: 320,
        target: null,
      });
      element.dispatch("pointerup", {
        pointerId: 2,
        pointerType,
        button: 0,
        buttons: 0,
        clientX: 440,
        clientY: 320,
        target: null,
      });
      expect(events.some((e) => e.type === "grab-start"), `${pointerType} drag grab-start`).toBe(true);
      expect(events.some((e) => e.type === "grab-move"), `${pointerType} drag grab-move`).toBe(true);
      expect(events.some((e) => e.type === "grab-end"), `${pointerType} drag grab-end`).toBe(true);
      detach();
    }
  });

  it("supports two-pointer touch pinch to emit scale and cancel cleanly on pointercancel", () => {
    const { element, events, detach } = setup();
    element.dispatch("pointerdown", {
      pointerId: 10,
      pointerType: "touch",
      button: 0,
      buttons: 1,
      clientX: 300,
      clientY: 300,
      target: null,
    });
    element.dispatch("pointerdown", {
      pointerId: 11,
      pointerType: "touch",
      button: 0,
      buttons: 1,
      clientX: 500,
      clientY: 300,
      target: null,
    });
    element.dispatch("pointermove", {
      pointerId: 11,
      pointerType: "touch",
      button: 0,
      buttons: 1,
      clientX: 600,
      clientY: 300,
      target: null,
    });
    const scaleEvents = events.filter((e) => e.type === "scale");
    expect(scaleEvents.length).toBeGreaterThanOrEqual(1);

    element.dispatch("pointercancel", {
      pointerId: 11,
      pointerType: "touch",
      button: 0,
      buttons: 0,
      clientX: 600,
      clientY: 300,
      target: null,
    });
    events.length = 0;
    element.dispatch("pointermove", {
      pointerId: 10,
      pointerType: "touch",
      button: 0,
      buttons: 1,
      clientX: 320,
      clientY: 300,
      target: null,
    });
    expect(events.some((e) => e.type === "scale")).toBe(false);
    detach();
  });

  it("refreshes cached DOMRect on window resize so NDC stays accurate", () => {
    let rect: RectLike = { left: 0, top: 0, width: 800, height: 600 };
    const win = createMockEventTarget();
    globalThis.window = win as unknown as Window & typeof globalThis;
    const target = createMockEventTarget();
    const element = {
      ...target,
      getBoundingClientRect: vi.fn(() => rect),
      setPointerCapture: vi.fn(),
      releasePointerCapture: vi.fn(),
    };
    const bus = createInputBus();
    const events: InputEvent[] = [];
    bus.subscribe((e) => events.push(e));
    const detach = attachMouseFallback(element as unknown as HTMLElement, bus);

    // Before resize: x=400 on 800px width -> NDC x = 0
    element.dispatch("pointermove", {
      pointerId: 1,
      pointerType: "mouse",
      button: 0,
      buttons: 0,
      clientX: 400,
      clientY: 300,
      target: null,
    });
    expect(events[0]).toEqual({ type: "hover", ndc: [0, 0] });

    // Resize viewport to 400x400 and notify window
    rect = { left: 0, top: 0, width: 400, height: 400 };
    win.dispatch("resize", {});
    events.length = 0;

    // After resize: x=200, y=200 on 400x400 -> NDC [0, 0]
    element.dispatch("pointermove", {
      pointerId: 1,
      pointerType: "mouse",
      button: 0,
      buttons: 0,
      clientX: 200,
      clientY: 200,
      target: null,
    });
    expect(events[0]).toEqual({ type: "hover", ndc: [0, 0] });

    // Pointer move should use cached rect (only initial + resize calls = 2)
    expect(element.getBoundingClientRect).toHaveBeenCalledTimes(2);
    detach();
  });
});
