import { useEffect, useRef } from "react";
import { mirrorX } from "../input/mapping";
import { handStore } from "../store/handStore";
import type { TrackedHand } from "../tracking/types";

const HAND_CONNECTIONS: ReadonlyArray<readonly [number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],       // Thumb
  [0, 5], [5, 6], [6, 7], [7, 8],       // Index
  [5, 9], [9, 10], [10, 11], [11, 12],  // Middle
  [9, 13], [13, 14], [14, 15], [15, 16],// Ring
  [13, 17], [17, 18], [18, 19], [19, 20],// Pinky
  [0, 17],                               // Palm base
];

/**
 * Draws tracked hand skeletons onto a 2D canvas without allocating per frame.
 */
function drawHandSkeletons(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  hands: readonly TrackedHand[],
): void {
  ctx.clearRect(0, 0, width, height);
  if (hands.length === 0) return;

  for (let h = 0; h < hands.length; h++) {
    const hand = hands[h];
    if (!hand) continue;
    const lm = hand.landmarks;

    ctx.lineWidth = 2;
    ctx.strokeStyle = handStore.clutchEngaged
      ? "rgba(34, 211, 238, 0.75)"
      : "rgba(148, 163, 184, 0.35)";
    ctx.beginPath();
    for (let c = 0; c < HAND_CONNECTIONS.length; c++) {
      const pair = HAND_CONNECTIONS[c];
      if (!pair) continue;
      const a = lm[pair[0]];
      const b = lm[pair[1]];
      if (!a || !b) continue;
      ctx.moveTo(mirrorX(a.x) * width, a.y * height);
      ctx.lineTo(mirrorX(b.x) * width, b.y * height);
    }
    ctx.stroke();

    for (let i = 0; i < lm.length; i++) {
      const pt = lm[i];
      if (!pt) continue;
      const x = mirrorX(pt.x) * width;
      const y = pt.y * height;
      const isPinchTip = i === 4 || i === 8;

      ctx.beginPath();
      ctx.arc(x, y, isPinchTip ? 5 : 3, 0, Math.PI * 2);
      ctx.fillStyle = isPinchTip
        ? "#fbbf24"
        : handStore.clutchEngaged
          ? "#e0f2fe"
          : "rgba(224, 242, 254, 0.45)";
      ctx.fill();
    }

    if (!handStore.clutchEngaged && handStore.clutchProgress > 0.02 && h === 0) {
      const wrist = lm[0];
      const midMcp = lm[9];
      if (wrist && midMcp) {
        const px = mirrorX((wrist.x + midMcp.x) * 0.5) * width;
        const py = (wrist.y + midMcp.y) * 0.5 * height;
        ctx.beginPath();
        ctx.arc(
          px,
          py,
          28,
          -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * handStore.clutchProgress,
        );
        ctx.lineWidth = 3;
        ctx.strokeStyle = "#22d3ee";
        ctx.stroke();
      }
    }
  }
}

export type HandOverlayProps = {
  active: boolean;
  handsRef: React.RefObject<TrackedHand[]>;
};

/**
 * Full-screen canvas overlay rendering the live hand skeleton and tracking metrics
 * via rAF + DOM refs (zero React re-renders per frame).
 */
export function HandOverlay({ active, handsRef }: HandOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const metricsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const resize = (): void => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener("resize", resize);

    let rafId = 0;
    let lastTime = performance.now();
    let fpsSmoothed = 0;

    const renderLoop = (now: number): void => {
      const dtMs = Math.max(now - lastTime, 1);
      lastTime = now;
      const instantFps = 1000 / dtMs;
      fpsSmoothed = fpsSmoothed === 0 ? instantFps : fpsSmoothed * 0.9 + instantFps * 0.1;

      if (active) {
        drawHandSkeletons(ctx, window.innerWidth, window.innerHeight, handsRef.current);
        if (metricsRef.current) {
          metricsRef.current.textContent = `${fpsSmoothed.toFixed(0)} fps | inference ${handStore.inferenceMs.toFixed(1)} ms`;
        }
      } else {
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
        if (metricsRef.current) {
          metricsRef.current.textContent = "";
        }
      }

      rafId = requestAnimationFrame(renderLoop);
    };

    rafId = requestAnimationFrame(renderLoop);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [active, handsRef]);

  return (
    <>
      <canvas
        ref={canvasRef}
        className="pointer-events-none fixed inset-0 z-10 h-full w-full"
        aria-hidden="true"
      />
      <div
        ref={metricsRef}
        className="pointer-events-none fixed right-6 bottom-14 z-20 font-mono text-xs text-neutral-400"
      />
    </>
  );
}
