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

function hasSceneUiChange(
  state: ReturnType<typeof useUiStore.getState>,
  prev: ReturnType<typeof useUiStore.getState>,
): boolean {
  return (
    state.roomIndex !== prev.roomIndex ||
    state.materialIndex !== prev.materialIndex ||
    state.lightingIndex !== prev.lightingIndex ||
    state.qualityTier !== prev.qualityTier ||
    state.wireframeMode !== prev.wireframeMode ||
    state.customModelUrl !== prev.customModelUrl ||
    state.activeHotspotId !== prev.activeHotspotId ||
    state.showHotspots !== prev.showHotspots ||
    state.dragMotionEnabled !== prev.dragMotionEnabled ||
    state.dragMotionStrength !== prev.dragMotionStrength ||
    state.reducedMotionOverride !== prev.reducedMotionOverride ||
    state.showHandGhost !== prev.showHandGhost
  );
}

function DemandInvalidator({
  activeRef,
}: {
  activeRef: React.RefObject<boolean>;
}) {
  const { invalidate } = useThree();
  const activeUntilRef = useRef(0);
  const invalidateCountRef = useRef(0);
  const isDebugRef = useRef(false);
  const lastSeenFrameMsRef = useRef(handStore.lastFrameMs);
  const lastHoverXRef = useRef(Number.NaN);
  const lastHoverYRef = useRef(Number.NaN);

  useEffect(() => {
    const isDebug = new URLSearchParams(window.location.search).has("debug");
    isDebugRef.current = isDebug;
    const requestInvalidate = (): void => {
      if (isDebug) invalidateCountRef.current += 1;
      invalidate();
    };
    const bump = (durationMs: number): void => {
      activeUntilRef.current = Math.max(
        activeUntilRef.current,
        performance.now() + durationMs,
      );
      activeRef.current = true;
      requestInvalidate();
    };

    const win = window as unknown as {
      __aetherPerfDebug?: () => {
        renderedFrames: number;
        invalidateCalls: number;
        active: boolean;
      };
    };
    if (isDebug) {
      win.__aetherPerfDebug = () => ({
        renderedFrames: handStore.renderedFrames,
        invalidateCalls: invalidateCountRef.current,
        active: activeRef.current,
      });
    }

    const unsubBus = inputBus.subscribe((event) => {
      if (event.type === "hover") {
        const dx = event.ndc[0] - lastHoverXRef.current;
        const dy = event.ndc[1] - lastHoverYRef.current;
        if (Math.abs(dx) < 1e-4 && Math.abs(dy) < 1e-4) return;
        lastHoverXRef.current = event.ndc[0];
        lastHoverYRef.current = event.ndc[1];
        bump(200);
      } else if (event.type === "grab-move") {
        bump(200);
      } else if (event.type === "tracking") {
        requestInvalidate();
      } else {
        bump(450);
      }
    });
    const unsubUi = useUiStore.subscribe((state, prev) => {
      if (hasSceneUiChange(state, prev)) {
        bump(500);
      }
    });
    // Initial warmup frames so environment & lighting settle immediately.
    bump(1000);

    return () => {
      if (isDebug) delete win.__aetherPerfDebug;
      unsubBus();
      unsubUi();
    };
  }, [activeRef, invalidate]);

  useFrame(() => {
    handStore.renderedFrames += 1;
    const hasNewTrackingFrame =
      handStore.lastFrameMs !== lastSeenFrameMsRef.current;
    if (hasNewTrackingFrame) {
      lastSeenFrameMsRef.current = handStore.lastFrameMs;
    }
    const active =
      performance.now() < activeUntilRef.current ||
      handStore.isGrabbing ||
      hasNewTrackingFrame;
    activeRef.current = active;
    if (active) {
      if (isDebugRef.current) invalidateCountRef.current += 1;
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
      data-scene-stage="true"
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
