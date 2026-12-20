import { useThree } from "@react-three/fiber";
import { useEffect, useRef, type ReactNode } from "react";
import * as THREE from "three";
import { inputBus } from "../input/inputBus";
import { handStore } from "../store/handStore";
import { subscribeInteractableEvents } from "./interactableCore";

export type InteractableProps = {
  children: ReactNode;
  position?: [number, number, number];
  onHoverChange?: (hovered: boolean) => void;
  onSelect?: () => void;
  onGrabStart?: (worldPoint: THREE.Vector3) => void;
  onGrabMove?: (worldPoint: THREE.Vector3) => void;
  onGrabEnd?: () => void;
};

// Shared scratch objects to avoid per-frame allocations in raycasting.
const raycaster = new THREE.Raycaster();
const ndcVec = new THREE.Vector2();
const dragPlane = new THREE.Plane();
const camDir = new THREE.Vector3();
const hitPoint = new THREE.Vector3();
const worldOrigin = new THREE.Vector3();

/**
 * Wraps any 3D mesh group with InputBus-driven raycasting for hover, select, and
 * camera-facing plane grab interactions. Uses explicit `event.ndc` (independent of
 * subscriber order) and a cached bounding-box pre-test before recursive mesh raycasts.
 */
export function Interactable({
  children,
  position,
  onHoverChange,
  onSelect,
  onGrabStart,
  onGrabMove,
  onGrabEnd,
}: InteractableProps) {
  const groupRef = useRef<THREE.Group | null>(null);
  const { camera } = useThree();

  const callbacksRef = useRef({
    onHoverChange,
    onSelect,
    onGrabStart,
    onGrabMove,
    onGrabEnd,
  });
  callbacksRef.current.onHoverChange = onHoverChange;
  callbacksRef.current.onSelect = onSelect;
  callbacksRef.current.onGrabStart = onGrabStart;
  callbacksRef.current.onGrabMove = onGrabMove;
  callbacksRef.current.onGrabEnd = onGrabEnd;

  const stateRef = useRef({
    hovered: false,
    grabbed: false,
  });

  const boundsCacheRef = useRef({
    box: new THREE.Box3(),
    matrix: new THREE.Matrix4(),
    childMatrix: new THREE.Matrix4(),
    childCount: -1,
  });

  useEffect(() => {
    const state = stateRef.current;
    const boundsCache = boundsCacheRef.current;

    const getCachedBox = (group: THREE.Group): THREE.Box3 => {
      group.updateWorldMatrix(true, false);
      const firstChild = group.children[0];
      const childCount = group.children.length;
      const matrixChanged = !boundsCache.matrix.equals(group.matrixWorld);
      const childMatrixChanged =
        firstChild !== undefined &&
        !boundsCache.childMatrix.equals(firstChild.matrixWorld);

      if (
        boundsCache.box.isEmpty() ||
        boundsCache.childCount !== childCount ||
        matrixChanged ||
        childMatrixChanged
      ) {
        boundsCache.box.setFromObject(group);
        boundsCache.matrix.copy(group.matrixWorld);
        if (firstChild !== undefined) {
          boundsCache.childMatrix.copy(firstChild.matrixWorld);
        }
        boundsCache.childCount = childCount;
      }
      return boundsCache.box;
    };

    const testHit = (ndc: readonly [number, number]): THREE.Vector3 | null => {
      const group = groupRef.current;
      if (!group) return null;
      // Hit-test the explicit event NDC point (no subscriber-order dependency).
      ndcVec.set(ndc[0], ndc[1]);
      raycaster.setFromCamera(ndcVec, camera);
      const proxyBox = getCachedBox(group);
      if (proxyBox.isEmpty() || !raycaster.ray.intersectsBox(proxyBox)) {
        return null;
      }
      const hits = raycaster.intersectObject(group, true);
      const first = hits[0];
      return first ? first.point : null;
    };

    const unsubscribe = subscribeInteractableEvents(inputBus, {
      onHitTest: (eventType, ndc) => {
        const cbs = callbacksRef.current;
        const hit = testHit(ndc);
        if (eventType === "hover") {
          const nowHovered = hit !== null;
          if (nowHovered !== state.hovered) {
            state.hovered = nowHovered;
            handStore.isHovering = nowHovered;
            cbs.onHoverChange?.(nowHovered);
          }
          return;
        }
        if (eventType === "select") {
          if (hit !== null) {
            cbs.onSelect?.();
          }
          return;
        }
        if (hit !== null) {
          state.grabbed = true;
          camera.getWorldDirection(camDir);
          groupRef.current?.getWorldPosition(worldOrigin);
          dragPlane.setFromNormalAndCoplanarPoint(camDir, hit);
          cbs.onGrabStart?.(hit);
        }
      },
      onGrabMove: (ndc) => {
        if (!state.grabbed) return;
        ndcVec.set(ndc[0], ndc[1]);
        raycaster.setFromCamera(ndcVec, camera);
        if (raycaster.ray.intersectPlane(dragPlane, hitPoint)) {
          callbacksRef.current.onGrabMove?.(hitPoint);
        }
      },
      onGrabEnd: () => {
        if (state.grabbed) {
          state.grabbed = false;
          callbacksRef.current.onGrabEnd?.();
        }
      },
    });

    return () => {
      if (state.hovered) {
        handStore.isHovering = false;
      }
      unsubscribe();
    };
  }, [camera]);

  return (
    <group ref={groupRef} position={position}>
      {children}
    </group>
  );
}
