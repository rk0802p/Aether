export type AimTarget = {
  id: string;
  xPx: number;
  yPx: number;
  radiusPx: number;
};

export type AimAssistResult = {
  xPx: number;
  yPx: number;
  hoveredId: string | null;
};

const DEFAULT_ATTRACTION_PX = 80;
const STICKY_EXIT_MULTIPLIER = 1.3;
const MAX_PULL_STRENGTH = 0.6;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / Math.max(edge1 - edge0, 1e-4)));
  return t * t * (3 - 2 * t);
}

/**
 * Applies smoothstep target magnetism and sticky hover hysteresis in screen pixels.
 * Reuses `out` to avoid per-frame allocations.
 */
export function applyAimAssist(
  cursorXPx: number,
  cursorYPx: number,
  targets: readonly AimTarget[],
  prevHoveredId: string | null,
  enabled: boolean,
  out: AimAssistResult = { xPx: 0, yPx: 0, hoveredId: null },
): AimAssistResult {
  if (!enabled || targets.length === 0) {
    out.xPx = cursorXPx;
    out.yPx = cursorYPx;
    out.hoveredId = null;
    return out;
  }

  let bestTarget: AimTarget | null = null;
  let bestDist = Number.POSITIVE_INFINITY;

  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    if (!t) continue;
    const d = Math.hypot(t.xPx - cursorXPx, t.yPx - cursorYPx);
    const effectiveRadius =
      t.id === prevHoveredId
        ? Math.max(t.radiusPx, DEFAULT_ATTRACTION_PX) * STICKY_EXIT_MULTIPLIER
        : Math.max(t.radiusPx, DEFAULT_ATTRACTION_PX);

    if (d <= effectiveRadius && d < bestDist) {
      bestDist = d;
      bestTarget = t;
    }
  }

  if (!bestTarget) {
    out.xPx = cursorXPx;
    out.yPx = cursorYPx;
    out.hoveredId = null;
    return out;
  }

  const radius = Math.max(bestTarget.radiusPx, DEFAULT_ATTRACTION_PX);
  const falloff = 1 - smoothstep(0, radius, bestDist);
  const pull = falloff * MAX_PULL_STRENGTH;

  out.xPx = cursorXPx + (bestTarget.xPx - cursorXPx) * pull;
  out.yPx = cursorYPx + (bestTarget.yPx - cursorYPx) * pull;
  out.hoveredId = bestTarget.id;
  return out;
}
