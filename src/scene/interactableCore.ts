import * as THREE from "three";
import type { InputBus, InputEvent } from "../input/inputBus";

export type SubtreeBoxCache = {
  box: THREE.Box3;
  matrices: THREE.Matrix4[];
  nodeCount: number;
};

export function createSubtreeBoxCache(): SubtreeBoxCache {
  return {
    box: new THREE.Box3(),
    matrices: [],
    nodeCount: -1,
  };
}

let walkIdx = 0;
let walkDirty = false;
let activeCache: SubtreeBoxCache | null = null;

function checkSubtreeNode(node: THREE.Object3D): void {
  const cache = activeCache;
  if (!cache) return;
  const i = walkIdx;
  walkIdx += 1;
  const stored = cache.matrices[i];
  if (!stored || !stored.equals(node.matrixWorld)) {
    walkDirty = true;
  }
  const children = node.children;
  for (let c = 0; c < children.length; c += 1) {
    const child = children[c];
    if (child) checkSubtreeNode(child);
  }
}

function storeSubtreeNode(node: THREE.Object3D): void {
  const cache = activeCache;
  if (!cache) return;
  const i = walkIdx;
  walkIdx += 1;
  let stored = cache.matrices[i];
  if (!stored) {
    stored = new THREE.Matrix4();
    cache.matrices[i] = stored;
  }
  stored.copy(node.matrixWorld);
  const children = node.children;
  for (let c = 0; c < children.length; c += 1) {
    const child = children[c];
    if (child) storeSubtreeNode(child);
  }
}

/**
 * Returns a cached world-space Box3 for `root`, recomputing whenever any node's
 * `matrixWorld` in the subtree changes (including inner lean/tilt pivots) or the
 * subtree node count changes. Zero per-call allocations once warmed up.
 */
export function getCachedSubtreeBox(
  root: THREE.Object3D,
  cache: SubtreeBoxCache,
): THREE.Box3 {
  root.updateWorldMatrix(true, true);
  activeCache = cache;
  walkIdx = 0;
  walkDirty = cache.box.isEmpty();
  checkSubtreeNode(root);
  if (walkIdx !== cache.nodeCount) {
    walkDirty = true;
  }
  if (walkDirty) {
    cache.box.setFromObject(root);
    walkIdx = 0;
    storeSubtreeNode(root);
    cache.nodeCount = walkIdx;
  }
  activeCache = null;
  return cache.box;
}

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
