export type InputEvent =
  | { type: "hover"; ndc: [number, number] }
  | { type: "select"; ndc: [number, number] }
  | { type: "grab-start" | "grab-move" | "grab-end"; ndc: [number, number] }
  | { type: "rotate"; dx: number; dy: number }
  | { type: "scale"; factor: number; rotateRad: number }
  | { type: "reset-view" }
  | { type: "toggle-wireframe" }
  | { type: "preset-select"; index: number }
  | { type: "room-change"; direction: -1 | 1 }
  | { type: "tracking"; status: "found" | "lost" };

export type InputEventType = InputEvent["type"];
export type InputListener = (event: InputEvent) => void;

export type InputBus = {
  subscribe: (listener: InputListener) => () => void;
  unsubscribe: (listener: InputListener) => void;
  emit: (event: InputEvent) => void;
  clear: () => void;
};

/**
 * Creates an isolated typed event bus for normalized spatial input events.
 * Uses a Set to preserve subscription order with zero per-emit allocations.
 */
export function createInputBus(): InputBus {
  const listeners = new Set<InputListener>();

  const unsubscribe = (listener: InputListener): void => {
    listeners.delete(listener);
  };

  const subscribe = (listener: InputListener): (() => void) => {
    listeners.add(listener);
    return () => {
      unsubscribe(listener);
    };
  };

  const emit = (event: InputEvent): void => {
    for (const listener of listeners) {
      listener(event);
    }
  };

  const clear = (): void => {
    listeners.clear();
  };

  return { subscribe, unsubscribe, emit, clear };
}

export const inputBus = createInputBus();
