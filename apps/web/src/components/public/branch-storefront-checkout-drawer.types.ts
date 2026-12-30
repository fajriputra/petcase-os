import type { FormEvent } from 'react';
import type { z } from 'zod';
import type { IndonesiaRegionValue } from '@/components/shared/indonesia-region-fields.types';
import type { SelectOption } from '@/components/ui/select.types';
import type { GeoCoords } from '@/stores/public-preferences.store';
import type { publicCheckoutSchema } from './public.schemas';
import type {
  CourierQuoteResult,
  DeliveryMethod,
  PublicBranchCheckoutOptions,
  PublicCheckoutCourierOption,
  PublicCheckoutDeliveryOption,
  PublicCheckoutPaymentOption,
  PublicDirectoryBranch,
  PublicPromoVoucher,
  PublicVoucherValidationResult,
  StorefrontCartEntry,
} from './public.types';

export type PublicCheckoutFormInput = z.input<typeof publicCheckoutSchema>;
export type PublicCheckoutFormErrors = Partial<
  Record<keyof PublicCheckoutFormInput & string, string>
>;

export interface BranchStorefrontCheckoutDrawerProps {
  open: boolean;
  onClose: () => void;
  profile: PublicDirectoryBranch;
  promos: PublicPromoVoucher[];
  checkoutOptions?: PublicBranchCheckoutOptions;
  cart: StorefrontCartEntry[];
  totalCartQty: number;
  stockMap: Map<string, number>;
  onClearCart: () => void;
  onRemoveItem: (variantId: string) => void;
  onDecrementItem: (variantId: string) => void;
  onIncrementItem: (variantId: string) => void;
  onSetItemQty: (variantId: string, nextQty: number) => void;
  values: PublicCheckoutFormInput;
  errors: PublicCheckoutFormErrors;
  onChangeField: <K extends keyof PublicCheckoutFormInput & string>(
    name: K,
    value: PublicCheckoutFormInput[K],
  ) => void;
  onSelectDeliveryMethod: (method: DeliveryMethod) => void;
  onSelectPaymentMethod: (method: NonNullable<PublicCheckoutFormInput['payment_method']>) => void;
  deliverySelectOptions: SelectOption[];
  courierSelectOptions: SelectOption[];
  paymentSelectOptions: SelectOption[];
  activeDeliveryObj: PublicCheckoutDeliveryOption;
  activeCourierObj?: PublicCheckoutCourierOption;
  activePaymentObj: PublicCheckoutPaymentOption | null;
  podAutoSwitchedNotice: boolean;
  courierBlockedByMissingQris: boolean;
  coords: GeoCoords | null;
  locating: boolean;
  onRequestGps: () => void;
  onOpenLocationPicker: () => void;
  quoteData?: CourierQuoteResult;
  quoteError: unknown;
  isQuoteError: boolean;
  estimatedEta: string;
  destRegion: IndonesiaRegionValue;
  onDestRegionChange: (next: IndonesiaRegionValue) => void;
  activePromoCode: string;
  voucherValidation: PublicVoucherValidationResult | null;
  voucherValidating: boolean;
  voucherValidationError: boolean;
  onRetryVoucherValidation: () => void;
  onApplyPromoCode: (code: string) => void;
  onClearPromoCode: () => void;
  subtotalAmount: number;
  validatedDiscountAmount: number;
  estimatedShipping: number;
  estimatedGrandTotal: number;
  consentAccepted: boolean;
  consentError: string | null;
  onConsentChange: (checked: boolean) => void;
  checkoutPending: boolean;
  onSubmitForm: (e: FormEvent<HTMLFormElement>) => void;
}
