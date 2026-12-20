export const DEFAULT_CAMERA_Z = 5.2;
export const DEFAULT_CAMERA_FOV_DEG = 45;
export const MIN_VISIBLE_WIDTH = 4.6;
export const MIN_VISIBLE_HEIGHT = 3.4;

/**
 * Computes the camera Z distance needed for the viewport at `aspect = width / height`
 * and vertical `fovDeg` to keep both `minWidth` (e.g. swatch row + padding) and
 * `minHeight` (product + pedestal/swatches) fully inside the frustum.
 *
 * Pure, allocation-free, safe to call in `useFrame` or resize handlers.
 */
export function computeResponsiveCameraZ(
  aspect: number,
  fovDeg: number = DEFAULT_CAMERA_FOV_DEG,
  minWidth: number = MIN_VISIBLE_WIDTH,
  minHeight: number = MIN_VISIBLE_HEIGHT,
  baseZ: number = DEFAULT_CAMERA_Z,
): number {
  const safeAspect = Math.max(0.25, Number.isFinite(aspect) ? aspect : 16 / 9);
  const halfVFovRad = (fovDeg * Math.PI) / 360;
  const tanHalfVFov = Math.tan(halfVFovRad);
  const tanHalfHFov = tanHalfVFov * safeAspect;

  const zForWidth = minWidth / (2 * Math.max(tanHalfHFov, 1e-4));
  const zForHeight = minHeight / (2 * Math.max(tanHalfVFov, 1e-4));

  return Math.max(baseZ, zForWidth, zForHeight);
}
