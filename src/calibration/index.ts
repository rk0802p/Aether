const STORAGE_KEY = "aether:calibration:v1";
const MIN_SAMPLES = 5;
const MIN_RANGE = 0.3;
const MAX_MAD_OPEN = 0.25;
const MAX_MAD_CLOSED = 0.2;

export type StoredCalibration = {
  version: 1;
  pinchEnter: number;
  pinchExit: number;
  extendedMargin?: number;
  swipeMinSpeed?: number;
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

/**
 * Derives personal finger-extension margin from open-hand tip-to-wrist / PIP-to-wrist ratios.
 */
export function deriveExtensionCalibration(
  extendedRatios: readonly number[],
): number | null {
  if (extendedRatios.length < MIN_SAMPLES) return null;
  const med = median(extendedRatios);
  if (!Number.isFinite(med) || med <= 1.05) return null;
  return clamp(1 + (med - 1) * 0.3, 1.04, 1.25);
}

/**
 * Derives personal swipe speed threshold from peak swipe velocity samples.
 */
export function deriveSwipeCalibration(
  peakSpeeds: readonly number[],
): number | null {
  if (peakSpeeds.length < 2) return null;
  const med = median(peakSpeeds);
  if (!Number.isFinite(med) || med <= 0.5) return null;
  return clamp(med * 0.65, 1.0, 2.5);
}

export const CALIBRATION_LIMITS = {
  pinchEnterMin: 0.12,
  pinchEnterMax: 0.35,
  pinchExitMin: 0.18,
  pinchExitMax: 0.6,
  minHysteresisGap: 0.05,
  extendedMarginMin: 1.04,
  extendedMarginMax: 1.25,
  swipeMinSpeedMin: 1.0,
  swipeMinSpeedMax: 2.5,
} as const;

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
      const { pinchEnter, pinchExit } = parsed;
      if (
        pinchEnter < CALIBRATION_LIMITS.pinchEnterMin ||
        pinchEnter > CALIBRATION_LIMITS.pinchEnterMax ||
        pinchExit < CALIBRATION_LIMITS.pinchExitMin ||
        pinchExit > CALIBRATION_LIMITS.pinchExitMax ||
        pinchExit <= pinchEnter + CALIBRATION_LIMITS.minHysteresisGap
      ) {
        return null;
      }
      const obj = parsed as Record<string, unknown>;
      const extendedMargin =
        typeof obj.extendedMargin === "number" &&
        Number.isFinite(obj.extendedMargin) &&
        obj.extendedMargin >= CALIBRATION_LIMITS.extendedMarginMin &&
        obj.extendedMargin <= CALIBRATION_LIMITS.extendedMarginMax
          ? obj.extendedMargin
          : undefined;
      const swipeMinSpeed =
        typeof obj.swipeMinSpeed === "number" &&
        Number.isFinite(obj.swipeMinSpeed) &&
        obj.swipeMinSpeed >= CALIBRATION_LIMITS.swipeMinSpeedMin &&
        obj.swipeMinSpeed <= CALIBRATION_LIMITS.swipeMinSpeedMax
          ? obj.swipeMinSpeed
          : undefined;
      return {
        version: 1,
        pinchEnter,
        pinchExit,
        extendedMargin,
        swipeMinSpeed,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveCalibration(
  pinchEnter: number,
  pinchExit: number,
  extendedMargin?: number,
  swipeMinSpeed?: number,
): void {
  try {
    const payload: StoredCalibration = {
      version: 1,
      pinchEnter,
      pinchExit,
      ...(extendedMargin !== undefined ? { extendedMargin } : {}),
      ...(swipeMinSpeed !== undefined ? { swipeMinSpeed } : {}),
    };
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
