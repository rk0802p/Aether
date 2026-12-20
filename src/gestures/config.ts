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
  /** Maximum NDC cursor drift allowed during dwell before the timer resets. */
  DWELL_RADIUS_NDC: 0.06,
  /** Maximum duration (ms) of a quick pinch-and-release to count as a tap select. */
  PINCH_TAP_MAX_MS: 250,
  /** Maximum NDC cursor movement allowed during a pinch-tap select. */
  PINCH_TAP_MAX_MOVE_NDC: 0.03,
  /** Minimum palm-center speed (normalized screen widths / second) to trigger a swipe. */
  SWIPE_MIN_SPEED: 1.6,
  /** Minimum horizontal travel inside the swipe window. */
  SWIPE_MIN_DISTANCE: 0.25,
  /** Sliding time window (ms) for swipe velocity/displacement evaluation. */
  SWIPE_WINDOW_MS: 250,
  /** Cooldown (ms) after a swipe before another can fire. */
  SWIPE_COOLDOWN_MS: 600,
  /** Suppression window (ms) after releasing pinch/fist so a relaxing hand never swipes. */
  SWIPE_POST_RELEASE_SUPPRESS_MS: 300,
  /** Grace period (ms) to hold state through brief tracking dropouts. */
  TRACKING_LOST_GRACE_MS: 150,
  /** Hold duration (ms) of a still open palm to engage the gesture clutch. */
  CLUTCH_ENGAGE_MS: 800,
  /** Maximum normalized palm movement per frame window allowed while engaging clutch. */
  CLUTCH_STILL_RADIUS: 0.06,
  /** Idle duration (ms) with no hand or `none` gesture before auto-disengaging clutch. */
  CLUTCH_IDLE_MS: 4000,
  /** Minimum mean luma (0..255) before warning about a dark room. */
  QUALITY_MIN_LUMA: 60,
  /** Maximum mean luma (0..255) before warning about washed-out lighting. */
  QUALITY_MAX_LUMA: 215,
  /** Minimum luma standard deviation (0..255) before warning about flat contrast. */
  QUALITY_MIN_STDDEV: 25,
  /** Central camera sub-region [0..1] mapped to the full screen to reduce arm fatigue. */
  ACTIVE_REGION: { x: 0.15, y: 0.15, w: 0.7, h: 0.7 },
} as const;

export type ActiveRegion = {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
};

export type GestureConfig = {
  PINCH_ENTER: number;
  PINCH_EXIT: number;
  EXTENDED_MARGIN: number;
  MIN_FRAMES_ENTER: number;
  MIN_FRAMES_EXIT: number;
  DWELL_MS: number;
  DWELL_RADIUS_NDC: number;
  PINCH_TAP_MAX_MS: number;
  PINCH_TAP_MAX_MOVE_NDC: number;
  SWIPE_MIN_SPEED: number;
  SWIPE_MIN_DISTANCE: number;
  SWIPE_WINDOW_MS: number;
  SWIPE_COOLDOWN_MS: number;
  SWIPE_POST_RELEASE_SUPPRESS_MS: number;
  TRACKING_LOST_GRACE_MS: number;
  CLUTCH_ENGAGE_MS: number;
  CLUTCH_STILL_RADIUS: number;
  CLUTCH_IDLE_MS: number;
  QUALITY_MIN_LUMA: number;
  QUALITY_MAX_LUMA: number;
  QUALITY_MIN_STDDEV: number;
  ACTIVE_REGION: ActiveRegion;
};

export function createGestureConfig(
  overrides?: Partial<GestureConfig>,
): GestureConfig {
  return {
    ...GESTURE_CONFIG,
    ...overrides,
  };
}
