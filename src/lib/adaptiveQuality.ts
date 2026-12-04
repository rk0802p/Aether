export type QualityTier = "high" | "medium" | "low";

const DOWNGRADE_MS = 20;
const UPGRADE_MS = 12;
const COOLDOWN_MS = 3000;

/**
 * Pure adaptive quality tier decision function.
 * Steps down when average frame time exceeds 20 ms and steps up slowly below 12 ms,
 * enforcing a cooldown to prevent thrashing.
 */
export function evaluateQualityTier(
  current: QualityTier,
  avgFrameMs: number,
  nowMs: number,
  lastChangeMs: number,
): { tier: QualityTier; changed: boolean } {
  if (nowMs - lastChangeMs < COOLDOWN_MS) {
    return { tier: current, changed: false };
  }

  if (avgFrameMs > DOWNGRADE_MS) {
    if (current === "high") return { tier: "medium", changed: true };
    if (current === "medium") return { tier: "low", changed: true };
    return { tier: current, changed: false };
  }

  if (avgFrameMs < UPGRADE_MS) {
    if (current === "low") return { tier: "medium", changed: true };
    if (current === "medium") return { tier: "high", changed: true };
    return { tier: current, changed: false };
  }

  return { tier: current, changed: false };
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
