import { useEffect, useRef } from "react";
import { inputBus, type InputEvent } from "./input/inputBus";
import { attachMouseFallback } from "./input/mouseFallback";
import { handStore } from "./store/handStore";
import { ROOM_COUNT, useUiStore } from "./store/uiStore";

const ROOM_NAMES = ["Showroom", "Materials", "Studio"] as const;

function formatEvent(event: InputEvent): string {
  switch (event.type) {
    case "hover":
    case "select":
    case "grab-start":
    case "grab-move":
    case "grab-end":
      return `${event.type} [${event.ndc[0].toFixed(3)}, ${event.ndc[1].toFixed(3)}]`;
    case "rotate":
      return `rotate dx=${event.dx.toFixed(4)} dy=${event.dy.toFixed(4)}`;
    case "scale":
      return `scale factor=${event.factor.toFixed(3)} rot=${event.rotateRad.toFixed(3)}`;
    case "room-change":
      return `room-change direction=${String(event.direction)}`;
    case "tracking":
      return `tracking status=${event.status}`;
  }
}

export function App() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dotRef = useRef<HTMLDivElement | null>(null);
  const eventTextRef = useRef<HTMLParagraphElement | null>(null);

  const roomIndex = useUiStore((state) => state.roomIndex);
  const trackingStatus = useUiStore((state) => state.trackingStatus);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const updateDot = (ndc: [number, number]): void => {
      handStore.cursorNdc[0] = ndc[0];
      handStore.cursorNdc[1] = ndc[1];
      const dot = dotRef.current;
      if (!dot) return;
      const xPct = (ndc[0] + 1) * 50;
      const yPct = (1 - ndc[1]) * 50;
      dot.style.left = `${xPct.toFixed(2)}%`;
      dot.style.top = `${yPct.toFixed(2)}%`;
    };

    const unsubscribeBus = inputBus.subscribe((event) => {
      if (eventTextRef.current) {
        eventTextRef.current.textContent = formatEvent(event);
      }

      switch (event.type) {
        case "hover":
        case "select":
        case "grab-move":
          updateDot(event.ndc);
          break;
        case "grab-start":
          handStore.isGrabbing = true;
          updateDot(event.ndc);
          dotRef.current?.classList.add("scale-75", "bg-amber-400");
          dotRef.current?.classList.remove("bg-cyan-400");
          break;
        case "grab-end":
          handStore.isGrabbing = false;
          updateDot(event.ndc);
          dotRef.current?.classList.remove("scale-75", "bg-amber-400");
          dotRef.current?.classList.add("bg-cyan-400");
          break;
        case "room-change":
          useUiStore.getState().stepRoom(event.direction);
          break;
        default:
          break;
      }
    });

    const detachFallback = attachMouseFallback(stage, inputBus);

    return () => {
      detachFallback();
      unsubscribeBus();
    };
  }, []);

  return (
    <div
      ref={stageRef}
      className="relative h-screen w-screen overflow-hidden bg-neutral-950 text-neutral-100 select-none"
      aria-label="Aether spatial input test harness"
    >
      <div className="pointer-events-none absolute top-6 left-6 space-y-2 rounded-xl border border-neutral-800 bg-neutral-900/80 px-4 py-3 backdrop-blur">
        <div className="flex items-center gap-3 text-xs tracking-wider text-neutral-400 uppercase">
          <span>Aether Input Harness</span>
          <span className="text-neutral-600">|</span>
          <span>
            Room {roomIndex + 1}/{ROOM_COUNT}: {ROOM_NAMES[roomIndex]}
          </span>
          <span className="text-neutral-600">|</span>
          <span>Tracking: {trackingStatus}</span>
        </div>
        <p
          ref={eventTextRef}
          className="font-mono text-sm text-cyan-300"
        >
          Move, click, left-drag, right-drag, wheel, or press ArrowLeft/ArrowRight
        </p>
      </div>

      <div
        ref={dotRef}
        className="pointer-events-none absolute top-1/2 left-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan-400 shadow-[0_0_16px_rgba(34,211,238,0.8)] transition-transform duration-75"
      />
    </div>
  );
}
