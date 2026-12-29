import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { createInputBus } from "../../src/input/inputBus";
import {
  createSubtreeBoxCache,
  getCachedSubtreeBox,
  subscribeInteractableEvents,
} from "../../src/scene/interactableCore";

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

describe("getCachedSubtreeBox", () => {
  it("recomputes world bounds when an inner lean pivot tilts so tilted-edge raycasts match uncached", () => {
    const interactableGroup = new THREE.Group();
    const meshGroup = new THREE.Group();
    const leanPivot = new THREE.Group();
    const bar = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.2, 0.2));
    leanPivot.add(bar);
    meshGroup.add(leanPivot);
    interactableGroup.add(meshGroup);

    const cache = createSubtreeBoxCache();
    // Warm cache while flat.
    const flatBox = getCachedSubtreeBox(interactableGroup, cache);
    expect(flatBox.max.y).toBeCloseTo(0.1, 4);

    // Tilt only the inner lean pivot (outer interactable & meshGroup matrixWorld stay identical).
    leanPivot.rotation.z = 0.45;
    const cachedTiltedBox = getCachedSubtreeBox(interactableGroup, cache);
    const uncachedBox = new THREE.Box3().setFromObject(interactableGroup);

    expect(cachedTiltedBox.max.y).toBeCloseTo(uncachedBox.max.y, 5);
    expect(cachedTiltedBox.min.y).toBeCloseTo(uncachedBox.min.y, 5);

    // Ray aimed at the raised right edge of the tilted bar (above flat y=0.1).
    const ray = new THREE.Ray(
      new THREE.Vector3(0.85, 0.38, 2),
      new THREE.Vector3(0, 0, -1),
    );
    expect(ray.intersectsBox(cachedTiltedBox)).toBe(ray.intersectsBox(uncachedBox));
    expect(ray.intersectsBox(cachedTiltedBox)).toBe(true);
  });
});
