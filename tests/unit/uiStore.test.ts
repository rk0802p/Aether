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
    expect(state.dragMotionEnabled).toBe(true);
    expect(state.dragMotionStrength).toBe(100);

    state.setAimAssistEnabled(false);
    state.setDragMotionEnabled(false);
    state.setDragMotionStrength(125);
    const saved = JSON.parse(store.get("aether:settings:v1") ?? "{}") as Record<
      string,
      unknown
    >;
    expect(saved.aimAssistEnabled).toBe(false);
    expect(saved.dominantHand).toBe("Left");
    expect(saved.dragMotionEnabled).toBe(false);
    expect(saved.dragMotionStrength).toBe(125);
  });

  it("rejects out-of-range dragMotionStrength values", async () => {
    const store = new Map<string, string>();
    store.set(
      "aether:settings:v1",
      JSON.stringify({
        dragMotionEnabled: "yes",
        dragMotionStrength: 999,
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
    expect(state.dragMotionEnabled).toBe(true);
    expect(state.dragMotionStrength).toBe(100);

    state.setDragMotionStrength(-20);
    expect(useUiStore.getState().dragMotionStrength).toBe(0);
    state.setDragMotionStrength(250);
    expect(useUiStore.getState().dragMotionStrength).toBe(150);
  });
});
