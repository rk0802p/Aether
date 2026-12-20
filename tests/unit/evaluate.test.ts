import { describe, expect, it } from "vitest";
import { evaluateGestureSuites, type EvalSuite } from "../../src/gestures/evaluate";
import fistRotateFixture from "../fixtures/fist_rotate.json";
import pinchNormalFixture from "../fixtures/pinch_normal.json";
import pointNormalFixture from "../fixtures/point_normal.json";
import swipeFastFixture from "../fixtures/swipe_fast.json";

const SUITES: readonly EvalSuite[] = [
  { name: "point_normal", expected: "point", frames: pointNormalFixture as EvalSuite["frames"] },
  { name: "pinch_normal", expected: "pinch", frames: pinchNormalFixture as EvalSuite["frames"] },
  { name: "fist_rotate", expected: "fist", frames: fistRotateFixture as EvalSuite["frames"] },
  { name: "swipe_fast", expected: "open", frames: swipeFastFixture as EvalSuite["frames"] },
];

describe("evaluateGestureSuites", () => {
  it("computes per-gesture precision, recall, and false-trigger rates on 2D fixtures", () => {
    const report = evaluateGestureSuites(SUITES, "2d");
    expect(report.mode).toBe("2d");
    expect(report.totalFrames).toBeGreaterThan(0);
    expect(report.accuracyPct).toBeGreaterThan(90);
    expect(report.swipeFalsePositives).toBe(0);
    expect(report.pinchFalsePositives).toBe(0);
    expect(report.perGesture.point.precision).toBeGreaterThan(0.9);
    expect(report.perGesture.pinch.recall).toBeGreaterThan(0.9);
    expect(report.perGesture.fist.recall).toBeGreaterThan(0.9);
    expect(report.perGesture.open.recall).toBeGreaterThan(0.9);
  });

  it("reports has3dData=false when fixtures lack worldLandmarks", () => {
    const report3d = evaluateGestureSuites(SUITES, "3d");
    expect(report3d.mode).toBe("3d");
    expect(report3d.has3dData).toBe(false);
  });
});
