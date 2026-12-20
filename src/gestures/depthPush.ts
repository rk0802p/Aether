export type DepthPushConfig = {
  /** Minimum relative hand-size growth rate (fraction per second, e.g. 0.9 = +90%/s). */
  minGrowthRatePerSec: number;
  /** Minimum consecutive frames meeting growth rate before firing. */
  minConsecutiveFrames: number;
  /** Minimum cooldown between consecutive depth-select triggers (ms). */
  cooldownMs: number;
  /** Minimum absolute hand size delta to ignore stationary tracking noise. */
  minDeltaSize: number;
};

export const DEFAULT_DEPTH_PUSH_CONFIG: DepthPushConfig = {
  minGrowthRatePerSec: 0.9,
  minConsecutiveFrames: 2,
  cooldownMs: 700,
  minDeltaSize: 0.015,
};

export type DepthPushDetector = {
  update: (active: boolean, handSize: number, timestampMs: number) => boolean;
  reset: () => void;
};

/**
 * Detects an intentional "push palm forward" gesture from rapid hand-size growth.
 * Allocation-free and gated behind a cooldown to prevent accidental double selects.
 */
export function createDepthPushDetector(
  config: DepthPushConfig = DEFAULT_DEPTH_PUSH_CONFIG,
): DepthPushDetector {
  let prevSize: number | null = null;
  let prevMs: number | null = null;
  let streak = 0;
  let lastTriggerMs = -Infinity;

  const reset = (): void => {
    prevSize = null;
    prevMs = null;
    streak = 0;
  };

  const update = (
    active: boolean,
    handSize: number,
    timestampMs: number,
  ): boolean => {
    if (!active || handSize <= 0) {
      reset();
      return false;
    }

    if (prevSize === null || prevMs === null) {
      prevSize = handSize;
      prevMs = timestampMs;
      streak = 0;
      return false;
    }

    const dtSec = (timestampMs - prevMs) / 1000;
    const deltaSize = handSize - prevSize;
    prevSize = handSize;
    prevMs = timestampMs;

    if (dtSec <= 0 || dtSec > 0.25) {
      streak = 0;
      return false;
    }

    const growthRate = deltaSize / Math.max(handSize - deltaSize, 1e-4) / dtSec;
    if (
      deltaSize >= config.minDeltaSize &&
      growthRate >= config.minGrowthRatePerSec
    ) {
      streak += 1;
      if (
        streak >= config.minConsecutiveFrames &&
        timestampMs - lastTriggerMs >= config.cooldownMs
      ) {
        lastTriggerMs = timestampMs;
        streak = 0;
        return true;
      }
      return false;
    }

    streak = 0;
    return false;
  };

  return { update, reset };
}
