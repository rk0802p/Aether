export type MaterialPreset = {
  id: string;
  name: string;
  color: string;
  metalness: number;
  roughness: number;
  clearcoat: number;
};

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
    color: "#1e293b",
    metalness: 0.45,
    roughness: 0.65,
    clearcoat: 0.15,
  },
  {
    id: "cobalt",
    name: "Cobalt Anodized",
    color: "#2563eb",
    metalness: 0.85,
    roughness: 0.2,
    clearcoat: 0.8,
  },
  {
    id: "rosegold",
    name: "Rose Gold",
    color: "#f59e0b",
    metalness: 0.92,
    roughness: 0.16,
    clearcoat: 0.7,
  },
  {
    id: "emerald",
    name: "Emerald Glass",
    color: "#10b981",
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
  name: "Studio Day",
  keyColor: "#f8fafc",
  fillColor: "#38bdf8",
  bgColor: "#09090b",
  intensity: 2.8,
};

export const LIGHTING_PRESETS: readonly LightingPreset[] = [
  DEFAULT_LIGHTING,
  {
    id: "sunset",
    name: "Warm Sunset",
    keyColor: "#fb923c",
    fillColor: "#c084fc",
    bgColor: "#140c0a",
    intensity: 3.2,
  },
  {
    id: "neon",
    name: "Cyber Neon",
    keyColor: "#22d3ee",
    fillColor: "#f43f5e",
    bgColor: "#060913",
    intensity: 3.4,
  },
];
