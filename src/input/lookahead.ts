const MAX_LOOKAHEAD_OFFSET_NDC = 0.08;

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/**
 * Predicts visual cursor position in NDC using filtered velocity and lookaheadMs,
 * clamping displacement to avoid overshoot. Never use for hit-testing selects.
 */
export function computeLookahead(
  xNdc: number,
  yNdc: number,
  vxPerSec: number,
  vyPerSec: number,
  lookaheadMs: number,
  enabled: boolean,
  out: [number, number] = [0, 0],
): [number, number] {
  if (!enabled || lookaheadMs <= 0) {
    out[0] = xNdc;
    out[1] = yNdc;
    return out;
  }

  const dtSec = lookaheadMs / 1000;
  const dx = clamp(vxPerSec * dtSec, -MAX_LOOKAHEAD_OFFSET_NDC, MAX_LOOKAHEAD_OFFSET_NDC);
  const dy = clamp(vyPerSec * dtSec, -MAX_LOOKAHEAD_OFFSET_NDC, MAX_LOOKAHEAD_OFFSET_NDC);

  out[0] = clamp(xNdc + dx, -1, 1);
  out[1] = clamp(yNdc + dy, -1, 1);
  return out;
}
