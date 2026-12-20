import type { InputBus, InputEvent } from "../input/inputBus";

export type InteractableEventCallbacks = {
  onHitTest: (eventType: "hover" | "select" | "grab-start", ndc: readonly [number, number]) => void;
  onGrabMove: (ndc: readonly [number, number]) => void;
  onGrabEnd: () => void;
};

/**
 * Subscribes to `bus` and routes hit-test / grab events using the explicit
 * `event.ndc` carried by each InputEvent rather than reading mutable store state.
 * This eliminates subscriber-order bugs when mounted before the App listener.
 */
export function subscribeInteractableEvents(
  bus: InputBus,
  callbacks: InteractableEventCallbacks,
): () => void {
  return bus.subscribe((event: InputEvent) => {
    switch (event.type) {
      case "hover":
      case "select":
      case "grab-start":
        callbacks.onHitTest(event.type, event.ndc);
        break;
      case "grab-move":
        callbacks.onGrabMove(event.ndc);
        break;
      case "grab-end":
        callbacks.onGrabEnd();
        break;
      default:
        break;
    }
  });
}
