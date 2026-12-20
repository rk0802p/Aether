import { describe, expect, it } from "vitest";
import { classifyHand } from "../../src/gestures/classify";
import { GESTURE_CONFIG } from "../../src/gestures/config";
import { createGestureEngine } from "../../src/gestures/index";
import { createHandStateMachine } from "../../src/gestures/stateMachine";
import { createSwipeDetector } from "../../src/gestures/swipe";
import { createTwoHandTracker } from "../../src/gestures/twoHand";
import type { InputEvent } from "../../src/input/inputBus";
import type { HandFrame, Landmark } from "../../src/tracking/types";
import fistRotateFixture from "../fixtures/fist_rotate.json";
import pinchNormalFixture from "../fixtures/pinch_normal.json";
import pointNormalFixture from "../fixtures/point_normal.json";
import swipeFastFixture from "../fixtures/swipe_fast.json";

type FixtureFrame = {
  t: number;
  videoWidth: number;
  videoHeight: number;
  hands: Array<{
    handedness: "Left" | "Right";
    landmarks: number[][];
  }>;
};

function toHandFrame(f: FixtureFrame): HandFrame {
  return {
    timestampMs: f.t,
    inferenceMs: 5,
    videoWidth: f.videoWidth,
    videoHeight: f.videoHeight,
    hands: f.hands.map((h) => ({
      handedness: h.handedness,
      landmarks: h.landmarks.map(([x = 0, y = 0, z = 0]) => ({ x, y, z })),
    })),
  };
}

function runFixture(frames: FixtureFrame[]): {
  events: InputEvent[];
  finalGesture: string;
} {
  const engine = createGestureEngine();
  const events: InputEvent[] = [];
  let finalGesture = "none";

  for (const raw of frames) {
    const state = engine.processFrame(toHandFrame(raw), (e) => {
      events.push(e);
    });
    finalGesture = state.primaryGesture;
  }

  return { events, finalGesture };
}

describe("gesture fixtures & engine", () => {
  it("detects point and emits dwell select after DWELL_MS", () => {
    const { events, finalGesture } = runFixture(pointNormalFixture as FixtureFrame[]);
    expect(finalGesture).toBe("point");
    expect(events.some((e) => e.type === "select")).toBe(true);
    expect(events.some((e) => e.type === "room-change")).toBe(false);
  });

  it("detects mirrored Left-hand point identically to Right-hand point", () => {
    const mirroredLeft = (pointNormalFixture as FixtureFrame[]).map((f) => ({
      ...f,
      hands: f.hands.map((h) => ({
        handedness: "Left" as const,
        landmarks: h.landmarks.map(([x = 0, y = 0, z = 0]) => [1 - x, y, z]),
      })),
    }));
    const { events, finalGesture } = runFixture(mirroredLeft);
    expect(finalGesture).toBe("point");
    expect(events.some((e) => e.type === "select")).toBe(true);
  });

  it("detects pinch and emits grab-start and grab-move", () => {
    const { events, finalGesture } = runFixture(pinchNormalFixture as FixtureFrame[]);
    expect(finalGesture).toBe("pinch");
    expect(events.some((e) => e.type === "grab-start")).toBe(true);
    expect(events.some((e) => e.type === "grab-move")).toBe(true);
  });

  it("detects rotating fist and never triggers a false swipe", () => {
    const { events, finalGesture } = runFixture(fistRotateFixture as FixtureFrame[]);
    expect(finalGesture).toBe("fist");
    expect(events.some((e) => e.type === "rotate")).toBe(true);
    expect(events.some((e) => e.type === "room-change")).toBe(false);
  });

  it("detects fast open-palm swipe and emits room-change", () => {
    const { events, finalGesture } = runFixture(swipeFastFixture as FixtureFrame[]);
    expect(finalGesture).toBe("open");
    const roomEvents = events.filter((e) => e.type === "room-change");
    expect(roomEvents).toHaveLength(1);
    expect(roomEvents[0]).toEqual({ type: "room-change", direction: 1 });
  });
});

