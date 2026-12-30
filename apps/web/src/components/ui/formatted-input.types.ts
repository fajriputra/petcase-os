import type { InputHTMLAttributes } from 'react';
import type { CodeInputMode } from '@/lib/input-formatters.types';

type BaseFormattedInputProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'value' | 'onChange' | 'type'
> & {
  value: string | number | null | undefined;
  onValueChange: (canonicalValue: string) => void;
  invalid?: boolean;
  hasError?: boolean;
};

export interface CurrencyInputProps extends BaseFormattedInputProps {
  /** Prefix mata uang di dalam input. Default "Rp". Set "" untuk menyembunyikan prefix. */
  currencyPrefix?: string;
  allowNegative?: boolean;
  allowDecimal?: boolean;
  maxDecimals?: number;
}

export type NpwpInputProps = BaseFormattedInputProps;

export type NsfpInputProps = BaseFormattedInputProps;

export interface PhoneInputProps extends BaseFormattedInputProps {
  /**
   * Default `false`: menampilkan format rapi (+62 812-...) dan mengirim nilai kanonis bersih (+62812... / 0812...).
   * Set `true` untuk field tampilan publik (mis. Profil Situs CMS / Label Kanal WA) yang memang menyimpan format tampilan.
   */
  emitFormatted?: boolean;
}

export interface PercentInputProps extends BaseFormattedInputProps {
  maxDecimals?: number;
  min?: number;
  max?: number;
  hideSuffix?: boolean;
}

export interface DecimalUnitInputProps extends BaseFormattedInputProps {
  unit?: string;
  allowNegative?: boolean;
  maxDecimals?: number;
  min?: number;
  max?: number;
}

export interface CodeInputProps extends BaseFormattedInputProps {
  mode: CodeInputMode;
  prefix?: string;
  suffix?: string;
}
