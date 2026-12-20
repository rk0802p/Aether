import { describe, expect, it, vi } from "vitest";

describe("camera session-id race guard", () => {
  it("disposes stale camera/landmarker when stop or restart increments sessionId before await resolves", async () => {
    const state = { sessionId: 0 };
    const stopCam1 = vi.fn();
    const closeLm1 = vi.fn();
    const stopCam2 = vi.fn();
    const closeLm2 = vi.fn();

    let resolveFirst!: () => void;
    const firstPending = new Promise<void>((resolve) => {
      resolveFirst = resolve;
    });

    const startSession = async (
      wait: Promise<void>,
      camStop: () => void,
      lmClose: () => void,
    ): Promise<boolean> => {
      const myId = ++state.sessionId;
      await wait;
      if (state.sessionId !== myId) {
        camStop();
        lmClose();
        return false;
      }
      return true;
    };

    const p1 = startSession(firstPending, stopCam1, closeLm1);
    const p2 = startSession(Promise.resolve(), stopCam2, closeLm2);

    expect(await p2).toBe(true);
    resolveFirst();
    expect(await p1).toBe(false);

    expect(stopCam1).toHaveBeenCalledTimes(1);
    expect(closeLm1).toHaveBeenCalledTimes(1);
    expect(stopCam2).not.toHaveBeenCalled();
    expect(closeLm2).not.toHaveBeenCalled();
  });
});
