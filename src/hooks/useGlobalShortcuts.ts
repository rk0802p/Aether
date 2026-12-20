import { useEffect } from "react";
import { playSfx } from "../audio/sfx";
import { inputBus } from "../input/inputBus";
import { attachMouseFallback } from "../input/mouseFallback";
import { LIGHTING_PRESETS, MATERIAL_PRESETS } from "../scene/presets";
import { handStore } from "../store/handStore";
import { useUiStore } from "../store/uiStore";

/**
 * Bridges normalized InputBus events to `handStore`, `useUiStore`, and SFX,
 * and attaches the pointer/wheel/keyboard fallback onto the stage element.
 */
export function useGlobalShortcuts(
  stageRef: React.RefObject<HTMLDivElement | null>,
  onHandDetectedChange: (detected: boolean) => void,
  onCleanup: () => void,
): void {
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    let lastCursorMs = performance.now();
    const updateCursor = (ndc: readonly [number, number]): void => {
      const now = performance.now();
      const dtSec = Math.max((now - lastCursorMs) / 1000, 0.008);
      lastCursorMs = now;
      handStore.cursorVelNdc[0] = (ndc[0] - handStore.cursorNdc[0]) / dtSec;
      handStore.cursorVelNdc[1] = (ndc[1] - handStore.cursorNdc[1]) / dtSec;
      // Keep handStore.cursorNdc as the filtered, NON-predicted point for hit-testing & select.
      handStore.cursorNdc[0] = ndc[0];
      handStore.cursorNdc[1] = ndc[1];
    };

    const unsubscribeBus = inputBus.subscribe((event) => {
      const ui = useUiStore.getState();
      switch (event.type) {
        case "hover":
        case "grab-move":
          updateCursor(event.ndc);
          break;
        case "select":
          updateCursor(event.ndc);
          playSfx("select", ui.soundEnabled);
          break;
        case "grab-start":
          handStore.isGrabbing = true;
          updateCursor(event.ndc);
          playSfx("grab", ui.soundEnabled);
          break;
        case "grab-end":
          handStore.isGrabbing = false;
          updateCursor(event.ndc);
          playSfx("release", ui.soundEnabled);
          break;
        case "scale":
          handStore.scaleFactor = event.factor;
          handStore.rotateRad = event.rotateRad;
          break;
        case "reset-view":
          handStore.scaleFactor = 1;
          handStore.rotateRad = 0;
          handStore.lightPos[0] = 3;
          handStore.lightPos[1] = 4;
          handStore.lightPos[2] = 4;
          break;
        case "toggle-wireframe":
          ui.toggleWireframeMode();
          playSfx("select", ui.soundEnabled);
          break;
        case "preset-select":
          if (ui.roomIndex === 1 && event.index < MATERIAL_PRESETS.length) {
            ui.setMaterialIndex(event.index);
            playSfx("select", ui.soundEnabled);
          } else if (
            ui.roomIndex === 2 &&
            event.index < LIGHTING_PRESETS.length
          ) {
            ui.setLightingIndex(event.index);
            playSfx("select", ui.soundEnabled);
          }
          break;
        case "room-change":
          ui.stepRoom(event.direction);
          playSfx(
            "whoosh",
            ui.soundEnabled,
            ui.reducedMotionOverride === "on",
          );
          break;
        case "tracking":
          onHandDetectedChange(event.status === "found");
          break;
        default:
          break;
      }
    });

    const detachFallback = attachMouseFallback(stage, inputBus);

    return () => {
      detachFallback();
      unsubscribeBus();
      onCleanup();
    };
  }, [stageRef, onHandDetectedChange, onCleanup]);
}
