import { create } from "zustand";
import type { QualityTier } from "../lib/adaptiveQuality";
import type { QualityLevel } from "../tracking/quality";
import type { GestureLabel } from "./handStore";

export type TrackingStatus =
  | "idle"
  | "requesting"
  | "ready"
  | "denied"
  | "unavailable"
  | "lost";

export type ReducedMotionOverride = "auto" | "on" | "off";
export type DominantHand = "auto" | "Left" | "Right";

export const ROOM_COUNT = 3;

export type UiState = {
  roomIndex: number;
  materialIndex: number;
  lightingIndex: number;
  trackingStatus: TrackingStatus;
  currentGesture: GestureLabel;
  clutchEngaged: boolean;
  clutchEnabled: boolean;
  showOverlay: boolean;
  reducedMotionOverride: ReducedMotionOverride;
  soundEnabled: boolean;
  aimAssistEnabled: boolean;
  lookaheadMs: number;
  dominantHand: DominantHand;
  selectedCameraId: string | null;
  qualityTier: QualityTier;
  showHandGhost: boolean;
  qualityLevel: QualityLevel;
  qualityHint: string | null;
  customModelUrl: string | null;
  customModelName: string | null;
  wireframeMode: boolean;
  dragMotionEnabled: boolean;
  dragMotionStrength: number;
  showHotspots: boolean;
  activeHotspotId: string | null;
  setRoomIndex: (index: number) => void;
  stepRoom: (direction: -1 | 1) => void;
  setMaterialIndex: (index: number) => void;
  setLightingIndex: (index: number) => void;
  setTrackingStatus: (status: TrackingStatus) => void;
  setCurrentGesture: (gesture: GestureLabel) => void;
  setClutchEngaged: (engaged: boolean) => void;
  setClutchEnabled: (enabled: boolean) => void;
  setShowOverlay: (show: boolean) => void;
  setReducedMotionOverride: (mode: ReducedMotionOverride) => void;
  setSoundEnabled: (enabled: boolean) => void;
  setAimAssistEnabled: (enabled: boolean) => void;
  setLookaheadMs: (ms: number) => void;
  setDominantHand: (hand: DominantHand) => void;
  setSelectedCameraId: (deviceId: string | null) => void;
  setQualityTier: (tier: QualityTier) => void;
  setShowHandGhost: (show: boolean) => void;
  setQuality: (level: QualityLevel, hint: string | null) => void;
  setCustomModel: (url: string | null, name: string | null) => void;
  toggleWireframeMode: () => void;
  setDragMotionEnabled: (enabled: boolean) => void;
  setDragMotionStrength: (percent: number) => void;
  setShowHotspots: (show: boolean) => void;
  setActiveHotspotId: (id: string | null) => void;
};

const SETTINGS_STORAGE_KEY = "aether:settings:v1";

type PersistedSettings = {
  clutchEnabled: boolean;
  showOverlay: boolean;
  showHandGhost: boolean;
  soundEnabled: boolean;
  aimAssistEnabled: boolean;
  lookaheadMs: number;
  dominantHand: DominantHand;
  selectedCameraId: string | null;
  reducedMotionOverride: ReducedMotionOverride;
  dragMotionEnabled: boolean;
  dragMotionStrength: number;
};

const DEFAULT_PERSISTED: PersistedSettings = {
  clutchEnabled: true,
  showOverlay: true,
  showHandGhost: true,
  soundEnabled: true,
  aimAssistEnabled: true,
  lookaheadMs: 30,
  dominantHand: "auto",
  selectedCameraId: null,
  reducedMotionOverride: "auto",
  dragMotionEnabled: true,
  dragMotionStrength: 100,
};

function isReducedMotionOverride(v: unknown): v is ReducedMotionOverride {
  return v === "auto" || v === "on" || v === "off";
}

function isDominantHand(v: unknown): v is DominantHand {
  return v === "auto" || v === "Left" || v === "Right";
}

