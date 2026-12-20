import { describe, expect, it, vi } from "vitest";
import {
  createTrackingSessionController,
  type StartCameraResult,
} from "../../src/tracking/sessionController";

describe("createTrackingSessionController", () => {
  it("rapid start/stop/start leaves exactly one camera stream, landmarker, and loop", async () => {
    const camStops = [vi.fn(), vi.fn(), vi.fn()];
    const lmCloses = [vi.fn(), vi.fn(), vi.fn()];
    const loopStops = [vi.fn(), vi.fn(), vi.fn()];
    const resolvers: Array<(res: StartCameraResult) => void> = [];

    let call = 0;
    const ctrl = createTrackingSessionController({
      startCamera: () =>
        new Promise<StartCameraResult>((resolve) => {
          resolvers.push(resolve);
        }),
      createLandmarker: () => {
        const idx = call++;
        const close = lmCloses[idx] ?? vi.fn();
        return Promise.resolve({ close });
      },
      startLoop: () => {
        const stop = loopStops[Math.min(loopStops.length - 1, Math.max(0, call - 1))] ?? vi.fn();
        return { stop };
      },
      onReady: vi.fn(),
      onCameraError: vi.fn(),
      onInitError: vi.fn(),
      onStop: vi.fn(),
    });

    const p1 = ctrl.start();
    ctrl.stop("idle");
    const p2 = ctrl.start();
    const p3 = ctrl.start();

    // Resolve out of order: p3 first, then stale p1, then stale p2.
    resolvers[2]?.({ ok: true, session: { stop: camStops[2] ?? vi.fn() } });
    await p3;
    resolvers[0]?.({ ok: true, session: { stop: camStops[0] ?? vi.fn() } });
    await p1;
    resolvers[1]?.({ ok: true, session: { stop: camStops[1] ?? vi.fn() } });
    await p2;

    expect(ctrl.getActiveCounts()).toEqual({ cameras: 1, landmarkers: 1, loops: 1 });
    expect(camStops[0]).toHaveBeenCalledTimes(1);
    expect(camStops[1]).toHaveBeenCalledTimes(1);
    expect(camStops[2]).not.toHaveBeenCalled();
    expect(lmCloses[0]).toHaveBeenCalledTimes(1);
    expect(lmCloses[1]).toHaveBeenCalledTimes(1);
    expect(lmCloses[2]).not.toHaveBeenCalled();
  });

  it("ignores stale disconnect callback after restart", async () => {
    const disconnects: Array<() => void> = [];
    const ctrl = createTrackingSessionController({
      startCamera: (onDisconnect): Promise<StartCameraResult> => {
        disconnects.push(onDisconnect);
        return Promise.resolve({ ok: true, session: { stop: vi.fn() } });
      },
      createLandmarker: () => Promise.resolve({ close: vi.fn() }),
      startLoop: () => ({ stop: vi.fn() }),
      onReady: vi.fn(),
      onCameraError: vi.fn(),
      onInitError: vi.fn(),
      onStop: vi.fn(),
    });

    await ctrl.start();
    await ctrl.start();
    disconnects[0]?.();
    expect(ctrl.getActiveCounts()).toEqual({ cameras: 1, landmarkers: 1, loops: 1 });
  });

  it("stops active resources and reports lost on current camera disconnect", async () => {
    const camStop = vi.fn();
    const lmClose = vi.fn();
    const loopStop = vi.fn();
    const onStop = vi.fn();
    const disconnects: Array<() => void> = [];

    const ctrl = createTrackingSessionController({
      startCamera: (onDisconnect): Promise<StartCameraResult> => {
        disconnects.push(onDisconnect);
        return Promise.resolve({ ok: true, session: { stop: camStop } });
      },
      createLandmarker: () => Promise.resolve({ close: lmClose }),
      startLoop: () => ({ stop: loopStop }),
      onReady: vi.fn(),
      onCameraError: vi.fn(),
      onInitError: vi.fn(),
      onStop,
    });

    await ctrl.start();
    expect(ctrl.getActiveCounts()).toEqual({ cameras: 1, landmarkers: 1, loops: 1 });

    onStop.mockClear();
    disconnects[0]?.();

    expect(ctrl.getActiveCounts()).toEqual({ cameras: 0, landmarkers: 0, loops: 0 });
    expect(camStop).toHaveBeenCalledTimes(1);
    expect(lmClose).toHaveBeenCalledTimes(1);
    expect(loopStop).toHaveBeenCalledTimes(1);
    expect(onStop).toHaveBeenCalledWith("lost");
  });

  it("stops the camera and reports init error when createLandmarker rejects", async () => {
    const camStop = vi.fn();
    const onInitError = vi.fn();
    const err = new Error("wasm init failed");

    const ctrl = createTrackingSessionController({
      startCamera: () => Promise.resolve({ ok: true, session: { stop: camStop } }),
      createLandmarker: () => Promise.reject(err),
      startLoop: () => ({ stop: vi.fn() }),
      onReady: vi.fn(),
      onCameraError: vi.fn(),
      onInitError,
      onStop: vi.fn(),
    });

    await ctrl.start();

    expect(camStop).toHaveBeenCalledTimes(1);
    expect(onInitError).toHaveBeenCalledWith(err);
    expect(ctrl.getActiveCounts()).toEqual({ cameras: 0, landmarkers: 0, loops: 0 });
  });

  it("closes the landmarker and reports camera error when camera fails", async () => {
    const lmClose = vi.fn();
    const onCameraError = vi.fn();

    const ctrl = createTrackingSessionController({
      startCamera: () =>
        Promise.resolve({ ok: false, reason: "Permission denied", status: "denied" }),
      createLandmarker: () => Promise.resolve({ close: lmClose }),
      startLoop: () => ({ stop: vi.fn() }),
      onReady: vi.fn(),
      onCameraError,
      onInitError: vi.fn(),
      onStop: vi.fn(),
    });

    await ctrl.start();

    expect(lmClose).toHaveBeenCalledTimes(1);
    expect(onCameraError).toHaveBeenCalledWith("Permission denied", "denied");
    expect(ctrl.getActiveCounts()).toEqual({ cameras: 0, landmarkers: 0, loops: 0 });
  });

  it("closes both camera and landmarker if session becomes stale before settling", async () => {
    const camStop = vi.fn();
    const lmClose = vi.fn();
    let resolveCam!: (res: StartCameraResult) => void;
    let resolveLm!: (lm: { close: () => void }) => void;

    const ctrl = createTrackingSessionController({
      startCamera: () =>
        new Promise<StartCameraResult>((resolve) => {
          resolveCam = resolve;
        }),
      createLandmarker: () =>
        new Promise<{ close: () => void }>((resolve) => {
          resolveLm = resolve;
        }),
      startLoop: () => ({ stop: vi.fn() }),
      onReady: vi.fn(),
      onCameraError: vi.fn(),
      onInitError: vi.fn(),
      onStop: vi.fn(),
    });

    const p = ctrl.start();
    ctrl.stop("idle");

    resolveCam({ ok: true, session: { stop: camStop } });
    resolveLm({ close: lmClose });
    await p;

    expect(camStop).toHaveBeenCalledTimes(1);
    expect(lmClose).toHaveBeenCalledTimes(1);
    expect(ctrl.getActiveCounts()).toEqual({ cameras: 0, landmarkers: 0, loops: 0 });
  });
});
