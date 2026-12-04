const STORAGE_KEY = "aether:calibration:v1";
const MIN_SAMPLES = 5;
const MIN_RANGE = 0.3;
const MAX_MAD_OPEN = 0.25;
const MAX_MAD_CLOSED = 0.2;

export type StoredCalibration = {
  version: 1;
  pinchEnter: number;
  pinchExit: number;
};

export type CalibrationResult =
  | {
      ok: true;
      pinchEnter: number;
      pinchExit: number;
      openMedian: number;
      closedMedian: number;
    }
  | { ok: false; reason: string };

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

export function median(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[mid] ?? 0;
  }
  return ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) * 0.5;
}

function medianAbsoluteDeviation(values: readonly number[], med: number): number {
  if (values.length === 0) return 0;
  const diffs = values.map((v) => Math.abs(v - med));
  return median(diffs);
}

/**
 * Derives personal pinch enter/exit thresholds from open-hand and closed-pinch
 * pinchRatio samples using medians and MAD outlier checks.
 */
export function derivePinchCalibration(
  openRatios: readonly number[],
  closedRatios: readonly number[],
): CalibrationResult {
  if (openRatios.length < MIN_SAMPLES || closedRatios.length < MIN_SAMPLES) {
    return { ok: false, reason: "Not enough calibration samples collected." };
  }

  const openMedian = median(openRatios);
  const closedMedian = median(closedRatios);
  const range = openMedian - closedMedian;

  if (range < MIN_RANGE) {
    return {
      ok: false,
      reason: "Open-to-pinch range too small; keeping default thresholds.",
    };
  }

  const openMad = medianAbsoluteDeviation(openRatios, openMedian);
  const closedMad = medianAbsoluteDeviation(closedRatios, closedMedian);
  if (openMad > MAX_MAD_OPEN || closedMad > MAX_MAD_CLOSED) {
    return {
      ok: false,
      reason: "Hand movement too noisy during calibration; keeping defaults.",
    };
  }

  const pinchEnter = clamp(closedMedian + 0.25 * range, 0.12, 0.35);
  const rawExit = clamp(closedMedian + 0.5 * range, 0.25, 0.55);
  const pinchExit = Math.max(rawExit, pinchEnter + 0.1);

  return {
    ok: true,
    pinchEnter,
    pinchExit,
    openMedian,
    closedMedian,
  };
}

export function loadCalibration(): StoredCalibration | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "version" in parsed &&
      parsed.version === 1 &&
      "pinchEnter" in parsed &&
      "pinchExit" in parsed &&
      typeof parsed.pinchEnter === "number" &&
      typeof parsed.pinchExit === "number" &&
      Number.isFinite(parsed.pinchEnter) &&
      Number.isFinite(parsed.pinchExit)
    ) {
      return {
        version: 1,
        pinchEnter: parsed.pinchEnter,
        pinchExit: parsed.pinchExit,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveCalibration(pinchEnter: number, pinchExit: number): void {
  try {
    const payload: StoredCalibration = { version: 1, pinchEnter, pinchExit };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage errors in restricted environments.
  }
}

export function clearCalibration(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
}
