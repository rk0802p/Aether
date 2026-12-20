import { useFrame, useThree } from "@react-three/fiber";
import { easing } from "maath";
import { useRef, useState } from "react";
import * as THREE from "three";
import { handStore } from "../store/handStore";
import { useUiStore } from "../store/uiStore";
import { ROOM_SPACING } from "./CameraRig";
import { Interactable } from "./Interactable";
import { LIGHTING_PRESETS, MATERIAL_PRESETS } from "./presets";
import { Product } from "./Product";

const MAX_DELTA_S = 1 / 20;

function SwatchOrb({
  index,
  position,
  color,
  metalness,
  roughness,
  selected,
  onSelect,
}: {
  index: number;
  position: [number, number, number];
  color: string;
  metalness: number;
  roughness: number;
  selected: boolean;
  onSelect: (index: number) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const meshRef = useRef<THREE.Mesh | null>(null);
  const { invalidate } = useThree();

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dt = Math.min(delta, MAX_DELTA_S);
    const target = hovered ? 1.25 : selected ? 1.15 : 1.0;
    easing.damp(mesh.scale, "x", target, 0.1, dt);
    easing.damp(mesh.scale, "y", target, 0.1, dt);
    easing.damp(mesh.scale, "z", target, 0.1, dt);
    if (Math.abs(mesh.scale.x - target) > 1e-3) {
      invalidate();
    }
  });

  return (
    <Interactable
      position={position}
      onHoverChange={setHovered}
      onSelect={() => {
        onSelect(index);
      }}
    >
      <mesh ref={meshRef}>
        <sphereGeometry args={[0.28, 32, 32]} />
        <meshStandardMaterial
          color={color}
          metalness={metalness}
          roughness={roughness}
        />
      </mesh>
      {selected && (
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -0.35, 0]}>
          <ringGeometry args={[0.22, 0.28, 32]} />
          <meshBasicMaterial color="#F4C99E" side={THREE.DoubleSide} />
        </mesh>
      )}
    </Interactable>
  );
}

function LightHandle({ roomX }: { roomX: number }) {
  const meshRef = useRef<THREE.Mesh | null>(null);
  const { invalidate } = useThree();
  const [hovered, setHovered] = useState(false);
  const grabbedRef = useRef(false);
  const targetRef = useRef(new THREE.Vector3(1.5, 1.1, 0.8));

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dt = Math.min(delta, MAX_DELTA_S);
    easing.damp3(mesh.position, targetRef.current, 0.12, dt);
    const scale = grabbedRef.current ? 1.3 : hovered ? 1.18 : 1.0;
    easing.damp(mesh.scale, "x", scale, 0.1, dt);
    easing.damp(mesh.scale, "y", scale, 0.1, dt);
    easing.damp(mesh.scale, "z", scale, 0.1, dt);
    if (
      mesh.position.distanceToSquared(targetRef.current) > 1e-6 ||
      Math.abs(mesh.scale.x - scale) > 1e-3
    ) {
      invalidate();
    }
  });

  return (
    <Interactable
      onHoverChange={setHovered}
      onGrabStart={() => {
        grabbedRef.current = true;
      }}
      onGrabMove={(worldPoint) => {
        if (!grabbedRef.current) return;
        const localX = THREE.MathUtils.clamp(worldPoint.x - roomX, -2.2, 2.2);
        const localY = THREE.MathUtils.clamp(worldPoint.y, -0.6, 1.8);
        targetRef.current.set(localX, localY, 0.8);
        handStore.lightPos[0] = localX * 2;
        handStore.lightPos[1] = localY * 2 + 1.5;
      }}
      onGrabEnd={() => {
        grabbedRef.current = false;
      }}
    >
      <mesh ref={meshRef} position={[1.5, 1.1, 0.8]}>
        <icosahedronGeometry args={[0.24, 2]} />
        <meshStandardMaterial
          color="#FFE2B8"
          emissive="#F4C99E"
          emissiveIntensity={hovered || grabbedRef.current ? 1.8 : 1.0}
          roughness={0.2}
        />
        <mesh>
          <ringGeometry args={[0.32, 0.34, 48]} />
          <meshBasicMaterial
            color="#F4C99E"
            transparent
            opacity={hovered || grabbedRef.current ? 0.65 : 0.3}
            side={THREE.DoubleSide}
          />
        </mesh>
      </mesh>
    </Interactable>
  );
}

