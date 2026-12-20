export type QualityTier = "high" | "medium" | "low";

const DOWNGRADE_FPS = 45;
const UPGRADE_FPS = 55;
const PROBE_FPS = 50;
const COOLDOWN_MS = 3000;
const PROBE_INTERVAL_MS = 15_000;

/**
 * Pure adaptive quality tier decision function based on FPS bands so upgrades
 * work naturally on 60 Hz displays. Steps down below 45 FPS, steps up at or
 * above 55 FPS, and performs periodic upgrade probes when steady >= 50 FPS.
 */
export function evaluateQualityTier(
  current: QualityTier,
  avgFrameMs: number,
  nowMs: number,
  lastChangeMs: number,
): { tier: QualityTier; changed: boolean } {
  const elapsed = nowMs - lastChangeMs;
  if (elapsed < COOLDOWN_MS) {
    return { tier: current, changed: false };
  }

  const fps = avgFrameMs > 0 ? 1000 / avgFrameMs : 60;

  if (fps < DOWNGRADE_FPS) {
    if (current === "high") return { tier: "medium", changed: true };
    if (current === "medium") return { tier: "low", changed: true };
    return { tier: current, changed: false };
  }

  if (fps >= UPGRADE_FPS || (elapsed >= PROBE_INTERVAL_MS && fps >= PROBE_FPS)) {
    if (current === "low") return { tier: "medium", changed: true };
    if (current === "medium") return { tier: "high", changed: true };
    return { tier: current, changed: false };
  }

  return { tier: current, changed: false };
}

export const MAX_QUALITY_DELTA_MS = 100;

/**
 * Guards AdaptiveQualityMonitor against `frameloop="demand"` idle gaps:
 * skips samples when rendering is idle or when delta exceeds 100 ms.
 */
export function shouldSampleQualityDelta(
  deltaMs: number,
  isActivelyDriven: boolean,
): boolean {
  if (!isActivelyDriven) return false;
  if (!Number.isFinite(deltaMs) || deltaMs <= 0) return false;
  return deltaMs <= MAX_QUALITY_DELTA_MS;
}

export function getTierDpr(tier: QualityTier): [number, number] {
  switch (tier) {
    case "high":
      return [1, 2];
    case "medium":
      return [1, 1.5];
    case "low":
      return [1, 1];
  }
}
