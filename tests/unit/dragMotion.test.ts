import { describe, expect, it } from "vitest";
import {
  DEFAULT_DRAG_MOTION_PARAMS,
  computeDragMotion,
  decaySpin,
  dragMotion,
} from "../../src/scene/dragMotion";

describe("dragMotion", () => {
  it("returns exact zeros for zero velocity", () => {
    expect(dragMotion(0, 0)).toEqual({
      leanZ: 0,
      leanX: 0,
      yawRate: 0,
      pitchRate: 0,
    });
  });

  it("respects deadzone on both axes", () => {
    const dz = DEFAULT_DRAG_MOTION_PARAMS.deadzone;
    expect(dragMotion(dz, 0)).toEqual({
      leanZ: 0,
      leanX: 0,
      yawRate: 0,
      pitchRate: 0,
    });
    expect(dragMotion(-dz, dz * 0.5)).toEqual({
      leanZ: 0,
      leanX: 0,
      yawRate: 0,
      pitchRate: 0,
    });
    expect(dragMotion(0, -dz)).toEqual({
      leanZ: 0,
      leanX: 0,
      yawRate: 0,
      pitchRate: 0,
    });

    const justOutside = dragMotion(dz + 0.05, 0);
    expect(justOutside.leanZ).toBeLessThan(0);
    expect(justOutside.yawRate).toBeGreaterThan(0);
  });

  it("uses 'lean into travel' sign conventions", () => {
    // Dragging right (+vx): top leans right (negative rotation.z) and front turns right (+yawRate).
    const right = dragMotion(1.5, 0);
    expect(right.leanZ).toBeLessThan(0);
    expect(right.yawRate).toBeGreaterThan(0);
    expect(right.leanX).toBe(0);
    expect(right.pitchRate).toBe(0);

    // Dragging left (-vx): top leans left (positive rotation.z) and front turns left (-yawRate).
    const left = dragMotion(-1.5, 0);
    expect(left.leanZ).toBeGreaterThan(0);
    expect(left.yawRate).toBeLessThan(0);
    expect(left.leanX).toBe(0);
    expect(left.pitchRate).toBe(0);

    // Dragging up (+vy): nose tilts up (negative rotation.x) and pitches up (-pitchRate).
    const up = dragMotion(0, 1.5);
    expect(up.leanX).toBeLessThan(0);
    expect(up.pitchRate).toBeLessThan(0);
    expect(up.leanZ).toBe(0);
    expect(up.yawRate).toBe(0);
  });

  it("is strictly symmetric for left vs right and up vs down drags", () => {
    const right = dragMotion(2.2, 0.8);
    const left = dragMotion(-2.2, 0.8);
    expect(left.leanZ).toBeCloseTo(-right.leanZ, 10);
    expect(left.yawRate).toBeCloseTo(-right.yawRate, 10);
    expect(left.leanX).toBeCloseTo(right.leanX, 10);
    expect(left.pitchRate).toBeCloseTo(right.pitchRate, 10);

    const up = dragMotion(0, 2.2);
    const down = dragMotion(0, -2.2);
    expect(down.leanX).toBeCloseTo(-up.leanX, 10);
    expect(down.pitchRate).toBeCloseTo(-up.pitchRate, 10);
  });

  it("clamps lean, pitch, yaw rate, and pitch rate to configured limits", () => {
    const params = DEFAULT_DRAG_MOTION_PARAMS;
    const hugePos = dragMotion(100, 100, params);
    expect(hugePos.leanZ).toBe(-params.maxLeanRad);
    expect(hugePos.leanX).toBe(-params.maxPitchRad);
    expect(hugePos.yawRate).toBe(params.maxYawRate);
    expect(hugePos.pitchRate).toBe(-params.maxPitchRate);

    const hugeNeg = dragMotion(-100, -100, params);
    expect(hugeNeg.leanZ).toBe(params.maxLeanRad);
    expect(hugeNeg.leanX).toBe(params.maxPitchRad);
    expect(hugeNeg.yawRate).toBe(-params.maxYawRate);
    expect(hugeNeg.pitchRate).toBe(params.maxPitchRate);
  });

  it("scales with strength and returns zeros when strength is 0", () => {
    const off = dragMotion(2, 1, { ...DEFAULT_DRAG_MOTION_PARAMS, strength: 0 });
    expect(off).toEqual({ leanZ: 0, leanX: 0, yawRate: 0, pitchRate: 0 });

    const normal = dragMotion(1, 0, { ...DEFAULT_DRAG_MOTION_PARAMS, strength: 1 });
    const boosted = dragMotion(1, 0, { ...DEFAULT_DRAG_MOTION_PARAMS, strength: 1.5 });
    expect(boosted.leanZ).toBeCloseTo(normal.leanZ * 1.5, 10);
    expect(boosted.yawRate).toBeCloseTo(normal.yawRate * 1.5, 10);
  });

  it("writes into a caller-supplied output object without allocating a new one", () => {
    const out = { leanZ: 99, leanX: 99, yawRate: 99, pitchRate: 99 };
    const returned = computeDragMotion(1.5, -0.8, DEFAULT_DRAG_MOTION_PARAMS, out);
    expect(returned).toBe(out);
    expect(out.leanZ).toBeLessThan(0);
    expect(out.leanX).toBeGreaterThan(0);
    expect(out.yawRate).toBeGreaterThan(0);
    expect(out.pitchRate).toBeGreaterThan(0);
  });
});

describe("decaySpin", () => {
  it("decays spin exponentially and is frame-rate independent", () => {
    const start = 5.0;
    const rate = DEFAULT_DRAG_MOTION_PARAMS.spinDecayPerSec;

    // One 0.5 s step equals thirty 1/60 s steps.
    const single = decaySpin(start, 0.5, rate);
    let stepped = start;
    for (let i = 0; i < 30; i += 1) {
      stepped = decaySpin(stepped, 1 / 60, rate);
    }
    expect(stepped).toBeCloseTo(single, 8);
    expect(Math.abs(stepped)).toBeLessThan(Math.abs(start));

    // Settles below 10% within 0.6–0.9 s window.
    const after075 = decaySpin(start, 0.75, rate);
    expect(Math.abs(after075)).toBeLessThan(start * 0.1);
  });

  it("preserves sign for negative spin and handles zero/negative dt", () => {
    expect(decaySpin(-4, 0.2)).toBeLessThan(0);
    expect(decaySpin(-4, 0.2)).toBeGreaterThan(-4);
    expect(decaySpin(4, 0)).toBe(4);
    expect(decaySpin(4, -0.5)).toBe(4);
    expect(decaySpin(0, 0.5)).toBe(0);
  });
});
