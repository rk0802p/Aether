import { describe, expect, it, vi } from "vitest";
import { createInputBus, type InputEvent } from "../../src/input/inputBus";

describe("createInputBus", () => {
  it("delivers emitted events to subscribers in subscription order", () => {
    const bus = createInputBus();
    const order: string[] = [];

    bus.subscribe((event) => {
      order.push(`first:${event.type}`);
    });
    bus.subscribe((event) => {
      order.push(`second:${event.type}`);
    });

    const hoverEvent: InputEvent = { type: "hover", ndc: [0.25, -0.5] };
    bus.emit(hoverEvent);

    expect(order).toEqual(["first:hover", "second:hover"]);
  });

  it("stops delivering events after calling the returned unsubscribe function", () => {
    const bus = createInputBus();
    const listener = vi.fn();

    const unsubscribe = bus.subscribe(listener);
    bus.emit({ type: "select", ndc: [0, 0] });
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
    bus.emit({ type: "select", ndc: [0.5, 0.5] });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("supports explicit unsubscribe and clear", () => {
    const bus = createInputBus();
    const a = vi.fn();
    const b = vi.fn();

    bus.subscribe(a);
    bus.subscribe(b);

    bus.unsubscribe(a);
    bus.emit({ type: "room-change", direction: 1 });
    expect(a).not.toHaveBeenCalled();
    expect(b).toHaveBeenCalledTimes(1);

    bus.clear();
    bus.emit({ type: "room-change", direction: -1 });
    expect(b).toHaveBeenCalledTimes(1);
  });
});