function loadPersistedSettings(): PersistedSettings {
  try {
    if (typeof window === "undefined") return DEFAULT_PERSISTED;
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_PERSISTED;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return DEFAULT_PERSISTED;
    const obj = parsed as Record<string, unknown>;
    return {
      clutchEnabled:
        typeof obj.clutchEnabled === "boolean"
          ? obj.clutchEnabled
          : DEFAULT_PERSISTED.clutchEnabled,
      showOverlay:
        typeof obj.showOverlay === "boolean"
          ? obj.showOverlay
          : DEFAULT_PERSISTED.showOverlay,
      showHandGhost:
        typeof obj.showHandGhost === "boolean"
          ? obj.showHandGhost
          : DEFAULT_PERSISTED.showHandGhost,
      soundEnabled:
        typeof obj.soundEnabled === "boolean"
          ? obj.soundEnabled
          : DEFAULT_PERSISTED.soundEnabled,
      aimAssistEnabled:
        typeof obj.aimAssistEnabled === "boolean"
          ? obj.aimAssistEnabled
          : DEFAULT_PERSISTED.aimAssistEnabled,
      lookaheadMs:
        typeof obj.lookaheadMs === "number" &&
        Number.isFinite(obj.lookaheadMs) &&
        obj.lookaheadMs >= 0 &&
        obj.lookaheadMs <= 60
          ? obj.lookaheadMs
          : DEFAULT_PERSISTED.lookaheadMs,
      dominantHand: isDominantHand(obj.dominantHand)
        ? obj.dominantHand
        : DEFAULT_PERSISTED.dominantHand,
      selectedCameraId:
        typeof obj.selectedCameraId === "string" && obj.selectedCameraId.length > 0
          ? obj.selectedCameraId
          : null,
      reducedMotionOverride: isReducedMotionOverride(obj.reducedMotionOverride)
        ? obj.reducedMotionOverride
        : DEFAULT_PERSISTED.reducedMotionOverride,
      dragMotionEnabled:
        typeof obj.dragMotionEnabled === "boolean"
          ? obj.dragMotionEnabled
          : DEFAULT_PERSISTED.dragMotionEnabled,
      dragMotionStrength:
        typeof obj.dragMotionStrength === "number" &&
        Number.isFinite(obj.dragMotionStrength) &&
        obj.dragMotionStrength >= 0 &&
        obj.dragMotionStrength <= 150
          ? obj.dragMotionStrength
          : DEFAULT_PERSISTED.dragMotionStrength,
    };
  } catch {
    return DEFAULT_PERSISTED;
  }
}

function savePersistedSettings(state: PersistedSettings): void {
  try {
    if (typeof window === "undefined") return;
    const payload: PersistedSettings = {
      clutchEnabled: state.clutchEnabled,
      showOverlay: state.showOverlay,
      showHandGhost: state.showHandGhost,
      soundEnabled: state.soundEnabled,
      aimAssistEnabled: state.aimAssistEnabled,
      lookaheadMs: state.lookaheadMs,
      dominantHand: state.dominantHand,
      selectedCameraId: state.selectedCameraId,
      reducedMotionOverride: state.reducedMotionOverride,
      dragMotionEnabled: state.dragMotionEnabled,
      dragMotionStrength: state.dragMotionStrength,
    };
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage errors in restricted contexts.
  }
}

const initialSettings = loadPersistedSettings();

const clampRoom = (index: number): number =>
  Math.min(ROOM_COUNT - 1, Math.max(0, index));

/**
 * Cold-path Zustand store for discrete UI state changes
 * (room transitions, material/lighting presets, tracking status, clutch, quality, and settings).
 */
