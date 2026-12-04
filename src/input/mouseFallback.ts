import { handStore } from "../store/handStore";
import type { InputBus } from "./inputBus";

export type RectLike = {
  left: number;
  top: number;
  width: number;
  height: number;
};

const DRAG_THRESHOLD_PX = 4;
const WHEEL_SCALE_SENSITIVITY = 0.001;
const MIN_SCALE = 0.5;
const MAX_SCALE = 2.5;

const UI_TARGET_SELECTOR =
  'button, a, input, select, textarea, label, nav, aside, [role="button"], [role="switch"], [role="radio"], [role="slider"], [role="dialog"], [role="toolbar"], [role="region"], [data-ui-panel]';

const KEY_IGNORE_SELECTOR =
  'input, select, textarea, [contenteditable="true"], [role="slider"], [role="dialog"]';

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

export function isUiEventTarget(target: EventTarget | null): boolean {
  if (typeof Element === "undefined" || !(target instanceof Element)) {
    return false;
  }
  return target.closest(UI_TARGET_SELECTOR) !== null;
}

export function shouldIgnoreKeyboardTarget(target: EventTarget | null): boolean {
  if (typeof Element === "undefined" || !(target instanceof Element)) {
    return false;
  }
  return target.closest(KEY_IGNORE_SELECTOR) !== null;
}

/**
 * Converts viewport client coordinates into clamped Normalized Device Coordinates [-1, 1].
 * +X is right, +Y is up (matching Three.js NDC).
 */
export function clientToNdc(
  clientX: number,
  clientY: number,
  rect: RectLike,
): [number, number] {
  if (rect.width <= 0 || rect.height <= 0) {
    return [0, 0];
  }
  const normX = (clientX - rect.left) / rect.width;
  const normY = (clientY - rect.top) / rect.height;
  return [clamp(normX * 2 - 1, -1, 1), clamp(1 - normY * 2, -1, 1)];
}

/**
 * Attaches mouse, touch, wheel, and keyboard listeners to a target element and
 * emits normalized InputEvents onto the InputBus. Returns a teardown function.
 */
