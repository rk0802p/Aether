import { GESTURE_CONFIG, type GestureConfig } from "./config";

const BUFFER_CAPACITY = 32;

export type SwipeDirection = -1 | 1;

export type SwipeDetector = {
  update: (
    isOpenPalm: boolean,
    mirroredX: number,
    timestampMs: number,
  ) => SwipeDirection | null;
  suppressUntil: (timestampMs: number) => void;
  reset: () => void;
};

/**
 * Detects fast lateral open-palm swipes using a fixed-capacity ring buffer
 * with cooldown and post-release suppression to prevent accidental triggers.
 */
export function createSwipeDetector(
  config: Pick<
    GestureConfig,
    | "SWIPE_MIN_SPEED"
    | "SWIPE_MIN_DISTANCE"
    | "SWIPE_WINDOW_MS"
    | "SWIPE_COOLDOWN_MS"
  > = GESTURE_CONFIG,
): SwipeDetector {
  const times = new Float64Array(BUFFER_CAPACITY);
  const xs = new Float64Array(BUFFER_CAPACITY);
  let head = 0;
  let count = 0;
  let cooldownUntilMs = -Infinity;
  let suppressedUntilMs = -Infinity;

  const clearBuffer = (): void => {
    head = 0;
    count = 0;
  };

  const reset = (): void => {
    clearBuffer();
    cooldownUntilMs = -Infinity;
    suppressedUntilMs = -Infinity;
  };

  const suppressUntil = (timestampMs: number): void => {
    if (timestampMs > suppressedUntilMs) {
      suppressedUntilMs = timestampMs;
    }
    clearBuffer();
  };

  const update = (
    isOpenPalm: boolean,
    mirroredX: number,
    timestampMs: number,
  ): SwipeDirection | null => {
    if (!isOpenPalm) {
      clearBuffer();
      return null;
    }

    if (timestampMs < cooldownUntilMs || timestampMs < suppressedUntilMs) {
      clearBuffer();
      return null;
    }

    times[head] = timestampMs;
    xs[head] = mirroredX;
    head = (head + 1) % BUFFER_CAPACITY;
    if (count < BUFFER_CAPACITY) {
      count += 1;
    }

    if (count < 3) return null;

    // Find oldest sample still within SWIPE_WINDOW_MS
    let oldestIdx = (head - count + BUFFER_CAPACITY) % BUFFER_CAPACITY;
    for (let i = 0; i < count; i++) {
      const idx = (head - count + i + BUFFER_CAPACITY) % BUFFER_CAPACITY;
      const t = times[idx] ?? 0;
      if (timestampMs - t <= config.SWIPE_WINDOW_MS) {
        oldestIdx = idx;
        break;
      }
    }

    const oldestT = times[oldestIdx] ?? timestampMs;
    const oldestX = xs[oldestIdx] ?? mirroredX;
    const dtSec = (timestampMs - oldestT) / 1000;
    if (dtSec <= 0.02) return null;

    const displacement = mirroredX - oldestX;
    const speed = displacement / dtSec;

    if (
      Math.abs(displacement) >= config.SWIPE_MIN_DISTANCE &&
      Math.abs(speed) >= config.SWIPE_MIN_SPEED
    ) {
      cooldownUntilMs = timestampMs + config.SWIPE_COOLDOWN_MS;
      clearBuffer();
      return displacement > 0 ? 1 : -1;
    }

    return null;
  };

  return { update, suppressUntil, reset };
}
