import { useFrame, useThree } from "@react-three/fiber";
import { useRef } from "react";
import * as THREE from "three";
import { mapCameraPointToNdc } from "../input/mapping";
import { handStore } from "../store/handStore";
import { useUiStore } from "../store/uiStore";

const JOINT_COUNT = 21;
const GHOST_DEPTH = 3.6;

const dummyMatrix = new THREE.Matrix4();
const ndcScratch: [number, number] = [0, 0];
const projVec = new THREE.Vector3();
const dirVec = new THREE.Vector3();
const posVec = new THREE.Vector3();
const scaleVec = new THREE.Vector3(1, 1, 1);
const quat = new THREE.Quaternion();

/**
 * Instanced 3D hand skeleton ghost rendered in front of the camera from
 * preallocated `handStore.ghostLandmarks` with zero per-frame allocations.
 */
export function HandGhost() {
  const meshRef = useRef<THREE.InstancedMesh | null>(null);
  const matRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const { camera } = useThree();

  useFrame(() => {
    const mesh = meshRef.current;
    if (!mesh) return;

    const ui = useUiStore.getState();
    const visible = ui.showHandGhost && handStore.ghostActive;
    mesh.visible = visible;
    if (!visible) return;

    const joints = handStore.ghostLandmarks;
    for (let i = 0; i < JOINT_COUNT; i++) {
      const base = i * 3;
      const rx = joints[base] ?? 0.5;
      const ry = joints[base + 1] ?? 0.5;
      const rz = joints[base + 2] ?? 0;

      mapCameraPointToNdc(rx, ry, undefined, ndcScratch);
      projVec.set(ndcScratch[0], ndcScratch[1], 0.5).unproject(camera);
      dirVec.copy(projVec).sub(camera.position).normalize();
      const depth = GHOST_DEPTH + rz * 1.2;
      posVec.copy(camera.position).addScaledVector(dirVec, depth);

      const s = i === 4 || i === 8 ? 0.032 : 0.022;
      scaleVec.set(s, s, s);
      dummyMatrix.compose(posVec, quat, scaleVec);
      mesh.setMatrixAt(i, dummyMatrix);
    }
    mesh.instanceMatrix.needsUpdate = true;

    if (matRef.current) {
      matRef.current.emissiveIntensity = handStore.isGrabbing ? 1.8 : 0.7;
    }
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, JOINT_COUNT]} visible={false}>
      <sphereGeometry args={[1, 12, 12]} />
      <meshStandardMaterial
        ref={matRef}
        color="#38bdf8"
        emissive="#22d3ee"
        emissiveIntensity={0.7}
        transparent
        opacity={0.75}
      />
    </instancedMesh>
  );
}
