import type { PublicProductItem } from './public.types';

export interface StorefrontProductCardProps {
  item: PublicProductItem;
  cartQuantity: number;
  branchPhone?: string | null;
  onAddToCart: (item: PublicProductItem) => void;
}
