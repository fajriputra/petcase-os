export interface PosCatalogVariantItem {
  variantId: string;
  sku: string;
  name: string;
  price: string;
  baseUnit: string;
  imageUrl: string | null;
  availableStock: number | null;
}

export interface PosProductTileProps {
  variant: PosCatalogVariantItem;
  inCartQty: number;
  onAdd: (variant: PosCatalogVariantItem) => void;
}
