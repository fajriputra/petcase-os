export type CurrencyFormatOptions = {
  allowNegative?: boolean;
  allowDecimal?: boolean;
  maxDecimals?: number;
  maxIntegerDigits?: number;
};

export type DecimalFormatOptions = {
  allowNegative?: boolean;
  maxDecimals?: number;
  min?: number;
  max?: number;
};

export type PercentFormatOptions = {
  maxDecimals?: number;
  min?: number;
  max?: number;
};

export type CodeInputMode =
  | 'upper'
  | 'slug'
  | 'promo'
  | 'postal'
  | 'microchip'
  | 'bank_account'
  | 'otp'
  | 'coa';
