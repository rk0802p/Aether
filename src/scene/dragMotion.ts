export type DragMotionParams = {
  /** Minimum speed (world units/s) before tilt and spin engage. */
  deadzone: number;
  /** Roll (rotation.z) radians per unit horizontal velocity (world units/s). */
  leanGain: number;
  /** Pitch (rotation.x) radians per unit vertical velocity (world units/s). */
  pitchGain: number;
  /** Yaw angular velocity (rad/s) per unit horizontal velocity (world units/s). */
  yawGain: number;
  /** Pitch angular velocity (rad/s) per unit vertical velocity (world units/s). */
  pitchSpinGain: number;
  /** Maximum absolute roll lean angle in radians (~0.3 rad ≈ 17 deg). */
  maxLeanRad: number;
  /** Maximum absolute pitch angle in radians (~0.32 rad ≈ 18.3 deg). */
  maxPitchRad: number;
  /** Maximum absolute yaw spin rate in rad/s (~6 rad/s). */
  maxYawRate: number;
  /** Maximum absolute pitch spin rate in rad/s (~6 rad/s). */
  maxPitchRate: number;
  /** Exponential decay rate (1/s) for leftover spin momentum after release. */
  spinDecayPerSec: number;
  /** User-configurable multiplier (0 = off, 1 = 100%, 1.5 = 150%). */
  strength: number;
};

export type DragMotionOutput = {
  leanZ: number;
  leanX: number;
  yawRate: number;
  pitchRate: number;
};

export const DEFAULT_DRAG_MOTION_PARAMS: DragMotionParams = {
  deadzone: 0.12,
  leanGain: 0.085,
  pitchGain: 0.085,
  yawGain: 1.35,
  pitchSpinGain: 1.35,
  maxLeanRad: 0.3,
  maxPitchRad: 0.3,
  maxYawRate: 6.0,
  maxPitchRate: 6.0,
  // 1/3.4 ≈ 0.294 s time constant: decays to 10% in ~0.68 s and 5% in ~0.88 s.
  spinDecayPerSec: 3.4,
  strength: 1,
};

function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function applyDeadzone(value: number, deadzone: number): number {
  const abs = Math.abs(value);
  if (abs <= deadzone) return 0;
  return value - Math.sign(value) * deadzone;
}

/**
 * Allocation-free writer variant for `useFrame`.
 *
 * Sign conventions (Three.js right-handed, camera looking down -Z):
 * - Dragging right (+vx): top leans right (-leanZ), front turns right (+yawRate).
 * - Dragging up (+vy): nose tilts up (-leanX), front pitches up (-pitchRate).
 */
export function computeDragMotion(
  vx: number,
  vy: number,
  params: DragMotionParams,
  out: DragMotionOutput,
): DragMotionOutput {
  if (
    !Number.isFinite(vx) ||
    !Number.isFinite(vy) ||
    !Number.isFinite(params.strength) ||
    params.strength <= 0
  ) {
    out.leanZ = 0;
    out.leanX = 0;
    out.yawRate = 0;
    out.pitchRate = 0;
    return out;
  }

  const effVx = applyDeadzone(vx, Math.max(0, params.deadzone));
  const effVy = applyDeadzone(vy, Math.max(0, params.deadzone));
  const s = params.strength;

  const leanZ = -clamp(
    effVx * params.leanGain * s,
    -params.maxLeanRad,
    params.maxLeanRad,
  );
  const leanX = -clamp(
    effVy * params.pitchGain * s,
    -params.maxPitchRad,
    params.maxPitchRad,
  );
  const yawRate = clamp(
    effVx * params.yawGain * s,
    -params.maxYawRate,
    params.maxYawRate,
  );
  const pitchRate = -clamp(
    effVy * params.pitchSpinGain * s,
    -params.maxPitchRate,
    params.maxPitchRate,
  );

  // Normalize -0 to 0 for deterministic equality checks.
  out.leanZ = leanZ === 0 ? 0 : leanZ;
  out.leanX = leanX === 0 ? 0 : leanX;
  out.yawRate = yawRate === 0 ? 0 : yawRate;
  out.pitchRate = pitchRate === 0 ? 0 : pitchRate;
  return out;
}

/**
 * Pure mapping from smoothed product drag velocity (world units/s) to
 * inner-pivot lean angles (radians) and spin rates (rad/s).
 */
export function dragMotion(
  vx: number,
  vy: number,
  params: DragMotionParams = DEFAULT_DRAG_MOTION_PARAMS,
): DragMotionOutput {
  const out: DragMotionOutput = { leanZ: 0, leanX: 0, yawRate: 0, pitchRate: 0 };
  return computeDragMotion(vx, vy, params, out);
}

/**
 * Frame-rate independent exponential decay for leftover yaw spin momentum.
 */
export function decaySpin(
  spinRadPerSec: number,
  dt: number,
  decayPerSec: number = DEFAULT_DRAG_MOTION_PARAMS.spinDecayPerSec,
): number {
  if (!Number.isFinite(spinRadPerSec) || spinRadPerSec === 0) return 0;
  const safeDt = Number.isFinite(dt) && dt > 0 ? dt : 0;
  const safeRate = Number.isFinite(decayPerSec) && decayPerSec > 0 ? decayPerSec : 0;
  return spinRadPerSec * Math.exp(-safeRate * safeDt);
}
