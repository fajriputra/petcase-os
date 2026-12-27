import type { PublicPromoVoucher, PublicVoucherValidationResult } from './public.types';

export interface StorefrontPromoSelectorProps {
  orgSlug: string;
  branchCode: string;
  promos: PublicPromoVoucher[];
  appliedCode: string;
  subtotalAmount: number;
  validation: PublicVoucherValidationResult | null;
  validating: boolean;
  validationError?: boolean;
  onRetryValidation?: () => void;
  /** 'booking' hanya cek keberadaan/kuota/cabang tanpa syarat subtotal keranjang. */
  mode?: 'shop' | 'booking';
  onApplyCode: (code: string) => void;
  onClearCode: () => void;
}
