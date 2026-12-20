export type ProductHotspot = {
  id: string;
  label: string;
  description: string;
  /** Screen-space anchor percentage relative to the viewport (0..100). */
  screenX: number;
  screenY: number;
};

export type CatalogProduct = {
  id: string;
  name: string;
  subtitle: string;
  modelPath: string;
  credit: string;
  variants: readonly string[];
  backdropAccent: string;
  hotspots: readonly ProductHotspot[];
};

export const DEFAULT_PRODUCT_ID = "variants-shoe";

/**
 * Product catalog describing bundled GLB models, real KHR_materials_variants names
 * verified from `public/assets/product.glb`, screen-space annotation hotspots,
 * and backdrop palette accents.
 */
export const PRODUCT_CATALOG: readonly CatalogProduct[] = [
  {
    id: DEFAULT_PRODUCT_ID,
    name: "Aether Runner 01",
    subtitle: "MaterialsVariantsShoe · CC-BY 4.0",
    modelPath: "/assets/product.glb",
    credit: "Shopify / KhronosGroup glTF-Sample-Assets (CC-BY 4.0)",
    variants: ["midnight", "beach", "street"],
    backdropAccent: "#6F96F0",
    hotspots: [
      {
        id: "upper",
        label: "Engineered Upper",
        description:
          "Knit-textured PBR upper mesh driven by KHR_materials_variants (Midnight, Beach, Street).",
        screenX: 42,
        screenY: 42,
      },
      {
        id: "collar",
        label: "Padded Collar",
        description:
          "Normal-mapped collar geometry optimized with Draco compression and WebP textures.",
        screenX: 58,
        screenY: 36,
      },
      {
        id: "midsole",
        label: "Sculpted Midsole",
        description:
          "Matte-balanced midsole responding live to studio key-light color and direction.",
        screenX: 52,
        screenY: 60,
      },
    ],
  },
];

export function getCatalogProduct(id: string): CatalogProduct {
  return (
    PRODUCT_CATALOG.find((p) => p.id === id) ??
    (PRODUCT_CATALOG[0] as CatalogProduct)
  );
}
