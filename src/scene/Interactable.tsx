import { useThree } from "@react-three/fiber";
import { useEffect, useRef, type ReactNode } from "react";
import * as THREE from "three";
import { inputBus } from "../input/inputBus";
import { handStore } from "../store/handStore";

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
 * camera-facing plane grab interactions.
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

  const stateRef = useRef({
    hovered: false,
    grabbed: false,
  });

  useEffect(() => {
    const state = stateRef.current;
    const testHit = (ndc: readonly [number, number]): THREE.Vector3 | null => {
      const group = groupRef.current;
      if (!group) return null;
      ndcVec.set(ndc[0], ndc[1]);
      raycaster.setFromCamera(ndcVec, camera);
      const hits = raycaster.intersectObject(group, true);
      const first = hits[0];
      return first ? first.point : null;
    };

    const unsubscribe = inputBus.subscribe((event) => {
      const state = stateRef.current;

      switch (event.type) {
        case "hover": {
          const hit = testHit(event.ndc);
          const nowHovered = hit !== null;
          if (nowHovered !== state.hovered) {
            state.hovered = nowHovered;
            handStore.isHovering = nowHovered;
            onHoverChange?.(nowHovered);
          }
          break;
        }
        case "select": {
          const hit = testHit(event.ndc);
          if (hit !== null) {
            onSelect?.();
          }
          break;
        }
        case "grab-start": {
          const hit = testHit(event.ndc);
          if (hit !== null) {
            state.grabbed = true;
            camera.getWorldDirection(camDir);
            groupRef.current?.getWorldPosition(worldOrigin);
            dragPlane.setFromNormalAndCoplanarPoint(camDir, hit);
            onGrabStart?.(hit);
          }
          break;
        }
        case "grab-move": {
          if (!state.grabbed) break;
          ndcVec.set(event.ndc[0], event.ndc[1]);
          raycaster.setFromCamera(ndcVec, camera);
          if (raycaster.ray.intersectPlane(dragPlane, hitPoint)) {
            onGrabMove?.(hitPoint);
          }
          break;
        }
        case "grab-end": {
          if (state.grabbed) {
            state.grabbed = false;
            onGrabEnd?.();
          }
          break;
        }
        default:
          break;
      }
    });

    return () => {
      if (state.hovered) {
        handStore.isHovering = false;
      }
      unsubscribe();
    };
  }, [camera, onGrabEnd, onGrabMove, onGrabStart, onHoverChange, onSelect]);

  return (
    <group ref={groupRef} position={position}>
      {children}
    </group>
  );
}
