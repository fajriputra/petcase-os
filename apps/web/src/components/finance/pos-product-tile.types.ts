export interface PosCatalogVariantItem {
  variantId: string;
  sku: string;
  name: string;
  price: string;
  baseUnit: string;
  imageUrl: string | null;
  availableStock: number | null;
  taxRateId?: string | null;
}

export interface PosProductTileProps {
  variant: PosCatalogVariantItem;
  inCartQty: number;
  onAdd: (variant: PosCatalogVariantItem) => void;
  onDecrement: (variantId: string) => void;
  onSetQty: (variant: PosCatalogVariantItem, qty: number) => void;
}
