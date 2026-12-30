import type { PublicProductItem } from './public.types';

export interface StorefrontProductCardProps {
  item: PublicProductItem;
  cartQuantity: number;
  branchPhone?: string | null;
  onAddToCart: (item: PublicProductItem) => void;
  onDecrementCart: (variantId: string) => void;
  onSetCartQuantity: (item: PublicProductItem, nextQty: number) => void;
}
