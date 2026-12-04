import { afterEach, describe, expect, it, vi } from "vitest";

describe("uiStore settings persistence", () => {
  const originalWindow = globalThis.window;

  afterEach(() => {
    globalThis.window = originalWindow;
    vi.resetModules();
  });

  it("loads saved settings from localStorage and persists updates", async () => {
    const store = new Map<string, string>();
    store.set(
      "aether:settings:v1",
      JSON.stringify({
        clutchEnabled: false,
        soundEnabled: false,
        lookaheadMs: 45,
        dominantHand: "Left",
        reducedMotionOverride: "on",
      }),
    );

    globalThis.window = {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
          store.set(key, value);
        },
      },
    } as unknown as Window & typeof globalThis;

    const { useUiStore } = await import("../../src/store/uiStore");
    const state = useUiStore.getState();

    expect(state.clutchEnabled).toBe(false);
    expect(state.soundEnabled).toBe(false);
    expect(state.lookaheadMs).toBe(45);
    expect(state.dominantHand).toBe("Left");
    expect(state.reducedMotionOverride).toBe("on");
    // Unspecified fields fall back to defaults
    expect(state.aimAssistEnabled).toBe(true);

    state.setAimAssistEnabled(false);
    const saved = JSON.parse(store.get("aether:settings:v1") ?? "{}") as Record<
      string,
      unknown
    >;
    expect(saved.aimAssistEnabled).toBe(false);
    expect(saved.dominantHand).toBe("Left");
  });
});
