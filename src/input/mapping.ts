import { GESTURE_CONFIG, type ActiveRegion } from "../gestures/config";

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

/**
 * Mirrors a normalized horizontal coordinate [0..1] for selfie-camera alignment.
 * This is the single place in the codebase where horizontal mirroring occurs.
 */
export function mirrorX(x: number): number {
  return 1 - x;
}

/**
 * Remaps mirrored normalized [0..1] camera coordinates from the configured active
 * region to full-screen normalized [0..1] coordinates, clamping outside the region.
 */
export function mapToActiveRegion(
  mirroredX: number,
  y: number,
  region: ActiveRegion = GESTURE_CONFIG.ACTIVE_REGION,
  out: [number, number] = [0, 0],
): [number, number] {
  const normX = region.w > 0 ? clamp01((mirroredX - region.x) / region.w) : 0.5;
  const normY = region.h > 0 ? clamp01((y - region.y) / region.h) : 0.5;
  out[0] = normX;
  out[1] = normY;
  return out;
}

/**
 * Converts normalized screen coordinates [0..1] (top-left origin) to Three.js NDC [-1, 1]
 * (+X right, +Y up).
 */
export function normalizedToNdc(
  normX: number,
  normY: number,
  out: [number, number] = [0, 0],
): [number, number] {
  const ndcX = clamp01(normX) * 2 - 1;
  const ndcY = 1 - clamp01(normY) * 2;
  out[0] = ndcX === 0 ? 0 : ndcX;
  out[1] = ndcY === 0 ? 0 : ndcY;
  return out;
}

/**
 * Full camera-to-NDC pipeline: mirrors X once, remaps through the active region,
 * and converts to [-1, 1] NDC. Reuses `out` when provided to avoid hot-path allocations.
 */
export function mapCameraPointToNdc(
  rawX: number,
  rawY: number,
  region: ActiveRegion = GESTURE_CONFIG.ACTIVE_REGION,
  out: [number, number] = [0, 0],
): [number, number] {
  const mirrored = mirrorX(rawX);
  mapToActiveRegion(mirrored, rawY, region, out);
  return normalizedToNdc(out[0], out[1], out);
}
