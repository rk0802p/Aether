import { describe, expect, it, vi } from "vitest";
import { createInputBus } from "../../src/input/inputBus";
import { subscribeInteractableEvents } from "../../src/scene/interactableCore";

describe("subscribeInteractableEvents", () => {
  it("uses explicit event.ndc even when subscribed BEFORE the App listener updates cursor state", () => {
    const bus = createInputBus();
    let appCursorNdc: [number, number] = [-0.9, -0.9]; // stale previous cursor
    const seenHitTests: Array<{ type: string; ndc: [number, number]; appCursorAtCall: [number, number] }> = [];

    // 1. Interactable subscribes FIRST
    const unsub = subscribeInteractableEvents(bus, {
      onHitTest: (type, ndc) => {
        seenHitTests.push({
          type,
          ndc: [ndc[0], ndc[1]],
          appCursorAtCall: [appCursorNdc[0], appCursorNdc[1]],
        });
      },
      onGrabMove: () => {},
      onGrabEnd: vi.fn(),
    });

    // 2. App listener subscribes SECOND and updates cursorNdc
    bus.subscribe((event) => {
      if (
        event.type === "hover" ||
        event.type === "select" ||
        event.type === "grab-start" ||
        event.type === "grab-move"
      ) {
        appCursorNdc = [event.ndc[0], event.ndc[1]];
      }
    });

    bus.emit({ type: "select", ndc: [0.42, -0.18] });

    // Even though appCursorNdc was still stale when Interactable ran,
    // Interactable hit-tested the exact event.ndc.
    expect(seenHitTests).toEqual([
      {
        type: "select",
        ndc: [0.42, -0.18],
        appCursorAtCall: [-0.9, -0.9],
      },
    ]);

    unsub();
  });

  it("forwards grab-move ndc and grab-end cleanly", () => {
    const bus = createInputBus();
    const moves: Array<[number, number]> = [];
    const onGrabEnd = vi.fn();

    const unsub = subscribeInteractableEvents(bus, {
      onHitTest: vi.fn(),
      onGrabMove: (ndc) => {
        moves.push([ndc[0], ndc[1]]);
      },
      onGrabEnd,
    });

    bus.emit({ type: "grab-move", ndc: [0.1, 0.2] });
    bus.emit({ type: "grab-end", ndc: [0.1, 0.2] });

    expect(moves).toEqual([[0.1, 0.2]]);
    expect(onGrabEnd).toHaveBeenCalledTimes(1);

    unsub();
  });
});
