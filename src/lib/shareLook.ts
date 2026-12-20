import { LIGHTING_PRESETS, MATERIAL_PRESETS } from "../scene/presets";
import { ROOM_COUNT } from "../store/uiStore";

export type CameraPose = [number, number, number];

export type ParsedLook = {
  roomIndex?: number;
  materialIndex?: number;
  lightingIndex?: number;
  variant?: string;
  cameraPose?: CameraPose;
};

const MAX_CAM_COORD = 40;

function parseCameraPose(raw: string | null): CameraPose | undefined {
  if (!raw) return undefined;
  const parts = raw.split(",").map((s) => Number(s));
  if (parts.length !== 3) return undefined;
  const [x, y, z] = parts;
  if (
    x === undefined ||
    y === undefined ||
    z === undefined ||
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    !Number.isFinite(z)
  ) {
    return undefined;
  }
  const clamp = (v: number): number => Math.min(MAX_CAM_COORD, Math.max(-MAX_CAM_COORD, v));
  return [clamp(x), clamp(y), clamp(z)];
}

/**
 * Parses a shareable look hash such as
 * `#room=2&mat=cobalt&light=sunset&variant=midnight&cam=8.0,0.5,5.2`.
 * Backward-compatible with legacy `#room=...&mat=...&light=...` hashes.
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

  const variantRaw = params.get("variant");
  if (variantRaw && /^[a-zA-Z0-9_-]{1,32}$/.test(variantRaw)) {
    result.variant = variantRaw;
  }

  const cam = parseCameraPose(params.get("cam"));
  if (cam) {
    result.cameraPose = cam;
  }

  return result;
}

/**
 * Formats room, material, lighting, optional variant, and optional camera pose
 * into a shareable URL hash.
 */
export function formatLookHash(
  roomIndex: number,
  materialIndex: number,
  lightingIndex: number,
  options?: { variant?: string | null; cameraPose?: CameraPose | null },
): string {
  const safeRoom = Math.min(ROOM_COUNT - 1, Math.max(0, roomIndex)) + 1;
  const matId =
    MATERIAL_PRESETS[materialIndex]?.id ?? MATERIAL_PRESETS[0]?.id ?? "original";
  const lightId =
    LIGHTING_PRESETS[lightingIndex]?.id ?? LIGHTING_PRESETS[0]?.id ?? "studio";
  let hash = `#room=${String(safeRoom)}&mat=${matId}&light=${lightId}`;
  if (options?.variant) {
    hash += `&variant=${encodeURIComponent(options.variant)}`;
  }
  if (options?.cameraPose) {
    const [x, y, z] = options.cameraPose;
    hash += `&cam=${x.toFixed(2)},${y.toFixed(2)},${z.toFixed(2)}`;
  }
  return hash;
}
