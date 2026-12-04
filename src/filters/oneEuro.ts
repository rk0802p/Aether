class LowPassFilter {
  private y: number | null = null;

  filter(x: number, alpha: number): number {
    this.y = this.y === null ? x : alpha * x + (1 - alpha) * this.y;
    return this.y;
  }

  reset(): void {
    this.y = null;
  }
}

function smoothingAlpha(cutoffHz: number, dtSec: number): number {
  const tau = 1 / (2 * Math.PI * cutoffHz);
  return 1 / (1 + tau / dtSec);
}

/**
 * Adaptive One Euro low-pass filter: smooths aggressively at rest to kill jitter
 * and raises cutoff frequency with speed to minimize lag during fast motion.
 */
export class OneEuroFilter {
  private readonly xFilter = new LowPassFilter();
  private readonly dxFilter = new LowPassFilter();
  private lastTMs: number | null = null;
  private lastValue = 0;
  private readonly minCutoffHz: number;
  private readonly beta: number;
  private readonly dCutoffHz: number;

  /**
   * @param minCutoffHz Minimum cutoff frequency in Hz (default 1.2; lower = smoother at rest).
   * @param beta Speed coefficient (default 8; higher = less lag for normalized [0..1] coords).
   * @param dCutoffHz Cutoff frequency in Hz for velocity estimation (default 1.0).
   */
  constructor(minCutoffHz = 1.2, beta = 8, dCutoffHz = 1.0) {
    this.minCutoffHz = minCutoffHz;
    this.beta = beta;
    this.dCutoffHz = dCutoffHz;
  }

  /**
   * Filters a scalar sample at timestamp `tMs` (milliseconds, monotonically increasing).
   * Returns the smoothed scalar in the same units/range as `value`.
   */
  filter(value: number, tMs: number): number {
    if (this.lastTMs === null) {
      this.lastTMs = tMs;
      this.lastValue = value;
      this.dxFilter.filter(0, 1);
      return this.xFilter.filter(value, 1);
    }

    const dtSec = Math.max((tMs - this.lastTMs) / 1000, 1e-3);
    this.lastTMs = tMs;

    const rawVelocity = (value - this.lastValue) / dtSec;
    this.lastValue = value;

    const velocity = this.dxFilter.filter(
      rawVelocity,
      smoothingAlpha(this.dCutoffHz, dtSec),
    );
    const cutoffHz = this.minCutoffHz + this.beta * Math.abs(velocity);
    return this.xFilter.filter(value, smoothingAlpha(cutoffHz, dtSec));
  }

  /** Resets filter history; call when tracking is lost so re-entry does not slide. */
  reset(): void {
    this.lastTMs = null;
    this.lastValue = 0;
    this.xFilter.reset();
    this.dxFilter.reset();
  }
}
