export type GltfVariantDef = {
  name: string;
};

type GltfExtensionsLike = {
  KHR_materials_variants?: {
    variants?: Array<{ name?: unknown }>;
  };
};

/**
 * Extracts `KHR_materials_variants` variant names from a loaded glTF `userData`
 * object (as exposed by Three.js `GLTFLoader`).
 * Returns an empty array for models without the extension.
 */
export function extractGltfVariants(userData: unknown): string[] {
  if (typeof userData !== "object" || userData === null) return [];
  const ext = (userData as { gltfExtensions?: GltfExtensionsLike }).gltfExtensions;
  const list = ext?.KHR_materials_variants?.variants;
  if (!Array.isArray(list)) return [];

  const names: string[] = [];
  for (const item of list) {
    if (typeof item.name === "string" && item.name.length > 0) {
      names.push(item.name);
    }
  }
  return names;
}

/**
 * Normalizes a variant name for display (e.g. "midnight" -> "Midnight").
 */
export function formatVariantLabel(name: string): string {
  if (!name) return "";
  return name.charAt(0).toUpperCase() + name.slice(1);
}
