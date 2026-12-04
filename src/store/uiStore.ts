import { create } from "zustand";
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
  qualityLevel: QualityLevel;
  qualityHint: string | null;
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
  setQuality: (level: QualityLevel, hint: string | null) => void;
};

const clampRoom = (index: number): number =>
  Math.min(ROOM_COUNT - 1, Math.max(0, index));

/**
 * Cold-path Zustand store for discrete UI state changes
 * (room transitions, material/lighting presets, tracking status, clutch, quality, and settings).
 */
export const useUiStore = create<UiState>((set) => ({
  roomIndex: 0,
  materialIndex: 0,
  lightingIndex: 0,
  trackingStatus: "idle",
  currentGesture: "none",
  clutchEngaged: false,
  clutchEnabled: true,
  showOverlay: true,
  reducedMotionOverride: "auto",
  qualityLevel: "good",
  qualityHint: null,
  setRoomIndex: (index) => {
    set({ roomIndex: clampRoom(index) });
  },
  stepRoom: (direction) => {
    set((state) => ({ roomIndex: clampRoom(state.roomIndex + direction) }));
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
  },
  setShowOverlay: (showOverlay) => {
    set({ showOverlay });
  },
  setReducedMotionOverride: (reducedMotionOverride) => {
    set({ reducedMotionOverride });
  },
  setQuality: (qualityLevel, qualityHint) => {
    set({ qualityLevel, qualityHint });
  },
}));