describe("hysteresis, state machine, swipe, and two-hand math", () => {
  it("applies pinch enter/exit hysteresis gap without flicker", () => {
    const rawFirst = (pinchNormalFixture as FixtureFrame[])[0];
    if (!rawFirst) throw new Error("Missing pinch fixture frame");
    const firstPinchFrame = toHandFrame(rawFirst);
    const firstHand = firstPinchFrame.hands[0];
    if (!firstHand) throw new Error("Missing pinch fixture hand");
    const lm: Landmark[] = firstHand.landmarks.map((p) => ({ ...p }));
    // Place thumb-index distance right in the hysteresis gap (ratio ~0.30, between 0.22 and 0.38)
    // handSize is 0.15, so 0.30 * 0.15 = 0.045
    lm[4] = { x: 0.5, y: 0.5, z: 0 };
    lm[8] = { x: 0.5, y: 0.545, z: 0 };

    expect(classifyHand(lm, "none", 4 / 3)).not.toBe("pinch");
    expect(classifyHand(lm, "pinch", 4 / 3)).toBe("pinch");
  });

  it("requires MIN_FRAMES_ENTER to switch and holds through brief tracking loss", () => {
    const sm = createHandStateMachine(GESTURE_CONFIG);

    expect(sm.update("pinch", 0).current).toBe("none");
    expect(sm.update("pinch", 33).current).toBe("none");
    expect(sm.update("pinch", 66).current).toBe("pinch");

    // Brief 100ms dropout (< TRACKING_LOST_GRACE_MS = 150ms) keeps pinch
    const briefLoss = sm.update(null, 166);
    expect(briefLoss.current).toBe("pinch");
    expect(briefLoss.isLost).toBe(false);

    // Recovery restores cleanly
    expect(sm.update("pinch", 199).current).toBe("pinch");

    // Extended dropout (>= 150ms) resets to none
    sm.update(null, 232);
    const expired = sm.update(null, 400);
    expect(expired.current).toBe("none");
    expect(expired.isLost).toBe(true);
  });

  it("enforces swipe cooldown and post-release suppression", () => {
    const swipe = createSwipeDetector(GESTURE_CONFIG);
    swipe.suppressUntil(300);
    expect(swipe.update(true, 0.2, 100)).toBeNull();
    expect(swipe.update(true, 0.4, 150)).toBeNull();
    expect(swipe.update(true, 0.7, 200)).toBeNull();

    // After suppression expires, a fast swipe fires once and then respects cooldown
    expect(swipe.update(true, 0.2, 400)).toBeNull();
    expect(swipe.update(true, 0.4, 440)).toBeNull();
    expect(swipe.update(true, 0.65, 480)).toBe(1);
    expect(swipe.update(true, 0.9, 520)).toBeNull();
  });

  it("clamps two-hand scale to [0.5, 2.5] and wraps angle delta across +/-PI", () => {
    const twoHand = createTwoHandTracker();
    // Initial distance = 0.4, angle = 0
    const entry = twoHand.update(true, 0.3, 0.5, 0.7, 0.5);
    expect(entry?.factor).toBeCloseTo(1);
    expect(entry?.rotateRad).toBeCloseTo(0);

    // Distance = 1.2 -> 3x -> clamped to 2.5; angle = PI/2
    const scaledUp = twoHand.update(true, 0.5, -0.1, 0.5, 1.1);
    expect(scaledUp?.factor).toBe(2.5);
    expect(scaledUp?.rotateRad).toBeCloseTo(Math.PI / 2);

    // Distance = 0.05 -> 0.125x -> clamped to 0.5
    const scaledDown = twoHand.update(true, 0.5, 0.5, 0.55, 0.5);
    expect(scaledDown?.factor).toBe(0.5);
  });

  it("preserves baseScale and baseRotateRad across two-hand sessions", () => {
    const twoHand = createTwoHandTracker();
    const entry = twoHand.update(true, 0.3, 0.5, 0.7, 0.5, 1.6, 0.4);
    expect(entry?.factor).toBeCloseTo(1.6);
    expect(entry?.rotateRad).toBeCloseTo(0.4);

    // Halving distance halves 1.6 -> 0.8
    const scaled = twoHand.update(true, 0.4, 0.5, 0.6, 0.5, 1.6, 0.4);
    expect(scaled?.factor).toBeCloseTo(0.8);
  });

  it("prefers dominant handedness when two hands are present", () => {
    const engine = createGestureEngine(undefined, { preferredHandedness: "Left" });
    const firstPoint = (pointNormalFixture as FixtureFrame[])[0];
    expect(firstPoint).toBeDefined();
    if (!firstPoint) return;

    const rightLm = firstPoint.hands[0]?.landmarks.map(([x = 0, y = 0, z = 0]) => ({ x, y, z })) ?? [];
    const leftLm: Landmark[] = rightLm.map((l) => ({ x: 1 - l.x, y: l.y, z: l.z }));

    const state = engine.processFrame(
      {
        timestampMs: 100,
        inferenceMs: 4,
        videoWidth: 640,
        videoHeight: 480,
        hands: [
          { handedness: "Right", landmarks: rightLm },
          { handedness: "Left", landmarks: leftLm },
        ],
      },
      () => {},
    );

    expect(state.primaryHandIndex).toBe(1);
  });

  it("keeps per-hand state machines bound when hand order swaps between frames", () => {
    const engine = createGestureEngine(undefined, { preferredHandedness: "auto" });
    const firstPinch = (pinchNormalFixture as FixtureFrame[])[0];
    const firstPoint = (pointNormalFixture as FixtureFrame[])[0];
    if (!firstPinch || !firstPoint) throw new Error("Missing fixtures");

    const pinchLm = (firstPinch.hands[0]?.landmarks ?? []).map(([x = 0, y = 0, z = 0]) => ({
      x: x - 0.25,
      y,
      z,
    }));
    const pointLm = (firstPoint.hands[0]?.landmarks ?? []).map(([x = 0, y = 0, z = 0]) => ({
      x: x + 0.25,
      y,
      z,
    }));

    // Frame 0: pinch hand at index 0, point hand at index 1
    engine.processFrame(
      {
        timestampMs: 0,
        inferenceMs: 4,
        videoWidth: 640,
        videoHeight: 480,
        hands: [
          { handedness: "Right", landmarks: pinchLm },
          { handedness: "Left", landmarks: pointLm },
        ],
      },
      () => {},
    );
    engine.processFrame(
      {
        timestampMs: 33,
        inferenceMs: 4,
        videoWidth: 640,
        videoHeight: 480,
        hands: [
          { handedness: "Right", landmarks: pinchLm },
          { handedness: "Left", landmarks: pointLm },
        ],
      },
      () => {},
    );
    // Frame 2: swap order in array! Same physical Right pinch hand is now at index 1
    const s2 = engine.processFrame(
      {
        timestampMs: 66,
        inferenceMs: 4,
        videoWidth: 640,
        videoHeight: 480,
        hands: [
          { handedness: "Left", landmarks: pointLm },
          { handedness: "Right", landmarks: pinchLm },
        ],
      },
      () => {},
    );
    // Should still have accumulated all 3 pinch frames on the same physical hand
    expect(s2.primaryGesture).toBe("pinch");
  });

  it("emits select on quick stationary pinch-tap and not on slow or dragged pinch", () => {
    const firstPinch = (pinchNormalFixture as FixtureFrame[])[0];
    const firstPoint = (pointNormalFixture as FixtureFrame[])[0];
    if (!firstPinch || !firstPoint) throw new Error("Missing fixtures");
    const pinchLm = (firstPinch.hands[0]?.landmarks ?? []).map(([x = 0, y = 0, z = 0]) => ({
      x,
      y,
      z,
    }));
    // Release pinch in-place: keep index tip (8) stationary, open thumb tip (4)
    // and extend middle/ring/pinky so the hand classifies as "open".
    const openLm = pinchLm.map((l, idx) => {
      if (idx === 4) return { x: l.x + 0.15, y: l.y + 0.08, z: l.z };
      if (idx === 12 || idx === 16 || idx === 20) {
        return { x: l.x, y: l.y - 0.15, z: l.z };
      }
      return { ...l };
    });

    const engine = createGestureEngine();
    const events: InputEvent[] = [];
    const emit = (e: InputEvent) => {
      events.push(e);
    };

    // Quick pinch-tap (enter 3 frames, release 2 frames within <250ms and tiny movement)
    for (const t of [0, 33, 66]) {
      engine.processFrame(
        { timestampMs: t, inferenceMs: 4, videoWidth: 640, videoHeight: 480, hands: [{ handedness: "Right", landmarks: pinchLm }] },
        emit,
      );
    }
    for (const t of [100, 133]) {
      engine.processFrame(
        { timestampMs: t, inferenceMs: 4, videoWidth: 640, videoHeight: 480, hands: [{ handedness: "Right", landmarks: openLm }] },
        emit,
      );
    }
    expect(events.some((e) => e.type === "select")).toBe(true);

    // Slow pinch (>250ms) should NOT emit pinch-tap select
    events.length = 0;
    engine.reset();
    for (const t of [0, 33, 66, 150, 250, 350]) {
      engine.processFrame(
        { timestampMs: t, inferenceMs: 4, videoWidth: 640, videoHeight: 480, hands: [{ handedness: "Right", landmarks: pinchLm }] },
        emit,
      );
    }
    for (const t of [400, 433]) {
      engine.processFrame(
        { timestampMs: t, inferenceMs: 4, videoWidth: 640, videoHeight: 480, hands: [{ handedness: "Right", landmarks: openLm }] },
        emit,
      );
    }
    expect(events.some((e) => e.type === "select")).toBe(false);
  });

  it("uses 3D worldLandmarks when provided for depth-invariant pinch classification", () => {
    const firstPoint = (pointNormalFixture as FixtureFrame[])[0];
    if (!firstPoint) throw new Error("Missing point fixture");
    const lm2d: Landmark[] = (firstPoint.hands[0]?.landmarks ?? []).map(([x = 0, y = 0, z = 0]) => ({
      x,
      y,
      z,
    }));
    // World landmarks where thumb (4) and index (8) are very close in 3D (< 0.22 * handSize3)
    const worldLm: Landmark[] = lm2d.map((l) => ({ x: l.x, y: l.y, z: l.z }));
    const wrist = worldLm[0];
    if (wrist && worldLm[4] && worldLm[8]) {
      worldLm[4] = { x: wrist.x, y: wrist.y - 0.1, z: 0 };
      worldLm[8] = { x: wrist.x, y: wrist.y - 0.105, z: 0.005 };
    }
    expect(classifyHand(lm2d, "none", 4 / 3, GESTURE_CONFIG)).not.toBe("pinch");
    expect(classifyHand(lm2d, "none", 4 / 3, GESTURE_CONFIG, worldLm)).toBe("pinch");
  });

  it("produces identical gesture classes when fixtures include 3D worldLandmarks", () => {
    const cases: Array<[string, FixtureFrame[]]> = [
      ["point", pointNormalFixture as FixtureFrame[]],
      ["pinch", pinchNormalFixture as FixtureFrame[]],
      ["fist", fistRotateFixture as FixtureFrame[]],
      ["open", swipeFastFixture as FixtureFrame[]],
    ];
    for (const [expected, frames] of cases) {
      const aspect = (frames[0]?.videoWidth ?? 640) / (frames[0]?.videoHeight ?? 480);
      const engine3d = createGestureEngine();
      let final3d = "none";
      for (const raw of frames) {
        const frame3d: HandFrame = {
          timestampMs: raw.t,
          inferenceMs: 5,
          videoWidth: raw.videoWidth,
          videoHeight: raw.videoHeight,
          hands: raw.hands.map((h) => {
            const landmarks = h.landmarks.map(([x = 0, y = 0, z = 0]) => ({ x, y, z }));
            const worldLandmarks = landmarks.map((l) => ({
              x: l.x * aspect,
              y: l.y,
              z: l.z,
            }));
            return { handedness: h.handedness, landmarks, worldLandmarks };
          }),
        };
        final3d = engine3d.processFrame(frame3d, () => {}).primaryGesture;
      }
      expect(final3d).toBe(expected);
    }
  });

  it("pinch-tap fires exactly one select on swatch and suppresses select on dragged pinch/product", () => {
    const firstPinch = (pinchNormalFixture as FixtureFrame[])[0];
    if (!firstPinch) throw new Error("Missing pinch fixture");
    const baseLm = (firstPinch.hands[0]?.landmarks ?? []).map(([x = 0, y = 0, z = 0]) => ({
      x,
      y,
      z,
    }));
    const openLm = baseLm.map((l, idx) => {
      if (idx === 4) return { x: l.x + 0.15, y: l.y + 0.08, z: l.z };
      if (idx === 12 || idx === 16 || idx === 20) {
        return { x: l.x, y: l.y - 0.15, z: l.z };
      }
      return { ...l };
    });

    const engine = createGestureEngine();
    const events: InputEvent[] = [];
    const emit = (e: InputEvent) => {
      events.push(e);
    };

    // Quick stationary pinch-tap -> exactly one select (swatch target receives 1 select)
    for (const t of [0, 33, 66]) {
      engine.processFrame(
        { timestampMs: t, inferenceMs: 4, videoWidth: 640, videoHeight: 480, hands: [{ handedness: "Right", landmarks: baseLm }] },
        emit,
      );
    }
    for (const t of [100, 133, 166]) {
      engine.processFrame(
        { timestampMs: t, inferenceMs: 4, videoWidth: 640, videoHeight: 480, hands: [{ handedness: "Right", landmarks: openLm }] },
        emit,
      );
    }
    expect(events.filter((e) => e.type === "select")).toHaveLength(1);

    // Quick dragged pinch (moves > 0.03 NDC while grabbing product) -> zero select events
    events.length = 0;
    engine.reset();
    const shiftedLm = baseLm.map((l) => ({ x: l.x + 0.08, y: l.y, z: l.z }));
    engine.processFrame(
      { timestampMs: 0, inferenceMs: 4, videoWidth: 640, videoHeight: 480, hands: [{ handedness: "Right", landmarks: baseLm }] },
      emit,
    );
    engine.processFrame(
      { timestampMs: 33, inferenceMs: 4, videoWidth: 640, videoHeight: 480, hands: [{ handedness: "Right", landmarks: baseLm }] },
      emit,
    );
    engine.processFrame(
      { timestampMs: 66, inferenceMs: 4, videoWidth: 640, videoHeight: 480, hands: [{ handedness: "Right", landmarks: baseLm }] },
      emit,
    );
    engine.processFrame(
      { timestampMs: 99, inferenceMs: 4, videoWidth: 640, videoHeight: 480, hands: [{ handedness: "Right", landmarks: shiftedLm }] },
      emit,
    );
    const shiftedOpenLm = openLm.map((l) => ({ x: l.x + 0.08, y: l.y, z: l.z }));
    for (const t of [132, 165]) {
      engine.processFrame(
        { timestampMs: t, inferenceMs: 4, videoWidth: 640, videoHeight: 480, hands: [{ handedness: "Right", landmarks: shiftedOpenLm }] },
        emit,
      );
    }
    expect(events.filter((e) => e.type === "select")).toHaveLength(0);
  });

  it("emits pinch-tap select at the pinch-START (pre-pinch buffered) point even when release midpoint drifts", () => {
    const firstPinch = (pinchNormalFixture as FixtureFrame[])[0];
    if (!firstPinch) throw new Error("Missing pinch fixture");
    const basePinchLm = (firstPinch.hands[0]?.landmarks ?? []).map(([x = 0, y = 0, z = 0]) => ({
      x,
      y,
      z,
    }));
    // Open hand at base position (fills the pre-pinch ring buffer cleanly).
    const prePinchOpenLm = basePinchLm.map((l, idx) => {
      if (idx === 4) return { x: l.x + 0.15, y: l.y + 0.08, z: l.z };
      if (idx === 12 || idx === 16 || idx === 20) {
        return { x: l.x, y: l.y - 0.15, z: l.z };
      }
      return { ...l };
    });
    // Release hand with midpoint drifted noticeably downward/right.
    const driftedReleaseLm = prePinchOpenLm.map((l) => ({
      x: l.x + 0.12,
      y: l.y + 0.1,
      z: l.z,
    }));

    const engine = createGestureEngine();
    let grabStartNdc: [number, number] | null = null;
    let selectNdc: [number, number] | null = null;
    let releaseNdc: [number, number] | null = null;

    const emit = (e: InputEvent) => {
      if (e.type === "grab-start") grabStartNdc = [e.ndc[0], e.ndc[1]];
      if (e.type === "grab-end") releaseNdc = [e.ndc[0], e.ndc[1]];
      if (e.type === "select") selectNdc = [e.ndc[0], e.ndc[1]];
    };

    // Prime pre-pinch buffer with open hand frames.
    for (const t of [0, 33, 66]) {
      engine.processFrame(
        { timestampMs: t, inferenceMs: 4, videoWidth: 640, videoHeight: 480, hands: [{ handedness: "Right", landmarks: prePinchOpenLm }] },
        emit,
      );
    }
    // Quick pinch-enter (3 frames).
    for (const t of [100, 133, 166]) {
      engine.processFrame(
        { timestampMs: t, inferenceMs: 4, videoWidth: 640, videoHeight: 480, hands: [{ handedness: "Right", landmarks: basePinchLm }] },
        emit,
      );
    }
    // Release with drifted midpoint (2 frames within PINCH_TAP_MAX_MS).
    for (const t of [199, 232]) {
      engine.processFrame(
        { timestampMs: t, inferenceMs: 4, videoWidth: 640, videoHeight: 480, hands: [{ handedness: "Right", landmarks: driftedReleaseLm }] },
        emit,
      );
    }

    expect(grabStartNdc).not.toBeNull();
    expect(releaseNdc).not.toBeNull();
    expect(selectNdc).not.toBeNull();
    expect(selectNdc).toEqual(grabStartNdc);
    expect(selectNdc).not.toEqual(releaseNdc);
  });
});
