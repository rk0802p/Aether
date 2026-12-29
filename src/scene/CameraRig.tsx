import { useFrame, useThree } from "@react-three/fiber";
import { easing } from "maath";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { handStore } from "../store/handStore";
import { useUiStore } from "../store/uiStore";
import {
  computeResponsiveCameraZ,
  DEFAULT_CAMERA_FOV_DEG,
  DEFAULT_CAMERA_Z,
} from "./cameraMath";

export const ROOM_SPACING = 8;
const CAMERA_Y = 0.5;
const MAX_DELTA_S = 1 / 20;

const targetPos = new THREE.Vector3(0, CAMERA_Y, DEFAULT_CAMERA_Z);
const lookTarget = new THREE.Vector3(0, 0.1, 0);

/**
 * Eased room-to-room camera dolly with subtle cursor parallax and responsive
 * aspect-aware distance framing so products and swatches fit on portrait screens.
 * Respects `prefers-reduced-motion` by disabling parallax and shortening damping.
 */
export function CameraRig() {
  const { camera, invalidate, size } = useThree();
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
    const dt = Math.min(delta, MAX_DELTA_S);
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
    const aspect = size.width / Math.max(size.height, 1);
    const fov =
      camera instanceof THREE.PerspectiveCamera
        ? camera.fov
        : DEFAULT_CAMERA_FOV_DEG;
    const baseZ = computeResponsiveCameraZ(aspect, fov);
    const hotspotFocused =
      ui.roomIndex === 0 && ui.showHotspots && ui.activeHotspotId !== null;
    const cameraZ = hotspotFocused ? baseZ * 0.78 : baseZ;

    targetPos.set(roomX + parallaxX, CAMERA_Y + parallaxY, cameraZ);
    easing.damp3(camera.position, targetPos, reduced ? 0.04 : 0.26, dt);
    if (camera.position.distanceToSquared(targetPos) > 1e-6) {
      invalidate();
    }

    lookTarget.set(roomX, 0.1, 0);
    camera.lookAt(lookTarget);
  });

  return null;
}
