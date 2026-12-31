import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import type {
  CheckoutBillingInterval,
  DowngradeMode,
  PaymentGatewayProvider,
  SubscriptionPaymentMethod,
} from './subscriptions.types';

const BILLING_INTERVALS: readonly CheckoutBillingInterval[] = ['MONTHLY', 'YEARLY'];
const DOWNGRADE_MODES: readonly DowngradeMode[] = ['IMMEDIATE', 'END_OF_PERIOD'];
const PAYMENT_METHODS: readonly SubscriptionPaymentMethod[] = [
  'QRIS',
  'VA_BCA',
  'VA_MANDIRI',
  'VA_BNI',
  'VA_BRI',
  'VA_CIMB',
  'VA_BSS',
  'VA_SINARMAS',
  'RETAIL_ALFAMART',
  'RETAIL_ALFAMIDI',
  'RETAIL_POS_INDONESIA',
  'RETAIL_PEGADAIAN',
  'RETAIL_DANDAN',
];
const PROVIDERS: readonly PaymentGatewayProvider[] = ['COOLPAY'];

export class ChangePlanDto {
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  plan_code!: string;

  @IsOptional()
  @IsIn(DOWNGRADE_MODES)
  mode?: DowngradeMode;
}

export class CheckoutSubscriptionDto {
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  plan_code!: string;

  @IsIn(BILLING_INTERVALS)
  billing_interval!: CheckoutBillingInterval;

  @IsIn(PAYMENT_METHODS)
  payment_method!: SubscriptionPaymentMethod;

  @IsOptional()
  @IsIn(PROVIDERS)
  provider?: PaymentGatewayProvider;
}

export class CancelCheckoutDto {
  @IsOptional()
  @IsIn(['USER_CANCELLED', 'TTL_EXPIRED'])
  reason?: 'USER_CANCELLED' | 'TTL_EXPIRED';
}
