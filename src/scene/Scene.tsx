import { Environment, Lightformer } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import type * as THREE from "three";
import { inputBus } from "../input/inputBus";
import {
  evaluateQualityTier,
  getTierDpr,
  shouldSampleQualityDelta,
} from "../lib/adaptiveQuality";
import { handStore } from "../store/handStore";
import { useUiStore } from "../store/uiStore";
import { CameraRig, ROOM_SPACING } from "./CameraRig";
import { Cursor3D } from "./Cursor3D";
import { HandGhost } from "./HandGhost";
import { DEFAULT_LIGHTING, LIGHTING_PRESETS } from "./presets";
import { Rooms } from "./Rooms";

function DemandInvalidator({
  activeRef,
}: {
  activeRef: React.RefObject<boolean>;
}) {
  const { invalidate } = useThree();
  const activeUntilRef = useRef(0);

  useEffect(() => {
    const bump = (durationMs = 800): void => {
      activeUntilRef.current = Math.max(
        activeUntilRef.current,
        performance.now() + durationMs,
      );
      activeRef.current = true;
      invalidate();
    };

    const unsubBus = inputBus.subscribe(() => {
      bump(600);
    });
    const unsubUi = useUiStore.subscribe(() => {
      bump(900);
    });
    // Initial warmup frames so environment & lighting settle immediately.
    bump(1200);

    return () => {
      unsubBus();
      unsubUi();
    };
  }, [activeRef, invalidate]);

  useFrame(() => {
    handStore.renderedFrames += 1;
    const active =
      performance.now() < activeUntilRef.current ||
      handStore.isGrabbing ||
      handStore.ghostActive;
    activeRef.current = active;
    if (active) {
      invalidate();
    }
  });

  return null;
}

function DynamicLights() {
  const keyLightRef = useRef<THREE.PointLight | null>(null);
  const lightingIndex = useUiStore((state) => state.lightingIndex);
  const preset = LIGHTING_PRESETS[lightingIndex] ?? DEFAULT_LIGHTING;

  useFrame(() => {
    const light = keyLightRef.current;
    if (!light) return;
    const roomX = useUiStore.getState().roomIndex * ROOM_SPACING;
    light.position.set(
      roomX + handStore.lightPos[0],
      handStore.lightPos[1],
      handStore.lightPos[2],
    );
  });

  return (
    <>
      <ambientLight intensity={0.35} />
      <pointLight
        ref={keyLightRef}
        position={[3, 4, 4]}
        intensity={preset.intensity * 18}
        distance={24}
        decay={2}
        color={preset.keyColor}
      />
      <directionalLight
        position={[-4, -2, 3]}
        intensity={0.9}
        color={preset.fillColor}
      />
      <directionalLight
        position={[0, 3.5, -5]}
        intensity={1.15}
        color="#A9C2FF"
      />
    </>
  );
}

function AdaptiveQualityMonitor({
  activeRef,
}: {
  activeRef: React.RefObject<boolean>;
}) {
  const accMsRef = useRef(0);
  const frameCountRef = useRef(0);
  const windowStartRef = useRef(0);
  const lastChangeRef = useRef(0);

  useFrame((_, delta) => {
    const deltaMs = delta * 1000;
    const now = performance.now();
    if (!shouldSampleQualityDelta(deltaMs, activeRef.current)) {
      return;
    }
    if (windowStartRef.current === 0) {
      windowStartRef.current = now;
      lastChangeRef.current = now;
    }
    accMsRef.current += deltaMs;
    frameCountRef.current += 1;

    if (now - windowStartRef.current >= 2000 && frameCountRef.current >= 10) {
      const avgMs = accMsRef.current / frameCountRef.current;
      const current = useUiStore.getState().qualityTier;
      const decision = evaluateQualityTier(
        current,
        avgMs,
        now,
        lastChangeRef.current,
      );
      if (decision.changed) {
        lastChangeRef.current = now;
        useUiStore.getState().setQualityTier(decision.tier);
      }
      accMsRef.current = 0;
      frameCountRef.current = 0;
      windowStartRef.current = now;
    }
  });

  return null;
}

/**
 * Main React Three Fiber scene: procedural studio environment, dynamic lighting,
 * three-room showcase, eased CameraRig, adaptive quality, and 3D spatial cursor.
 */
export function Scene() {
  const qualityTier = useUiStore((state) => state.qualityTier);
  const envRes = qualityTier === "low" ? 64 : 128;
  const demandActiveRef = useRef(true);

  return (
    <div
      role="region"
      className="fixed inset-0 z-0 h-full w-full"
      aria-label="Interactive 3D product showcase across Showroom, Materials, and Studio rooms"
    >
      <Canvas
        frameloop="demand"
        dpr={getTierDpr(qualityTier)}
        camera={{ fov: 45, near: 0.1, far: 100, position: [0, 0.5, 5.2] }}
        gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      >
        <DemandInvalidator activeRef={demandActiveRef} />
        <AdaptiveQualityMonitor activeRef={demandActiveRef} />
        <DynamicLights />
        <Environment resolution={envRes}>
          <Lightformer
            form="rect"
            intensity={2.2}
            position={[0, 4, 3]}
            scale={[8, 3, 1]}
            rotation={[Math.PI / 3, 0, 0]}
          />
          <Lightformer
            form="circle"
            intensity={1.4}
            position={[-5, 1, 2]}
            scale={3}
            color="#38bdf8"
          />
          <Lightformer
            form="rect"
            intensity={1.0}
            position={[5, -1, 2]}
            scale={[4, 4, 1]}
            color="#f8fafc"
          />
        </Environment>

        <CameraRig />
        <Rooms />
        <HandGhost />
        <Cursor3D />
      </Canvas>
    </div>
  );
}
