import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import type {
  CheckoutBillingInterval,
  PaymentGatewayProvider,
  SubscriptionPaymentMethod,
} from './subscriptions.types';

const BILLING_INTERVALS: readonly CheckoutBillingInterval[] = ['MONTHLY', 'YEARLY'];
const PAYMENT_METHODS: readonly SubscriptionPaymentMethod[] = [
  'QRIS',
  'GOPAY',
  'SHOPEEPAY',
  'VA_BCA',
  'VA_MANDIRI',
  'VA_BNI',
  'VA_BRI',
  'VA_PERMATA',
  'VA_CIMB',
  'CSTORE_ALFAMART',
  'CSTORE_INDOMARET',
];
const PROVIDERS: readonly PaymentGatewayProvider[] = ['MIDTRANS', 'XENDIT'];

export class ChangePlanDto {
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  plan_code!: string;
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
