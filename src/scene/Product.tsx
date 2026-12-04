import { useFrame } from "@react-three/fiber";
import { easing } from "maath";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { inputBus } from "../input/inputBus";
import { useUiStore } from "../store/uiStore";
import { Interactable } from "./Interactable";
import { DEFAULT_MATERIAL, MATERIAL_PRESETS } from "./presets";

export type ProductProps = {
  position?: [number, number, number];
  interactive?: boolean;
};

/**
 * Procedural hero product (sculpted torus-knot + orbital ring) supporting
 * pinch-grab, fist-orbit with inertia, two-hand/wheel scale, and live material presets.
 */
export function Product({
  position = [0, 0.15, 0],
  interactive = true,
}: ProductProps) {
  const meshGroupRef = useRef<THREE.Group | null>(null);
  const materialIndex = useUiStore((state) => state.materialIndex);
  const preset = MATERIAL_PRESETS[materialIndex] ?? DEFAULT_MATERIAL;

  const stateRef = useRef({
    targetPos: new THREE.Vector3(position[0], position[1], position[2]),
    grabOffset: new THREE.Vector3(),
    velX: 0,
    velY: 0,
    targetScale: 1,
    twoHandRotZ: 0,
    isGrabbed: false,
    isHovered: false,
  });

  useEffect(() => {
    if (!interactive) return;

    const unsubscribe = inputBus.subscribe((event) => {
      const s = stateRef.current;
      switch (event.type) {
        case "rotate":
          s.velY += event.dx * 12;
          s.velX += event.dy * 12;
          break;
        case "scale":
          s.targetScale = event.factor;
          s.twoHandRotZ = event.rotateRad;
          break;
        default:
          break;
      }
    });

    return unsubscribe;
  }, [interactive]);

  useFrame((_, delta) => {
    const group = meshGroupRef.current;
    if (!group) return;
    const s = stateRef.current;

    if (interactive) {
      easing.damp3(group.position, s.targetPos, 0.14, delta);
      easing.damp(group.scale, "x", s.targetScale, 0.15, delta);
      easing.damp(group.scale, "y", s.targetScale, 0.15, delta);
      easing.damp(group.scale, "z", s.targetScale, 0.15, delta);

      // Apply fist angular velocity with exponential inertia decay + gentle idle spin.
      group.rotation.y += s.velY * delta + 0.18 * delta;
      group.rotation.x += s.velX * delta;
      easing.damp(group.rotation, "z", -s.twoHandRotZ, 0.15, delta);

      const decay = Math.exp(-4.5 * delta);
      s.velX *= decay;
      s.velY *= decay;
    } else {
      group.rotation.y += 0.25 * delta;
    }
  });

  const content = (
    <group
      ref={meshGroupRef}
      position={interactive ? [0, 0, 0] : position}
    >
      <mesh>
        <torusKnotGeometry args={[0.7, 0.23, 160, 32]} />
        <meshPhysicalMaterial
          color={preset.color}
          metalness={preset.metalness}
          roughness={preset.roughness}
          clearcoat={preset.clearcoat}
          clearcoatRoughness={0.12}
        />
      </mesh>
      <mesh rotation={[Math.PI / 3, 0.3, 0]}>
        <torusGeometry args={[1.18, 0.022, 16, 96]} />
        <meshStandardMaterial
          color="#94a3b8"
          metalness={0.85}
          roughness={0.25}
        />
      </mesh>
    </group>
  );

  if (!interactive) {
    return content;
  }

  return (
    <Interactable
      position={[0, 0, 0]}
      onHoverChange={(hovered) => {
        stateRef.current.isHovered = hovered;
      }}
      onGrabStart={(worldPoint) => {
        const group = meshGroupRef.current;
        if (!group) return;
        stateRef.current.isGrabbed = true;
        stateRef.current.grabOffset.copy(group.position).sub(worldPoint);
      }}
      onGrabMove={(worldPoint) => {
        if (!stateRef.current.isGrabbed) return;
        stateRef.current.targetPos
          .copy(worldPoint)
          .add(stateRef.current.grabOffset);
        stateRef.current.targetPos.x = THREE.MathUtils.clamp(
          stateRef.current.targetPos.x,
          -2.4,
          2.4,
        );
        stateRef.current.targetPos.y = THREE.MathUtils.clamp(
          stateRef.current.targetPos.y,
          -1.2,
          1.6,
        );
      }}
      onGrabEnd={() => {
        stateRef.current.isGrabbed = false;
      }}
    >
      {content}
    </Interactable>
  );
}
