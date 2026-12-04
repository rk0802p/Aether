import { describe, expect, it } from "vitest";
import { createClutch } from "../../src/gestures/clutch";
import { GESTURE_CONFIG } from "../../src/gestures/config";
import { createGestureEngine } from "../../src/gestures/index";
import type { InputEvent } from "../../src/input/inputBus";
import type { HandFrame } from "../../src/tracking/types";
import pinchNormalFixture from "../fixtures/pinch_normal.json";

describe("createClutch", () => {
  it("engages after holding a still open palm for CLUTCH_ENGAGE_MS", () => {
    const clutch = createClutch(GESTURE_CONFIG);

    expect(clutch.update("open", true, 0.5, 0.5, 0).engaged).toBe(false);
    expect(clutch.update("open", true, 0.51, 0.5, 400).engaged).toBe(false);

    const engaged = clutch.update("open", true, 0.51, 0.5, 800);
    expect(engaged.engaged).toBe(true);
    expect(engaged.changed).toBe(true);
    expect(engaged.progress).toBe(1);
  });

  it("resets hold progress when palm moves beyond CLUTCH_STILL_RADIUS or gesture changes", () => {
    const clutch = createClutch(GESTURE_CONFIG);

    clutch.update("open", true, 0.5, 0.5, 0);
    clutch.update("open", true, 0.5, 0.5, 500);
    // Sudden movement resets anchor & timer
    const moved = clutch.update("open", true, 0.7, 0.5, 600);
    expect(moved.engaged).toBe(false);
    expect(moved.progress).toBe(0);

    // Non-open gesture resets progress
    clutch.update("open", true, 0.7, 0.5, 1000);
    const closed = clutch.update("fist", true, 0.7, 0.5, 1100);
    expect(closed.progress).toBe(0);
  });

  it("auto-disengages after CLUTCH_IDLE_MS without a hand", () => {
    const clutch = createClutch(GESTURE_CONFIG);
    clutch.update("open", true, 0.5, 0.5, 0);
    clutch.update("open", true, 0.5, 0.5, 800);
    expect(clutch.isEngaged()).toBe(true);

    expect(clutch.update("none", false, 0, 0, 1000).engaged).toBe(true);
    expect(clutch.update("none", false, 0, 0, 4999).engaged).toBe(true);
    const timedOut = clutch.update("none", false, 0, 0, 5000);
    expect(timedOut.engaged).toBe(false);
    expect(timedOut.changed).toBe(true);
  });

  it("blocks scene events in gestureEngine while disengaged", () => {
    const engine = createGestureEngine(undefined, { clutchEnabled: true });
    const events: InputEvent[] = [];

    for (const raw of pinchNormalFixture) {
      const frame: HandFrame = {
        timestampMs: raw.t,
        inferenceMs: 4,
        videoWidth: raw.videoWidth,
        videoHeight: raw.videoHeight,
        hands: raw.hands.map((h) => ({
          handedness: "Right",
          landmarks: h.landmarks.map(([x = 0, y = 0, z = 0]) => ({ x, y, z })),
        })),
      };
      engine.processFrame(frame, (e) => {
        events.push(e);
      });
    }

    // Only tracking events should be emitted while disengaged
    expect(events.every((e) => e.type === "tracking")).toBe(true);
  });
});
