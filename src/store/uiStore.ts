import { create } from "zustand";
import type { GestureLabel } from "./handStore";

export type TrackingStatus =
  | "idle"
  | "requesting"
  | "ready"
  | "denied"
  | "unavailable"
  | "lost";

export const ROOM_COUNT = 3;

export type UiState = {
  roomIndex: number;
  trackingStatus: TrackingStatus;
  currentGesture: GestureLabel;
  setRoomIndex: (index: number) => void;
  stepRoom: (direction: -1 | 1) => void;
  setTrackingStatus: (status: TrackingStatus) => void;
  setCurrentGesture: (gesture: GestureLabel) => void;
};

const clampRoom = (index: number): number =>
  Math.min(ROOM_COUNT - 1, Math.max(0, index));

/**
 * Cold-path Zustand store for discrete UI state changes
 * (room transitions, tracking status, and gesture label updates).
 */
export const useUiStore = create<UiState>((set) => ({
  roomIndex: 0,
  trackingStatus: "idle",
  currentGesture: "none",
  setRoomIndex: (index) => {
    set({ roomIndex: clampRoom(index) });
  },
  stepRoom: (direction) => {
    set((state) => ({ roomIndex: clampRoom(state.roomIndex + direction) }));
  },
  setTrackingStatus: (trackingStatus) => {
    set({ trackingStatus });
  },
  setCurrentGesture: (currentGesture) => {
    set({ currentGesture });
  },
}));
