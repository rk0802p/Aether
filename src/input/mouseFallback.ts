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
  'button, a, input, select, textarea, label, nav, aside, [role="button"], [role="switch"], [role="radio"], [role="slider"], [role="dialog"], [role="toolbar"], [role="region"]:not([data-scene-stage]), [data-ui-panel]';

const KEY_IGNORE_SELECTOR =
  'input, select, textarea, [contenteditable="true"], [role="slider"], [role="dialog"]';

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

function wrapAngleRad(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function computeTouchPinchTransform(
  startDist: number,
  startAngle: number,
  startScale: number,
  startRotateRad: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): { factor: number; rotateRad: number } {
  const dist = Math.max(Math.hypot(bx - ax, by - ay), 1);
  const angle = Math.atan2(by - ay, bx - ax);
  return {
    factor: clamp(startScale * (dist / Math.max(startDist, 1)), MIN_SCALE, MAX_SCALE),
    rotateRad: startRotateRad + wrapAngleRad(angle - startAngle),
  };
}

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
 * Attaches unified Pointer Events (mouse, pen, touch + multi-pointer pinch),
 * wheel, and keyboard listeners to a target element and emits normalized
 * InputEvents onto the InputBus. Returns a teardown function.
 */
export function attachMouseFallback(
  element: HTMLElement,
  bus: InputBus,
): () => void {
  let dragMode: "none" | "grab" | "rotate" = "none";
  let activePointerId: number | null = null;
  let downX = 0;
  let downY = 0;
  let lastX = 0;
  let lastY = 0;
  let didDrag = false;

  const activeTouchPointers = new Map<number, { x: number; y: number }>();
  let pinchIds: [number, number] | null = null;
  let pinchStartDist = 1;
  let pinchStartAngle = 0;
  let pinchStartScale = 1;
  let pinchStartRotateRad = 0;

  let cachedRect: RectLike = element.getBoundingClientRect();
  const refreshRect = (): void => {
    cachedRect = element.getBoundingClientRect();
  };
  const resizeObserver =
    typeof ResizeObserver !== "undefined"
      ? new ResizeObserver(refreshRect)
      : null;
  resizeObserver?.observe(element);

  const getNdc = (clientX: number, clientY: number): [number, number] =>
    clientToNdc(clientX, clientY, cachedRect);

  const capturePointer = (pointerId: number): void => {
    try {
      element.setPointerCapture(pointerId);
    } catch {
      // Synthetic events or unsupported environments may reject capture.
    }
  };

  const releasePointer = (pointerId: number): void => {
    try {
      element.releasePointerCapture(pointerId);
    } catch {
      // Pointer may already be released by the browser.
    }
  };

  const onPointerDown = (e: PointerEvent): void => {
    if (isUiEventTarget(e.target)) return;

    if (e.pointerType === "touch") {
      activeTouchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      capturePointer(e.pointerId);

      if (activeTouchPointers.size === 2) {
        if (activePointerId !== null && didDrag) {
          bus.emit({ type: "grab-end", ndc: getNdc(lastX, lastY) });
        }
        activePointerId = null;
        dragMode = "none";
        didDrag = false;

        const entries = Array.from(activeTouchPointers.entries());
        const first = entries[0];
        const second = entries[1];
        if (!first || !second) return;
        const [id0, p0] = first;
        const [id1, p1] = second;
        pinchIds = [id0, id1];
        pinchStartDist = Math.max(Math.hypot(p1.x - p0.x, p1.y - p0.y), 1);
        pinchStartAngle = Math.atan2(p1.y - p0.y, p1.x - p0.x);
        pinchStartScale = handStore.scaleFactor;
        pinchStartRotateRad = handStore.rotateRad;
        return;
      }

      if (activeTouchPointers.size > 2 || pinchIds !== null) return;
      activePointerId = e.pointerId;
      dragMode = "grab";
      downX = e.clientX;
      downY = e.clientY;
      lastX = e.clientX;
      lastY = e.clientY;
      didDrag = false;
      bus.emit({ type: "hover", ndc: getNdc(e.clientX, e.clientY) });
      return;
    }

    // Mouse or pen input
    if (e.button === 0) {
      dragMode = "grab";
    } else if (e.button === 2) {
      dragMode = "rotate";
    } else {
      return;
    }

    activePointerId = e.pointerId;
    capturePointer(e.pointerId);
    downX = e.clientX;
    downY = e.clientY;
    lastX = e.clientX;
    lastY = e.clientY;
    didDrag = false;
  };

  const onPointerMove = (e: PointerEvent): void => {
    if (e.pointerType === "touch" && activeTouchPointers.has(e.pointerId)) {
      activeTouchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinchIds !== null) {
        const p0 = activeTouchPointers.get(pinchIds[0]);
        const p1 = activeTouchPointers.get(pinchIds[1]);
        if (!p0 || !p1) return;
        const next = computeTouchPinchTransform(
          pinchStartDist,
          pinchStartAngle,
          pinchStartScale,
          pinchStartRotateRad,
          p0.x,
          p0.y,
          p1.x,
          p1.y,
        );
        handStore.scaleFactor = next.factor;
        handStore.rotateRad = next.rotateRad;
        bus.emit({ type: "scale", factor: next.factor, rotateRad: next.rotateRad });
        return;
      }
    }

    if (dragMode === "none" && isUiEventTarget(e.target)) return;
    if (activePointerId !== null && e.pointerId !== activePointerId) return;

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
      const dx = cachedRect.width > 0 ? dxPx / cachedRect.width : 0;
      const dy = cachedRect.height > 0 ? dyPx / cachedRect.height : 0;
      bus.emit({ type: "rotate", dx, dy });
    }
  };

  const finishPointer = (e: PointerEvent, cancelled: boolean): void => {
    if (e.pointerType === "touch") {
      activeTouchPointers.delete(e.pointerId);
      releasePointer(e.pointerId);
      if (pinchIds !== null) {
        if (
          e.pointerId === pinchIds[0] ||
          e.pointerId === pinchIds[1] ||
          activeTouchPointers.size < 2
        ) {
          pinchIds = null;
        }
        return;
      }
    }

    if (activePointerId === null || e.pointerId !== activePointerId) return;
    releasePointer(e.pointerId);
    const ndc = getNdc(e.clientX, e.clientY);

    if (dragMode === "grab" && didDrag) {
      bus.emit({ type: "grab-end", ndc });
    } else if (!cancelled && dragMode === "grab" && !didDrag && e.button === 0) {
      bus.emit({ type: "select", ndc });
    }

    activePointerId = null;
    dragMode = "none";
    didDrag = false;
  };

  const onPointerUp = (e: PointerEvent): void => {
    finishPointer(e, false);
  };

  const onPointerCancel = (e: PointerEvent): void => {
    finishPointer(e, true);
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
      (e.key === "w" || e.key === "W")
    ) {
      bus.emit({ type: "toggle-wireframe" });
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

  element.addEventListener("pointerdown", onPointerDown);
  element.addEventListener("pointermove", onPointerMove);
  element.addEventListener("pointerup", onPointerUp);
  element.addEventListener("pointercancel", onPointerCancel);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerCancel);
  window.addEventListener("resize", refreshRect);
  window.addEventListener("orientationchange", refreshRect);
  window.addEventListener("scroll", refreshRect, { capture: true, passive: true });
  element.addEventListener("contextmenu", onContextMenu);
  element.addEventListener("wheel", onWheel, { passive: false });
  window.addEventListener("keydown", onKeyDown);

  return () => {
    resizeObserver?.disconnect();
    element.removeEventListener("pointerdown", onPointerDown);
    element.removeEventListener("pointermove", onPointerMove);
    element.removeEventListener("pointerup", onPointerUp);
    element.removeEventListener("pointercancel", onPointerCancel);
    window.removeEventListener("pointerup", onPointerUp);
    window.removeEventListener("pointercancel", onPointerCancel);
    window.removeEventListener("resize", refreshRect);
    window.removeEventListener("orientationchange", refreshRect);
    window.removeEventListener("scroll", refreshRect, true);
    element.removeEventListener("contextmenu", onContextMenu);
    element.removeEventListener("wheel", onWheel);
    window.removeEventListener("keydown", onKeyDown);
  };
}
