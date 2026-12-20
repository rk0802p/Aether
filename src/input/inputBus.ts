/**
 * Normalized spatial input event.
 *
 * Hot-path contract: `ndc` tuples are `readonly` views that may reference a
 * reused scratch tuple inside the gesture engine. Listeners that need to keep
 * coordinates beyond the synchronous callback MUST copy `[ndc[0], ndc[1]]`.
 */
export type InputEvent =
  | { type: "hover"; ndc: readonly [number, number] }
  | { type: "select"; ndc: readonly [number, number] }
  | { type: "grab-start" | "grab-move" | "grab-end"; ndc: readonly [number, number] }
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
