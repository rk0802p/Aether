import { LIGHTING_PRESETS, MATERIAL_PRESETS } from "../scene/presets";
import { ROOM_COUNT } from "../store/uiStore";

export type ParsedLook = {
  roomIndex?: number;
  materialIndex?: number;
  lightingIndex?: number;
};

/**
 * Parses a shareable look hash such as `#room=2&mat=cobalt&light=sunset`.
 * Ignores `#bench` and out-of-range values.
 */
export function parseLookHash(hash: string): ParsedLook {
  const trimmed = hash.replace(/^#/, "").trim();
  if (!trimmed || trimmed === "bench" || !trimmed.includes("=")) {
    return {};
  }

  const params = new URLSearchParams(trimmed);
  const result: ParsedLook = {};

  const roomRaw = params.get("room");
  if (roomRaw !== null) {
    const num = Number.parseInt(roomRaw, 10);
    if (Number.isFinite(num) && num >= 1 && num <= ROOM_COUNT) {
      result.roomIndex = num - 1;
    }
  }

  const matRaw = params.get("mat");
  if (matRaw !== null) {
    const byId = MATERIAL_PRESETS.findIndex((m) => m.id === matRaw);
    if (byId >= 0) {
      result.materialIndex = byId;
    } else {
      const idx = Number.parseInt(matRaw, 10);
      if (Number.isFinite(idx) && idx >= 0 && idx < MATERIAL_PRESETS.length) {
        result.materialIndex = idx;
      }
    }
  }

  const lightRaw = params.get("light");
  if (lightRaw !== null) {
    const byId = LIGHTING_PRESETS.findIndex((l) => l.id === lightRaw);
    if (byId >= 0) {
      result.lightingIndex = byId;
    } else {
      const idx = Number.parseInt(lightRaw, 10);
      if (Number.isFinite(idx) && idx >= 0 && idx < LIGHTING_PRESETS.length) {
        result.lightingIndex = idx;
      }
    }
  }

  return result;
}

/**
 * Formats room, material, and lighting state into a shareable URL hash.
 */
export function formatLookHash(
  roomIndex: number,
  materialIndex: number,
  lightingIndex: number,
): string {
  const safeRoom = Math.min(ROOM_COUNT - 1, Math.max(0, roomIndex)) + 1;
  const matId =
    MATERIAL_PRESETS[materialIndex]?.id ?? MATERIAL_PRESETS[0]?.id ?? "original";
  const lightId =
    LIGHTING_PRESETS[lightingIndex]?.id ?? LIGHTING_PRESETS[0]?.id ?? "studio";
  return `#room=${String(safeRoom)}&mat=${matId}&light=${lightId}`;
}
