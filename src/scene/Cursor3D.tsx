import { useFrame, useThree } from "@react-three/fiber";
import { easing } from "maath";
import { useRef } from "react";
import * as THREE from "three";
import { computeLookahead } from "../input/lookahead";
import { handStore } from "../store/handStore";
import { useUiStore } from "../store/uiStore";

const CURSOR_DEPTH = 3.2;
const lookaheadScratch: [number, number] = [0, 0];
const ndcScratch = new THREE.Vector3();
const dirScratch = new THREE.Vector3();
const targetWorld = new THREE.Vector3();
const colorCyan = new THREE.Color("#22d3ee");
const colorAmber = new THREE.Color("#fbbf24");
const colorHover = new THREE.Color("#a5f3fc");

/**
 * 3D spatial cursor that tracks `handStore.cursorNdc`, tightens on pinch/grab,
 * highlights on hover, and scales an inner dwell indicator.
 */
export function Cursor3D() {
  const groupRef = useRef<THREE.Group | null>(null);
  const ringMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const dwellRef = useRef<THREE.Mesh | null>(null);
  const { camera } = useThree();

  useFrame((_, delta) => {
    const group = groupRef.current;
    if (!group) return;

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

    ndcScratch.set(lookaheadScratch[0], lookaheadScratch[1], 0.5);
    ndcScratch.unproject(camera);
    dirScratch.copy(ndcScratch).sub(camera.position).normalize();
    targetWorld.copy(camera.position).addScaledVector(dirScratch, CURSOR_DEPTH);

    easing.damp3(group.position, targetWorld, 0.05, delta);
    group.quaternion.copy(camera.quaternion);

    const targetScale = handStore.isGrabbing
      ? 0.65
      : handStore.isHovering
        ? 1.25
        : 1.0;
    easing.damp(group.scale, "x", targetScale, 0.08, delta);
    easing.damp(group.scale, "y", targetScale, 0.08, delta);
    easing.damp(group.scale, "z", targetScale, 0.08, delta);

    if (ringMatRef.current) {
      const targetColor = handStore.isGrabbing
        ? colorAmber
        : handStore.isHovering
          ? colorHover
          : colorCyan;
      ringMatRef.current.color.lerp(targetColor, Math.min(1, delta * 12));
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
          color="#22d3ee"
          transparent
          opacity={0.9}
          depthTest={false}
        />
      </mesh>
      <mesh ref={dwellRef} visible={false}>
        <circleGeometry args={[0.055, 32]} />
        <meshBasicMaterial
          color="#22d3ee"
          transparent
          opacity={0.45}
          depthTest={false}
        />
      </mesh>
    </group>
  );
}
