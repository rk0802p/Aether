export type MaterialPreset = {
  id: string;
  name: string;
  color: string;
  metalness: number;
  roughness: number;
  clearcoat: number;
};

export type OriginalMaterialProps = {
  color: string;
  metalness: number;
  roughness: number;
  clearcoat: number;
};

export type ResolvedMaterialParams = {
  color: string;
  metalness: number;
  roughness: number;
  clearcoat: number;
};

/**
 * Pure mapping from a material preset and captured GLB original properties
 * to concrete PBR parameters. For the "original" preset, restores every
 * captured property instead of only resetting color.
 */
export function resolveMaterialParams(
  preset: MaterialPreset,
  original: OriginalMaterialProps | undefined,
): ResolvedMaterialParams {
  if (preset.id === "original" && original) {
    return {
      color: original.color,
      metalness: original.metalness,
      roughness: original.roughness,
      clearcoat: original.clearcoat,
    };
  }
  return {
    color: preset.color,
    metalness: preset.metalness,
    roughness: preset.roughness,
    clearcoat: preset.clearcoat,
  };
}

export const DEFAULT_MATERIAL: MaterialPreset = {
  id: "original",
  name: "Original Finish",
  color: "#ffffff",
  metalness: 0.15,
  roughness: 0.45,
  clearcoat: 0.2,
};

export const MATERIAL_PRESETS: readonly MaterialPreset[] = [
  DEFAULT_MATERIAL,
  {
    id: "obsidian",
    name: "Obsidian Matte",
    color: "#1B1D2B",
    metalness: 0.45,
    roughness: 0.65,
    clearcoat: 0.15,
  },
  {
    id: "cobalt",
    name: "Cobalt Anodized",
    color: "#4C6FE0",
    metalness: 0.85,
    roughness: 0.2,
    clearcoat: 0.8,
  },
  {
    id: "rosegold",
    name: "Rose Gold",
    color: "#E8B4A0",
    metalness: 0.92,
    roughness: 0.16,
    clearcoat: 0.7,
  },
  {
    id: "emerald",
    name: "Emerald Glass",
    color: "#4FA37F",
    metalness: 0.35,
    roughness: 0.1,
    clearcoat: 1.0,
  },
];

export type LightingPreset = {
  id: string;
  name: string;
  keyColor: string;
  fillColor: string;
  bgColor: string;
  intensity: number;
};

export const DEFAULT_LIGHTING: LightingPreset = {
  id: "studio",
  name: "Daybreak",
  keyColor: "#FFF3E4",
  fillColor: "#6F96F0",
  bgColor: "#09090b",
  intensity: 2.8,
};

export const LIGHTING_PRESETS: readonly LightingPreset[] = [
  DEFAULT_LIGHTING,
  {
    id: "sunset",
    name: "Golden Hour",
    keyColor: "#F4C99E",
    fillColor: "#B79BD0",
    bgColor: "#140c0a",
    intensity: 3.2,
  },
  {
    id: "neon",
    name: "Afterglow",
    keyColor: "#6F96F0",
    fillColor: "#E78DA5",
    bgColor: "#060913",
    intensity: 3.4,
  },
];