const TICK_ANGLES = Array.from({ length: 12 }, (_, i) => (i * Math.PI) / 6);

function Pedestal({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      {/* Outer precision hairline ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.32, 1.345, 72]} />
        <meshBasicMaterial color="#F6EFE6" transparent opacity={0.22} />
      </mesh>
      {/* Inner calibration ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]}>
        <ringGeometry args={[1.02, 1.032, 64]} />
        <meshBasicMaterial color="#F6EFE6" transparent opacity={0.1} />
      </mesh>
      {/* 12 radial degree ticks (cardinal ticks accented in warm gold) */}
      {TICK_ANGLES.map((angle, idx) => {
        const isCardinal = idx % 3 === 0;
        const radius = 1.24;
        return (
          <mesh
            key={angle}
            position={[Math.cos(angle) * radius, 0.004, Math.sin(angle) * radius]}
            rotation={[-Math.PI / 2, 0, -angle]}
          >
            <planeGeometry args={[isCardinal ? 0.1 : 0.055, isCardinal ? 0.018 : 0.01]} />
            <meshBasicMaterial
              color={isCardinal ? "#F4C99E" : "#F6EFE6"}
              transparent
              opacity={isCardinal ? 0.55 : 0.22}
            />
          </mesh>
        );
      })}
      {/* Soft layered contact shadow */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]}>
        <circleGeometry args={[1.22, 48]} />
        <meshBasicMaterial color="#090B16" transparent opacity={0.28} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.006, 0]}>
        <circleGeometry args={[0.88, 48]} />
        <meshBasicMaterial color="#090B16" transparent opacity={0.38} />
      </mesh>
    </group>
  );
}

/**
 * Three side-by-side showcase rooms along the X axis:
 * 1. Showroom (x = 0): Hero product exploration (grab, fist-orbit, two-hand scale)
 * 2. Materials (x = 8): Material swatch selection
 * 3. Studio (x = 16): Movable light handle and lighting presets
 */
export function Rooms() {
  const materialIndex = useUiStore((state) => state.materialIndex);
  const lightingIndex = useUiStore((state) => state.lightingIndex);
  const setMaterialIndex = useUiStore((state) => state.setMaterialIndex);
  const setLightingIndex = useUiStore((state) => state.setLightingIndex);

  return (
    <>
      {/* Room 1: Showroom */}
      <group position={[0, 0, 0]}>
        <Product position={[0, 0.15, 0]} interactive />
        <Pedestal position={[0, -1.35, 0]} />
      </group>

      {/* Room 2: Materials */}
      <group position={[ROOM_SPACING, 0, 0]}>
        <group scale={0.72}>
          <Product position={[0, 0.65, 0]} interactive={false} />
        </group>
        {MATERIAL_PRESETS.map((preset, i) => {
          const offset = (i - (MATERIAL_PRESETS.length - 1) / 2) * 0.95;
          return (
            <SwatchOrb
              key={preset.id}
              index={i}
              position={[offset, -0.95, 0.4]}
              color={preset.color}
              metalness={preset.metalness}
              roughness={preset.roughness}
              selected={materialIndex === i}
              onSelect={setMaterialIndex}
            />
          );
        })}
        <Pedestal position={[0, -1.35, 0]} />
      </group>

      {/* Room 3: Studio */}
      <group position={[ROOM_SPACING * 2, 0, 0]}>
        <group scale={0.78}>
          <Product position={[0, 0.45, 0]} interactive={false} />
        </group>
        <LightHandle roomX={ROOM_SPACING * 2} />
        {LIGHTING_PRESETS.map((preset, i) => {
          const offset = (i - (LIGHTING_PRESETS.length - 1) / 2) * 1.1;
          return (
            <SwatchOrb
              key={preset.id}
              index={i}
              position={[offset, -0.95, 0.4]}
              color={preset.keyColor}
              metalness={0.3}
              roughness={0.2}
              selected={lightingIndex === i}
              onSelect={setLightingIndex}
            />
          );
        })}
        <Pedestal position={[0, -1.35, 0]} />
      </group>
    </>
  );
}
