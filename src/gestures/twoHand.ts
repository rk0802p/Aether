const MIN_SCALE = 0.5;
const MAX_SCALE = 2.5;
const MIN_START_DIST = 1e-4;

export type TwoHandResult = {
  active: boolean;
  factor: number;
  rotateRad: number;
};

export type TwoHandTracker = {
  update: (
    bothPinching: boolean,
    ax: number,
    ay: number,
    bx: number,
    by: number,
  ) => TwoHandResult | null;
  reset: () => void;
};

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

function wrapAngleRad(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Tracks two-hand pinch gestures to emit clamped scale factor [0.5..2.5]
 * and wrapped inter-hand rotation delta (radians).
 */
export function createTwoHandTracker(): TwoHandTracker {
  let active = false;
  let startDistance = 1;
  let startAngle = 0;

  const result: TwoHandResult = {
    active: false,
    factor: 1,
    rotateRad: 0,
  };

  const reset = (): void => {
    active = false;
    startDistance = 1;
    startAngle = 0;
    result.active = false;
    result.factor = 1;
    result.rotateRad = 0;
  };

  const update = (
    bothPinching: boolean,
    ax: number,
    ay: number,
    bx: number,
    by: number,
  ): TwoHandResult | null => {
    if (!bothPinching) {
      if (active) {
        reset();
      }
      return null;
    }

    const dx = bx - ax;
    const dy = by - ay;
    const dist = Math.max(Math.hypot(dx, dy), MIN_START_DIST);
    const angle = Math.atan2(dy, dx);

    if (!active) {
      active = true;
      startDistance = dist;
      startAngle = angle;
      result.active = true;
      result.factor = 1;
      result.rotateRad = 0;
      return result;
    }

    result.active = true;
    result.factor = clamp(dist / startDistance, MIN_SCALE, MAX_SCALE);
    result.rotateRad = wrapAngleRad(angle - startAngle);
    return result;
  };

  return { update, reset };
}