export const useUiStore = create<UiState>((set, get) => ({
  roomIndex: 0,
  materialIndex: 0,
  lightingIndex: 0,
  trackingStatus: "idle",
  currentGesture: "none",
  clutchEngaged: false,
  clutchEnabled: initialSettings.clutchEnabled,
  showOverlay: initialSettings.showOverlay,
  reducedMotionOverride: initialSettings.reducedMotionOverride,
  soundEnabled: initialSettings.soundEnabled,
  aimAssistEnabled: initialSettings.aimAssistEnabled,
  lookaheadMs: initialSettings.lookaheadMs,
  dominantHand: initialSettings.dominantHand,
  selectedCameraId: initialSettings.selectedCameraId,
  qualityTier: "high",
  showHandGhost: initialSettings.showHandGhost,
  qualityLevel: "good",
  qualityHint: null,
  customModelUrl: null,
  customModelName: null,
  wireframeMode: false,
  dragMotionEnabled: initialSettings.dragMotionEnabled,
  dragMotionStrength: initialSettings.dragMotionStrength,
  showHotspots: false,
  activeHotspotId: null,
  setRoomIndex: (index) => {
    set({ roomIndex: clampRoom(index), activeHotspotId: null });
  },
  stepRoom: (direction) => {
    set((state) => ({
      roomIndex: clampRoom(state.roomIndex + direction),
      activeHotspotId: null,
    }));
  },
  setMaterialIndex: (materialIndex) => {
    set({ materialIndex });
  },
  setLightingIndex: (lightingIndex) => {
    set({ lightingIndex });
  },
  setTrackingStatus: (trackingStatus) => {
    set({ trackingStatus });
  },
  setCurrentGesture: (currentGesture) => {
    set({ currentGesture });
  },
  setClutchEngaged: (clutchEngaged) => {
    set({ clutchEngaged });
  },
  setClutchEnabled: (clutchEnabled) => {
    set({ clutchEnabled });
    savePersistedSettings(get());
  },
  setShowOverlay: (showOverlay) => {
    set({ showOverlay });
    savePersistedSettings(get());
  },
  setReducedMotionOverride: (reducedMotionOverride) => {
    set({ reducedMotionOverride });
    savePersistedSettings(get());
  },
  setSoundEnabled: (soundEnabled) => {
    set({ soundEnabled });
    savePersistedSettings(get());
  },
  setAimAssistEnabled: (aimAssistEnabled) => {
    set({ aimAssistEnabled });
    savePersistedSettings(get());
  },
  setLookaheadMs: (lookaheadMs) => {
    set({ lookaheadMs });
    savePersistedSettings(get());
  },
  setDominantHand: (dominantHand) => {
    set({ dominantHand });
    savePersistedSettings(get());
  },
  setSelectedCameraId: (selectedCameraId) => {
    set({ selectedCameraId });
    savePersistedSettings(get());
  },
  setQualityTier: (qualityTier) => {
    set({ qualityTier });
  },
  setShowHandGhost: (showHandGhost) => {
    set({ showHandGhost });
    savePersistedSettings(get());
  },
  setQuality: (qualityLevel, qualityHint) => {
    set({ qualityLevel, qualityHint });
  },
  setCustomModel: (customModelUrl, customModelName) => {
    set({ customModelUrl, customModelName });
  },
  toggleWireframeMode: () => {
    set((state) => ({ wireframeMode: !state.wireframeMode }));
  },
  setDragMotionEnabled: (dragMotionEnabled) => {
    set({ dragMotionEnabled });
    savePersistedSettings(get());
  },
  setDragMotionStrength: (dragMotionStrength) => {
    const clamped = Number.isFinite(dragMotionStrength)
      ? Math.min(150, Math.max(0, Math.round(dragMotionStrength)))
      : DEFAULT_PERSISTED.dragMotionStrength;
    set({ dragMotionStrength: clamped });
    savePersistedSettings(get());
  },
  setShowHotspots: (showHotspots) => {
    set((state) => ({
      showHotspots,
      activeHotspotId: showHotspots ? state.activeHotspotId : null,
    }));
  },
  setActiveHotspotId: (activeHotspotId) => {
    set({ activeHotspotId });
  },
}));
