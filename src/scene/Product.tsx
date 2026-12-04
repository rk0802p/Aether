import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { easing } from "maath";
import { Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { inputBus } from "../input/inputBus";
import { useUiStore } from "../store/uiStore";
import { Interactable } from "./Interactable";
import { DEFAULT_MATERIAL, MATERIAL_PRESETS, type MaterialPreset } from "./presets";

const MODEL_PATH = "/assets/product.glb";

function applyPresetToClone(
  root: THREE.Object3D,
  preset: MaterialPreset,
  wireframeMode: boolean,
): void {
  root.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    const mat: unknown = child.material;
    if (!(mat instanceof THREE.MeshStandardMaterial)) return;
    mat.wireframe = wireframeMode;
    if (wireframeMode) {
      mat.color.set("#F4C99E");
      mat.emissive.set("#F4C99E");
      mat.emissiveIntensity = 0.25;
      mat.needsUpdate = true;
      return;
    }
    mat.emissive.setHex(0);
    mat.emissiveIntensity = 0;
    if (preset.id !== "original") {
      mat.color.set(preset.color);
      mat.metalness = preset.metalness;
      mat.roughness = preset.roughness;
    } else {
      mat.color.set(preset.color);
    }
    mat.needsUpdate = true;
  });
}

function SneakerModel({
  modelUrl,
  preset,
  wireframeMode,
}: {
  modelUrl: string;
  preset: MaterialPreset;
  wireframeMode: boolean;
}) {
  const { scene } = useGLTF(modelUrl, "/draco/");

  const normalized = useMemo(() => {
    const clone = scene.clone(true);
    // Clone materials so each room instance can vary independently.
    clone.traverse((child) => {
      if (child instanceof THREE.Mesh && child.material instanceof THREE.Material) {
        child.material = child.material.clone();
      }
    });

    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    const scale = 2.1 / maxDim;
    clone.scale.setScalar(scale);
    clone.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
    return clone;
  }, [scene]);

  useEffect(() => {
    applyPresetToClone(normalized, preset, wireframeMode);
  }, [normalized, preset, wireframeMode]);

  return <primitive object={normalized} />;
}

function ProceduralPlaceholder({ preset }: { preset: MaterialPreset }) {
  return (
    <mesh>
      <torusKnotGeometry args={[0.65, 0.2, 96, 24]} />
      <meshStandardMaterial
        color={preset.color}
        metalness={preset.metalness}
        roughness={preset.roughness}
        wireframe
      />
    </mesh>
  );
}

export type ProductProps = {
  position?: [number, number, number];
  interactive?: boolean;
};

/**
 * Compressed glTF hero product (Khronos MaterialsVariantsShoe) supporting
 * pinch-grab, fist-orbit with inertia, two-hand/wheel scale, and material presets.
 */
export function Product({
  position = [0, 0.15, 0],
  interactive = true,
}: ProductProps) {
  const meshGroupRef = useRef<THREE.Group | null>(null);
  const materialIndex = useUiStore((state) => state.materialIndex);
  const customModelUrl = useUiStore((state) => state.customModelUrl);
  const wireframeMode = useUiStore((state) => state.wireframeMode);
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
        case "reset-view":
          s.targetPos.set(position[0], position[1], position[2]);
          s.targetScale = 1;
          s.twoHandRotZ = 0;
          s.velX = 0;
          s.velY = 0;
          if (meshGroupRef.current) {
            meshGroupRef.current.rotation.set(0, 0, 0);
          }
          break;
        default:
          break;
      }
    });

    return unsubscribe;
  }, [interactive, position]);

  useFrame((_, delta) => {
    const group = meshGroupRef.current;
    if (!group) return;
    const s = stateRef.current;

    if (interactive) {
      easing.damp3(group.position, s.targetPos, 0.14, delta);
      easing.damp(group.scale, "x", s.targetScale, 0.15, delta);
      easing.damp(group.scale, "y", s.targetScale, 0.15, delta);
      easing.damp(group.scale, "z", s.targetScale, 0.15, delta);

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
      <Suspense fallback={<ProceduralPlaceholder preset={preset} />}>
        <SneakerModel
          modelUrl={customModelUrl ?? MODEL_PATH}
          preset={preset}
          wireframeMode={wireframeMode}
        />
      </Suspense>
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

useGLTF.preload(MODEL_PATH, "/draco/");
