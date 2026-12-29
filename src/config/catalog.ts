export type ProductHotspot = {
  id: string;
  label: string;
  description: string;
  /** Local 3D anchor inside the normalized hero product's lean pivot. */
  localPos: readonly [number, number, number];
  /** Optional room index to jump to from the detail card action button. */
  targetRoom?: number;
  /** Optional label for the contextual action button in the detail card. */
  actionLabel?: string;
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
 * verified from `public/assets/product.glb`, 3D-attached annotation hotspots,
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
        localPos: [-0.28, 0.08, 0.34],
        targetRoom: 1,
        actionLabel: "Explore Materials →",
      },
      {
        id: "collar",
        label: "Padded Collar",
        description:
          "Normal-mapped collar geometry optimized with Draco compression and WebP textures.",
        localPos: [0.42, 0.34, 0.16],
        targetRoom: 1,
        actionLabel: "Switch Variant →",
      },
      {
        id: "midsole",
        label: "Sculpted Midsole",
        description:
          "Matte-balanced midsole responding live to studio key-light color and direction.",
        localPos: [0.05, -0.34, 0.32],
        targetRoom: 2,
        actionLabel: "Adjust Lighting →",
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
