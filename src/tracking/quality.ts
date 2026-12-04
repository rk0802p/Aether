import { GESTURE_CONFIG } from "../gestures/config";

export type QualityLevel = "good" | "fair" | "poor";

export type QualityReport = {
  level: QualityLevel;
  hint: string | null;
  meanLuma: number;
  stdDev: number;
};

const SAMPLE_W = 32;
const SAMPLE_H = 24;

/**
 * Pure image & tracking quality scorer.
 * @param meanLuma Average frame luma in [0..255].
 * @param stdDev Luma standard deviation in [0..255].
 * @param hasHand Whether at least one hand is currently tracked.
 */
export function scoreImageQuality(
  meanLuma: number,
  stdDev: number,
  hasHand: boolean,
  thresholds: {
    QUALITY_MIN_LUMA: number;
    QUALITY_MAX_LUMA: number;
    QUALITY_MIN_STDDEV: number;
  } = GESTURE_CONFIG,
): QualityReport {
  if (meanLuma < thresholds.QUALITY_MIN_LUMA) {
    return {
      level: "poor",
      hint: "Too dark: face a light or lamp",
      meanLuma,
      stdDev,
    };
  }
  if (meanLuma > thresholds.QUALITY_MAX_LUMA) {
    return {
      level: "poor",
      hint: "Too bright: reduce backlight or glare",
      meanLuma,
      stdDev,
    };
  }
  if (stdDev < thresholds.QUALITY_MIN_STDDEV) {
    return {
      level: "fair",
      hint: "Low contrast: improve lighting or background",
      meanLuma,
      stdDev,
    };
  }
  if (!hasHand) {
    return {
      level: "fair",
      hint: null,
      meanLuma,
      stdDev,
    };
  }
  return {
    level: "good",
    hint: null,
    meanLuma,
    stdDev,
  };
}

/**
 * Creates a low-overhead 32x24 offscreen canvas sampler for periodic (e.g. 2 Hz)
 * video brightness/contrast evaluation without per-frame allocations.
 */
export function createQualitySampler() {
  const canvas = document.createElement("canvas");
  canvas.width = SAMPLE_W;
  canvas.height = SAMPLE_H;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const lumaBuffer = new Float32Array(SAMPLE_W * SAMPLE_H);

  return (video: HTMLVideoElement, hasHand: boolean): QualityReport => {
    if (!ctx || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
      return { level: "good", hint: null, meanLuma: 128, stdDev: 40 };
    }

    ctx.drawImage(video, 0, 0, SAMPLE_W, SAMPLE_H);
    const data = ctx.getImageData(0, 0, SAMPLE_W, SAMPLE_H).data;
    const pixelCount = SAMPLE_W * SAMPLE_H;

    let sum = 0;
    for (let i = 0; i < pixelCount; i++) {
      const idx = i * 4;
      const r = data[idx] ?? 0;
      const g = data[idx + 1] ?? 0;
      const b = data[idx + 2] ?? 0;
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      lumaBuffer[i] = luma;
      sum += luma;
    }

    const mean = sum / pixelCount;
    let sqDiffSum = 0;
    for (let i = 0; i < pixelCount; i++) {
      const diff = (lumaBuffer[i] ?? mean) - mean;
      sqDiffSum += diff * diff;
    }
    const stdDev = Math.sqrt(sqDiffSum / pixelCount);

    return scoreImageQuality(mean, stdDev, hasHand);
  };
}
