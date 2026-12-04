import { describe, expect, it } from "vitest";
import { OneEuroFilter } from "../../src/filters/oneEuro";

describe("OneEuroFilter", () => {
  it("smooths stationary jitter while converging to the mean", () => {
    const filter = new OneEuroFilter(1.0, 0, 1.0);
    let output = 0;

    for (let i = 0; i < 30; i++) {
      const jitter = i % 2 === 0 ? 0.02 : -0.02;
      output = filter.filter(0.5 + jitter, i * 33);
    }

    expect(Math.abs(output - 0.5)).toBeLessThan(0.015);
  });

  it("tracks a step change without overshooting", () => {
    const filter = new OneEuroFilter(1.2, 8, 1.0);
    filter.filter(0, 0);

    const samples: number[] = [];
    for (let i = 1; i <= 20; i++) {
      samples.push(filter.filter(1, i * 16));
    }

    for (const value of samples) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
    }
    expect(samples[samples.length - 1]).toBeGreaterThan(0.95);
  });

  it("resets history so re-entry starts immediately at the new sample", () => {
    const filter = new OneEuroFilter(1.2, 8, 1.0);
    filter.filter(0.1, 0);
    filter.filter(0.1, 16);

    filter.reset();
    expect(filter.filter(0.9, 500)).toBe(0.9);
  });
});
