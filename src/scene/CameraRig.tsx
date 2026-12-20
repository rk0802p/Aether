import { useFrame, useThree } from "@react-three/fiber";
import { easing } from "maath";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { handStore } from "../store/handStore";
import { useUiStore } from "../store/uiStore";

export const ROOM_SPACING = 8;
const CAMERA_Z = 5.2;
const CAMERA_Y = 0.5;

const targetPos = new THREE.Vector3(0, CAMERA_Y, CAMERA_Z);
const lookTarget = new THREE.Vector3(0, 0.1, 0);

/**
 * Eased room-to-room camera dolly with subtle cursor parallax.
 * Respects `prefers-reduced-motion` by disabling parallax and shortening damping.
 */
export function CameraRig() {
  const { camera, invalidate } = useThree();
  const reducedMotionRef = useRef(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedMotionRef.current = mq.matches;
    const onChange = (e: MediaQueryListEvent): void => {
      reducedMotionRef.current = e.matches;
    };
    mq.addEventListener("change", onChange);
    return () => {
      mq.removeEventListener("change", onChange);
    };
  }, []);

  useFrame((_, delta) => {
    const ui = useUiStore.getState();
    const roomX = ui.roomIndex * ROOM_SPACING;
    const reduced =
      ui.reducedMotionOverride === "on"
        ? true
        : ui.reducedMotionOverride === "off"
          ? false
          : reducedMotionRef.current;

    const parallaxX = reduced ? 0 : handStore.cursorNdc[0] * 0.35;
    const parallaxY = reduced ? 0 : handStore.cursorNdc[1] * 0.2;

    targetPos.set(roomX + parallaxX, CAMERA_Y + parallaxY, CAMERA_Z);
    easing.damp3(camera.position, targetPos, reduced ? 0.04 : 0.26, delta);
    if (camera.position.distanceToSquared(targetPos) > 1e-6) {
      invalidate();
    }

    lookTarget.set(roomX, 0.1, 0);
    camera.lookAt(lookTarget);
  });

  return null;
}
