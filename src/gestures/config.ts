/**
 * Central configuration for gesture thresholds, hysteresis, and active region mapping.
 * All thresholds are normalized by hand size (wrist to middle MCP) unless noted.
 */
export const GESTURE_CONFIG = {
  /** Hand-size-normalized thumb-index distance to enter a pinch. */
  PINCH_ENTER: 0.22,
  /** Must open past this ratio to release a pinch (hysteresis gap prevents flicker). */
  PINCH_EXIT: 0.38,
  /** Tip-to-wrist vs PIP-to-wrist ratio required for a finger to count as extended. */
  EXTENDED_MARGIN: 1.1,
  /** Consecutive frames a candidate gesture must persist before switching in. */
  MIN_FRAMES_ENTER: 3,
  /** Consecutive frames required to exit pinch/fist. */
  MIN_FRAMES_EXIT: 2,
  /** Dwell duration (ms) to trigger a point-select. */
  DWELL_MS: 700,
  /** Minimum palm-center speed (normalized screen widths / second) to trigger a swipe. */
  SWIPE_MIN_SPEED: 1.6,
  /** Minimum horizontal travel inside the swipe window. */
  SWIPE_MIN_DISTANCE: 0.25,
  /** Sliding time window (ms) for swipe velocity/displacement evaluation. */
  SWIPE_WINDOW_MS: 250,
  /** Cooldown (ms) after a swipe before another can fire. */
  SWIPE_COOLDOWN_MS: 600,
  /** Grace period (ms) to hold state through brief tracking dropouts. */
  TRACKING_LOST_GRACE_MS: 150,
  /** Central camera sub-region [0..1] mapped to the full screen to reduce arm fatigue. */
  ACTIVE_REGION: { x: 0.15, y: 0.15, w: 0.7, h: 0.7 },
} as const;

export type ActiveRegion = {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
};
