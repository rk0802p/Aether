/**
 * Returns true only when `modelUrl` refers to an ephemeral user-loaded blob model
 * whose geometries and textures are owned exclusively by this component instance.
 * Shared cached GLTF assets (e.g. `/assets/product.glb`) MUST NOT have their
 * textures or geometries disposed when a single room instance unmounts.
 */
export function ownsModelResources(modelUrl: string): boolean {
  return modelUrl.startsWith("blob:");
}