export function attachMouseFallback(
  element: HTMLElement,
  bus: InputBus,
): () => void {
  let dragMode: "none" | "grab" | "rotate" = "none";
  let downX = 0;
  let downY = 0;
  let lastX = 0;
  let lastY = 0;
  let didDrag = false;
  let activeTouchId: number | null = null;

  const getNdc = (clientX: number, clientY: number): [number, number] =>
    clientToNdc(clientX, clientY, element.getBoundingClientRect());

  const onMouseMove = (e: MouseEvent): void => {
    if (dragMode === "none" && isUiEventTarget(e.target)) return;

    const ndc = getNdc(e.clientX, e.clientY);
    bus.emit({ type: "hover", ndc });

    if (dragMode === "none") return;

    const dxPx = e.clientX - lastX;
    const dyPx = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;

    if (!didDrag && Math.hypot(e.clientX - downX, e.clientY - downY) >= DRAG_THRESHOLD_PX) {
      didDrag = true;
      if (dragMode === "grab") {
        bus.emit({ type: "grab-start", ndc: getNdc(downX, downY) });
      }
    }

    if (!didDrag) return;

    if (dragMode === "grab") {
      bus.emit({ type: "grab-move", ndc });
    } else {
      const rect = element.getBoundingClientRect();
      const dx = rect.width > 0 ? dxPx / rect.width : 0;
      const dy = rect.height > 0 ? dyPx / rect.height : 0;
      bus.emit({ type: "rotate", dx, dy });
    }
  };

  const onMouseDown = (e: MouseEvent): void => {
    if (isUiEventTarget(e.target)) return;
    downX = e.clientX;
    downY = e.clientY;
    lastX = e.clientX;
    lastY = e.clientY;
    didDrag = false;

    if (e.button === 0) {
      dragMode = "grab";
    } else if (e.button === 2) {
      dragMode = "rotate";
    }
  };

  const onMouseUp = (e: MouseEvent): void => {
    if (dragMode === "none") return;
    const ndc = getNdc(e.clientX, e.clientY);
    if (dragMode === "grab" && didDrag) {
      bus.emit({ type: "grab-end", ndc });
    } else if (dragMode === "grab" && !didDrag && e.button === 0) {
      bus.emit({ type: "select", ndc });
    }
    dragMode = "none";
    didDrag = false;
  };

  const onContextMenu = (e: MouseEvent): void => {
    if (isUiEventTarget(e.target)) return;
    e.preventDefault();
  };

  const onWheel = (e: WheelEvent): void => {
    if (isUiEventTarget(e.target)) return;
    e.preventDefault();
    const nextScale = clamp(
      handStore.scaleFactor * (1 - e.deltaY * WHEEL_SCALE_SENSITIVITY),
      MIN_SCALE,
      MAX_SCALE,
    );
    handStore.scaleFactor = nextScale;
    bus.emit({ type: "scale", factor: nextScale, rotateRad: handStore.rotateRad });
  };

  const onTouchStart = (e: TouchEvent): void => {
    if (isUiEventTarget(e.target)) return;
    const touch = e.changedTouches[0];
    if (!touch || activeTouchId !== null) return;
    activeTouchId = touch.identifier;
    downX = touch.clientX;
    downY = touch.clientY;
    lastX = touch.clientX;
    lastY = touch.clientY;
    didDrag = false;
    bus.emit({ type: "hover", ndc: getNdc(touch.clientX, touch.clientY) });
  };

  const onTouchMove = (e: TouchEvent): void => {
    if (activeTouchId === null) return;
    const touch = Array.from(e.changedTouches).find(
      (t) => t.identifier === activeTouchId,
    );
    if (!touch) return;
    const ndc = getNdc(touch.clientX, touch.clientY);
    bus.emit({ type: "hover", ndc });

    if (!didDrag && Math.hypot(touch.clientX - downX, touch.clientY - downY) >= DRAG_THRESHOLD_PX) {
      didDrag = true;
      bus.emit({ type: "grab-start", ndc: getNdc(downX, downY) });
    }
    if (didDrag) {
      bus.emit({ type: "grab-move", ndc });
    }
  };

  const onTouchEnd = (e: TouchEvent): void => {
    if (activeTouchId === null) return;
    const touch = Array.from(e.changedTouches).find(
      (t) => t.identifier === activeTouchId,
    );
    if (!touch) return;
    const ndc = getNdc(touch.clientX, touch.clientY);
    if (didDrag) {
      bus.emit({ type: "grab-end", ndc });
    } else {
      bus.emit({ type: "select", ndc });
    }
    activeTouchId = null;
    didDrag = false;
  };

  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.defaultPrevented || shouldIgnoreKeyboardTarget(e.target)) return;
    if (e.key === "ArrowLeft") {
      bus.emit({ type: "room-change", direction: -1 });
    } else if (e.key === "ArrowRight") {
      bus.emit({ type: "room-change", direction: 1 });
    } else if (
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey &&
      (e.key === "r" || e.key === "R")
    ) {
      bus.emit({ type: "reset-view" });
    } else if (
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey &&
      (e.key === "1" || e.key === "2" || e.key === "3" || e.key === "4")
    ) {
      bus.emit({ type: "preset-select", index: Number(e.key) - 1 });
    }
  };

  element.addEventListener("mousemove", onMouseMove);
  element.addEventListener("mousedown", onMouseDown);
  window.addEventListener("mouseup", onMouseUp);
  element.addEventListener("contextmenu", onContextMenu);
  element.addEventListener("wheel", onWheel, { passive: false });
  element.addEventListener("touchstart", onTouchStart, { passive: true });
  element.addEventListener("touchmove", onTouchMove, { passive: true });
  window.addEventListener("touchend", onTouchEnd);
  window.addEventListener("touchcancel", onTouchEnd);
  window.addEventListener("keydown", onKeyDown);

  return () => {
    element.removeEventListener("mousemove", onMouseMove);
    element.removeEventListener("mousedown", onMouseDown);
    window.removeEventListener("mouseup", onMouseUp);
    element.removeEventListener("contextmenu", onContextMenu);
    element.removeEventListener("wheel", onWheel);
    element.removeEventListener("touchstart", onTouchStart);
    element.removeEventListener("touchmove", onTouchMove);
    window.removeEventListener("touchend", onTouchEnd);
    window.removeEventListener("touchcancel", onTouchEnd);
    window.removeEventListener("keydown", onKeyDown);
  };
}
