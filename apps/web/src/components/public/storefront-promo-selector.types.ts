import type { PublicPromoVoucher, PublicVoucherValidationResult } from './public.types';

export interface StorefrontPromoSelectorProps {
  promos: PublicPromoVoucher[];
  appliedCode: string;
  subtotalAmount: number;
  validation: PublicVoucherValidationResult | null;
  validating: boolean;
  onApplyCode: (code: string) => void;
  onClearCode: () => void;
}
