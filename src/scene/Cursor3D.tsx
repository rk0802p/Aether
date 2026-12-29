import { useFrame, useThree } from "@react-three/fiber";
import { easing } from "maath";
import { useRef } from "react";
import * as THREE from "three";
import { computeLookahead } from "../input/lookahead";
import { handStore } from "../store/handStore";
import { useUiStore } from "../store/uiStore";

const CURSOR_DEPTH = 3.2;
const MAX_DELTA_S = 1 / 20;
const lookaheadScratch: [number, number] = [0, 0];
const ndcScratch = new THREE.Vector3();
const dirScratch = new THREE.Vector3();
const targetWorld = new THREE.Vector3();
const colorSky = new THREE.Color("#6F96F0");
const colorAccent = new THREE.Color("#F4C99E");
const colorHover = new THREE.Color("#F6EFE6");

/**
 * 3D spatial cursor that applies visual lookahead strictly to the drawn mesh
 * while Interactable hit-testing and select always use the filtered, non-predicted
 * `handStore.cursorNdc` point. Single OneEuro smoothing stage (no position damp3).
 */
export function Cursor3D() {
  const groupRef = useRef<THREE.Group | null>(null);
  const ringMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const dwellRef = useRef<THREE.Mesh | null>(null);
  const prevPoseRef = useRef({
    nx: Number.NaN,
    ny: Number.NaN,
    cx: Number.NaN,
    cy: Number.NaN,
    cz: Number.NaN,
    qx: Number.NaN,
    qy: Number.NaN,
    qz: Number.NaN,
    qw: Number.NaN,
  });
  const { camera, invalidate } = useThree();

  useFrame((_, delta) => {
    const group = groupRef.current;
    if (!group) return;
    const dt = Math.min(delta, MAX_DELTA_S);

    const lookaheadMs = useUiStore.getState().lookaheadMs;
    computeLookahead(
      handStore.cursorNdc[0],
      handStore.cursorNdc[1],
      handStore.cursorVelNdc[0],
      handStore.cursorVelNdc[1],
      lookaheadMs,
      lookaheadMs > 0,
      lookaheadScratch,
    );

    const prev = prevPoseRef.current;
    const nx = lookaheadScratch[0];
    const ny = lookaheadScratch[1];
    const cx = camera.position.x;
    const cy = camera.position.y;
    const cz = camera.position.z;
    const qx = camera.quaternion.x;
    const qy = camera.quaternion.y;
    const qz = camera.quaternion.z;
    const qw = camera.quaternion.w;

    if (
      nx !== prev.nx ||
      ny !== prev.ny ||
      cx !== prev.cx ||
      cy !== prev.cy ||
      cz !== prev.cz ||
      qx !== prev.qx ||
      qy !== prev.qy ||
      qz !== prev.qz ||
      qw !== prev.qw
    ) {
      prev.nx = nx;
      prev.ny = ny;
      prev.cx = cx;
      prev.cy = cy;
      prev.cz = cz;
      prev.qx = qx;
      prev.qy = qy;
      prev.qz = qz;
      prev.qw = qw;
      ndcScratch.set(nx, ny, 0.5);
      ndcScratch.unproject(camera);
      dirScratch.copy(ndcScratch).sub(camera.position).normalize();
      targetWorld.copy(camera.position).addScaledVector(dirScratch, CURSOR_DEPTH);
      group.position.copy(targetWorld);
      group.quaternion.copy(camera.quaternion);
    }

    const targetScale = handStore.isGrabbing
      ? 0.65
      : handStore.isHovering
        ? 1.25
        : 1.0;
    easing.damp(group.scale, "x", targetScale, 0.08, dt);
    easing.damp(group.scale, "y", targetScale, 0.08, dt);
    easing.damp(group.scale, "z", targetScale, 0.08, dt);

    let needsMoreFrames = Math.abs(group.scale.x - targetScale) > 1e-3;
    if (ringMatRef.current) {
      const targetColor = handStore.isGrabbing
        ? colorAccent
        : handStore.isHovering
          ? colorHover
          : colorSky;
      ringMatRef.current.color.lerp(targetColor, Math.min(1, dt * 12));
      if (
        Math.abs(ringMatRef.current.color.r - targetColor.r) > 1e-3 ||
        Math.abs(ringMatRef.current.color.g - targetColor.g) > 1e-3 ||
        Math.abs(ringMatRef.current.color.b - targetColor.b) > 1e-3
      ) {
        needsMoreFrames = true;
      }
    }
    if (needsMoreFrames) {
      invalidate();
    }

    if (dwellRef.current) {
      const p = handStore.dwellProgress;
      dwellRef.current.visible = p > 0.02;
      dwellRef.current.scale.setScalar(Math.max(0.01, p));
    }
  });

  return (
    <group ref={groupRef}>
      <mesh>
        <ringGeometry args={[0.065, 0.085, 32]} />
        <meshBasicMaterial
          ref={ringMatRef}
          color="#6F96F0"
          transparent
          opacity={0.9}
          depthTest={false}
        />
      </mesh>
      <mesh ref={dwellRef} visible={false}>
        <ringGeometry args={[0.036, 0.06, 32]} />
        <meshBasicMaterial
          color="#F4C99E"
          transparent
          opacity={0.8}
          depthTest={false}
        />
      </mesh>
    </group>
  );
}
