import { Html, useGLTF } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { easing } from "maath";
import { Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { DEFAULT_PRODUCT_ID, getCatalogProduct } from "../config/catalog";
import { inputBus } from "../input/inputBus";
import { useUiStore } from "../store/uiStore";
import { Interactable } from "./Interactable";
import {
  DEFAULT_DRAG_MOTION_PARAMS,
  computeDragMotion,
  decaySpin,
  type DragMotionOutput,
  type DragMotionParams,
} from "./dragMotion";
import { ownsModelResources } from "./productDisposal";
import {
  DEFAULT_MATERIAL,
  MATERIAL_PRESETS,
  resolveMaterialParams,
  type MaterialPreset,
  type OriginalMaterialProps,
} from "./presets";

const ASSET_VER = typeof __ASSET_VERSION__ !== "undefined" ? __ASSET_VERSION__ : "dev";
const MODEL_PATH = `/assets/product.glb?v=${ASSET_VER}`;
const MAX_DELTA_S = 1 / 20;

// Scratch objects to avoid per-frame allocations in useFrame.
const dragOut: DragMotionOutput = {
  leanZ: 0,
  leanX: 0,
  yawRate: 0,
  pitchRate: 0,
};
const dragParams: DragMotionParams = { ...DEFAULT_DRAG_MOTION_PARAMS };

function applyPresetToClone(
  root: THREE.Object3D,
  preset: MaterialPreset,
  wireframeMode: boolean,
  originals: WeakMap<THREE.MeshStandardMaterial, OriginalMaterialProps>,
): void {
  root.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    const mat: unknown = child.material;
    if (!(mat instanceof THREE.MeshStandardMaterial)) return;
    const wireframeChanged = mat.wireframe !== wireframeMode;
    mat.wireframe = wireframeMode;
    if (wireframeMode) {
      mat.color.set("#F4C99E");
      mat.emissive.set("#F4C99E");
      mat.emissiveIntensity = 0.25;
      if (wireframeChanged) mat.needsUpdate = true;
      return;
    }
    mat.emissive.setHex(0);
    mat.emissiveIntensity = 0;
    const resolved = resolveMaterialParams(preset, originals.get(mat));
    mat.color.set(resolved.color);
    mat.metalness = resolved.metalness;
    mat.roughness = resolved.roughness;
    if (mat instanceof THREE.MeshPhysicalMaterial) {
      mat.clearcoat = resolved.clearcoat;
    }
    if (wireframeChanged) mat.needsUpdate = true;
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

  const { normalized, originals } = useMemo(() => {
    const clone = scene.clone(true);
    const captured = new WeakMap<THREE.MeshStandardMaterial, OriginalMaterialProps>();
    // Clone materials so each room instance can vary independently and
    // snapshot original GLB material properties for faithful restoration.
    clone.traverse((child) => {
      if (child instanceof THREE.Mesh && child.material instanceof THREE.Material) {
        const clonedMat = child.material.clone();
        if (clonedMat instanceof THREE.MeshStandardMaterial) {
          captured.set(clonedMat, {
            color: `#${clonedMat.color.getHexString()}`,
            metalness: clonedMat.metalness,
            roughness: clonedMat.roughness,
            clearcoat:
              clonedMat instanceof THREE.MeshPhysicalMaterial
                ? clonedMat.clearcoat
                : 0,
          });
        }
        child.material = clonedMat;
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
    return { normalized: clone, originals: captured };
  }, [scene]);

  useEffect(() => {
    applyPresetToClone(normalized, preset, wireframeMode, originals);
  }, [normalized, preset, wireframeMode, originals]);

  useEffect(() => {
    return () => {
      // Only dispose textures/geometries for ephemeral custom blob models;
      // cloned materials share texture references with the cached default GLTF.
      const disposeShared = ownsModelResources(modelUrl);
      normalized.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return;
        const mats = Array.isArray(child.material)
          ? child.material
          : [child.material];
        for (const m of mats) {
          if (m instanceof THREE.Material) {
            if (disposeShared && m instanceof THREE.MeshStandardMaterial) {
              m.map?.dispose();
              m.normalMap?.dispose();
              m.roughnessMap?.dispose();
              m.metalnessMap?.dispose();
              m.emissiveMap?.dispose();
            }
            m.dispose();
          }
        }
        if (disposeShared && child.geometry instanceof THREE.BufferGeometry) {
          child.geometry.dispose();
        }
      });
      if (disposeShared) {
        useGLTF.clear(modelUrl);
      }
    };
  }, [normalized, modelUrl]);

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

/**
 * 3D-attached hotspot pins rendered inside the product's lean pivot so they
 * follow position, rotation, scale, and drag-lean automatically.
 * Only mounted when the user enables the "Details" toggle in Room 1.
 */
function ProductHotspotPins() {
  const showHotspots = useUiStore((state) => state.showHotspots);
  const activeHotspotId = useUiStore((state) => state.activeHotspotId);
  const roomIndex = useUiStore((state) => state.roomIndex);
  const customModelUrl = useUiStore((state) => state.customModelUrl);
  const setActiveHotspotId = useUiStore((state) => state.setActiveHotspotId);
  const { invalidate } = useThree();

  if (!showHotspots || roomIndex !== 0 || customModelUrl !== null) return null;

  const product = getCatalogProduct(DEFAULT_PRODUCT_ID);

  return (
    <>
      {product.hotspots.map((spot) => {
        const isActive = spot.id === activeHotspotId;
        return (
          <Html
            key={spot.id}
            position={[spot.localPos[0], spot.localPos[1], spot.localPos[2]]}
            center
            zIndexRange={[15, 0]}
          >
            <button
              type="button"
              aria-expanded={isActive}
              aria-label={`Annotation: ${spot.label}`}
              onPointerDown={(e) => {
                e.stopPropagation();
              }}
              onClick={(e) => {
                e.stopPropagation();
                setActiveHotspotId(isActive ? null : spot.id);
                invalidate();
              }}
              className={`group flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border transition focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none ${
                isActive
                  ? "scale-115 border-[var(--color-accent)] bg-[var(--color-accent)] text-[var(--color-ink)] shadow-[0_0_0_6px_rgba(244,201,158,0.22)]"
                  : "border-white/55 bg-[var(--color-glass-dark)]/85 text-[var(--color-paper)] hover:scale-110 hover:border-[var(--color-accent)]"
              }`}
              title={spot.label}
            >
              <span
                className="h-2 w-2 rounded-full bg-current"
                aria-hidden="true"
              />
            </button>
          </Html>
        );
      })}
    </>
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
  const leanPivotRef = useRef<THREE.Group | null>(null);
  const reducedMotionRef = useRef(false);
  const { invalidate } = useThree();
  const materialIndex = useUiStore((state) => state.materialIndex);
  const customModelUrl = useUiStore((state) => state.customModelUrl);
  const wireframeMode = useUiStore((state) => state.wireframeMode);
  const preset = MATERIAL_PRESETS[materialIndex] ?? DEFAULT_MATERIAL;

  const stateRef = useRef({
    targetPos: new THREE.Vector3(position[0], position[1], position[2]),
    grabOffset: new THREE.Vector3(),
    velX: 0,
    velY: 0,
    smoothVx: 0,
    smoothVy: 0,
    dragSpin: 0,
    dragPitchSpin: 0,
    targetScale: 1,
    twoHandRotZ: 0,
    isGrabbed: false,
    isHovered: false,
  });

  useEffect(() => {
    if (!interactive) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedMotionRef.current = mq.matches;
    const onChange = (e: MediaQueryListEvent): void => {
      reducedMotionRef.current = e.matches;
    };
    mq.addEventListener("change", onChange);
    return () => {
      mq.removeEventListener("change", onChange);
    };
  }, [interactive]);

  useEffect(() => {
    if (!interactive) return;
    if (!new URLSearchParams(window.location.search).has("debug")) return;
    const win = window as unknown as {
      __aetherProductDebug?: () => {
        leanZ: number;
        leanX: number;
        yaw: number;
        spin: number;
        posX: number;
        posY: number;
      };
    };
    win.__aetherProductDebug = () => ({
      leanZ: leanPivotRef.current?.rotation.z ?? 0,
      leanX: leanPivotRef.current?.rotation.x ?? 0,
      yaw: meshGroupRef.current?.rotation.y ?? 0,
      spin: stateRef.current.dragSpin,
      posX: meshGroupRef.current?.position.x ?? 0,
      posY: meshGroupRef.current?.position.y ?? 0,
    });
    return () => {
      delete win.__aetherProductDebug;
    };
  }, [interactive]);

  useEffect(() => {
    if (!interactive) return;

    const unsubscribe = inputBus.subscribe((event) => {
      const s = stateRef.current;
      switch (event.type) {
        case "rotate":
          s.velY += event.dx * 38;
          s.velX += event.dy * 38;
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
          s.smoothVx = 0;
          s.smoothVy = 0;
          s.dragSpin = 0;
          s.dragPitchSpin = 0;
          if (meshGroupRef.current) {
            meshGroupRef.current.rotation.set(0, 0, 0);
          }
          if (leanPivotRef.current) {
            leanPivotRef.current.rotation.set(0, 0, 0);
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
    const leanPivot = leanPivotRef.current;
    if (!group) return;
    const dt = Math.min(delta, MAX_DELTA_S);
    const s = stateRef.current;

    if (interactive) {
      const prevX = group.position.x;
      const prevY = group.position.y;
      easing.damp3(group.position, s.targetPos, 0.14, dt);
      easing.damp(group.scale, "x", s.targetScale, 0.15, dt);
      easing.damp(group.scale, "y", s.targetScale, 0.15, dt);
      easing.damp(group.scale, "z", s.targetScale, 0.15, dt);

      const ui = useUiStore.getState();
      const reduced =
        ui.reducedMotionOverride === "on"
          ? true
          : ui.reducedMotionOverride === "off"
            ? false
            : reducedMotionRef.current;
      const dragActive =
        !reduced && ui.dragMotionEnabled && ui.dragMotionStrength > 0;

      // Derive smoothed velocity from damped position (never raw landmarks).
      if (s.isGrabbed && dragActive && dt > 1e-5) {
        const rawVx = (group.position.x - prevX) / dt;
        const rawVy = (group.position.y - prevY) / dt;
        easing.damp(s, "smoothVx", rawVx, 0.06, dt);
        easing.damp(s, "smoothVy", rawVy, 0.06, dt);
      } else {
        easing.damp(s, "smoothVx", 0, 0.08, dt);
        easing.damp(s, "smoothVy", 0, 0.08, dt);
      }

      let targetLeanZ = 0;
      let targetLeanX = 0;
      if (dragActive && s.isGrabbed) {
        dragParams.strength = ui.dragMotionStrength / 100;
        computeDragMotion(s.smoothVx, s.smoothVy, dragParams, dragOut);
        targetLeanZ = dragOut.leanZ;
        targetLeanX = dragOut.leanX;
        s.dragSpin = dragOut.yawRate;
        s.dragPitchSpin = dragOut.pitchRate;
      } else if (!dragActive) {
        s.dragSpin = 0;
        s.dragPitchSpin = 0;
        s.smoothVx = 0;
        s.smoothVy = 0;
      }

      if (leanPivot) {
        easing.damp(leanPivot.rotation, "z", targetLeanZ, 0.18, dt);
        easing.damp(leanPivot.rotation, "x", targetLeanX, 0.18, dt);
      }

      // Demand mode: idle scene is intentionally static across all 3 rooms;
      // rotation only advances from user inertia / orbit / drag-spin events.
      group.rotation.y += (s.velY + s.dragSpin) * dt;
      group.rotation.x += (s.velX + s.dragPitchSpin) * dt;
      easing.damp(group.rotation, "z", -s.twoHandRotZ, 0.15, dt);

      const decay = Math.exp(-3.2 * dt);
      s.velX *= decay;
      s.velY *= decay;
      if (!s.isGrabbed) {
        s.dragSpin = decaySpin(
          s.dragSpin,
          dt,
          DEFAULT_DRAG_MOTION_PARAMS.spinDecayPerSec,
        );
        if (Math.abs(s.dragSpin) < 1e-4) {
          s.dragSpin = 0;
        }
        s.dragPitchSpin = decaySpin(
          s.dragPitchSpin,
          dt,
          DEFAULT_DRAG_MOTION_PARAMS.spinDecayPerSec,
        );
        if (Math.abs(s.dragPitchSpin) < 1e-4) {
          s.dragPitchSpin = 0;
        }
      }

      const leanMoving =
        leanPivot !== null &&
        (Math.abs(leanPivot.rotation.z - targetLeanZ) > 1e-4 ||
          Math.abs(leanPivot.rotation.x - targetLeanX) > 1e-4);

      const moving =
        Math.abs(s.velX) > 1e-3 ||
        Math.abs(s.velY) > 1e-3 ||
        Math.abs(s.dragSpin) > 1e-3 ||
        Math.abs(s.dragPitchSpin) > 1e-3 ||
        Math.abs(s.smoothVx) > 1e-3 ||
        Math.abs(s.smoothVy) > 1e-3 ||
        leanMoving ||
        group.position.distanceToSquared(s.targetPos) > 1e-6 ||
        Math.abs(group.scale.x - s.targetScale) > 1e-4 ||
        Math.abs(group.rotation.z + s.twoHandRotZ) > 1e-4;
      if (moving) {
        invalidate();
      }
    }
  });

  const content = (
    <group
      ref={meshGroupRef}
      position={interactive ? [0, 0, 0] : position}
    >
      <group ref={leanPivotRef}>
        <Suspense fallback={<ProceduralPlaceholder preset={preset} />}>
          <SneakerModel
            modelUrl={customModelUrl ?? MODEL_PATH}
            preset={preset}
            wireframeMode={wireframeMode}
          />
        </Suspense>
        {interactive && <ProductHotspotPins />}
      </group>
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
        // New grab cancels any leftover drag spin momentum.
        stateRef.current.dragSpin = 0;
        stateRef.current.dragPitchSpin = 0;
        stateRef.current.smoothVx = 0;
        stateRef.current.smoothVy = 0;
        stateRef.current.grabOffset.copy(group.position).sub(worldPoint);
        invalidate();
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
        invalidate();
      }}
      onGrabEnd={() => {
        stateRef.current.isGrabbed = false;
        invalidate();
      }}
    >
      {content}
    </Interactable>
  );
}

useGLTF.preload(MODEL_PATH, "/draco/");
