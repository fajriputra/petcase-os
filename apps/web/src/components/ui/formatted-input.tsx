'use client';

import type { ChangeEvent, FocusEvent } from 'react';
import { cn } from '@/lib/cn';
import {
  clampDecimalOnBlur,
  formatCodeByMode,
  formatCurrencyDisplay,
  formatIndonesiaPhoneDisplay,
  formatNpwpInput,
  formatNsfpInput,
  parseCurrencyInput,
  parseDecimalInput,
  parsePercentInput,
  parsePhoneCanonical,
} from '@/lib/input-formatters';
import { CONTROL_BASE, CONTROL_ERR, CONTROL_OK } from './field.constants';
import type {
  CodeInputProps,
  CurrencyInputProps,
  DecimalUnitInputProps,
  NpwpInputProps,
  NsfpInputProps,
  PercentInputProps,
  PhoneInputProps,
} from './formatted-input.types';

export type {
  CodeInputProps,
  CurrencyInputProps,
  DecimalUnitInputProps,
  NpwpInputProps,
  NsfpInputProps,
  PercentInputProps,
  PhoneInputProps,
} from './formatted-input.types';

/**
 * Input Rupiah / Mata Uang otomatis terformat dengan pemisah ribuan titik ("150.000"),
 * namun tetap mengirim nilai numerik mentah kanonis ("150000") ke form & API.
 */
export function CurrencyInput({
  value,
  onValueChange,
  currencyPrefix = 'Rp',
  allowNegative = false,
  allowDecimal = false,
  maxDecimals = 2,
  invalid,
  hasError,
  className,
  onBlur,
  placeholder = '0',
  ...props
}: CurrencyInputProps) {
  const isInvalid = Boolean(invalid ?? hasError);
  const opts = { allowNegative, allowDecimal, maxDecimals };
  const displayValue = formatCurrencyDisplay(value, opts);

  function handleChange(e: ChangeEvent<HTMLInputElement>) {
    const canonical = parseCurrencyInput(e.target.value, opts);
    onValueChange(canonical);
  }

  function handleBlur(e: FocusEvent<HTMLInputElement>) {
    const cur = String(value ?? '');
    if (cur === '-' || cur.endsWith('.')) {
      const cleaned = cur === '-' ? '' : cur.slice(0, -1);
      onValueChange(cleaned);
    }
    onBlur?.(e);
  }

  if (!currencyPrefix) {
    return (
      <input
        type="text"
        inputMode={allowDecimal ? 'decimal' : 'numeric'}
        aria-invalid={isInvalid ? true : undefined}
        value={displayValue}
        placeholder={placeholder}
        onChange={handleChange}
        onBlur={handleBlur}
        className={cn(
          CONTROL_BASE,
          'font-mono tabular-nums',
          isInvalid ? CONTROL_ERR : CONTROL_OK,
          className,
        )}
        {...props}
      />
    );
  }

  return (
    <div className="relative flex items-center">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-3 select-none font-mono text-xs font-semibold text-ink-mute"
      >
        {currencyPrefix}
      </span>
      <input
        type="text"
        inputMode={allowDecimal ? 'decimal' : 'numeric'}
        aria-invalid={isInvalid ? true : undefined}
        value={displayValue}
        placeholder={placeholder}
        onChange={handleChange}
        onBlur={handleBlur}
        className={cn(
          CONTROL_BASE,
          'pl-9 font-mono tabular-nums',
          isInvalid ? CONTROL_ERR : CONTROL_OK,
          className,
        )}
        {...props}
      />
    </div>
  );
}

/**
 * Input NPWP Indonesia 15 digit (XX.XXX.XXX.X-XXX.XXX) & 16 digit / NIK (XXXX.XXXX.XXXX.XXXX).
 */
export function NpwpInput({
  value,
  onValueChange,
  invalid,
  hasError,
  className,
  placeholder = '01.234.567.8-901.000',
  ...props
}: NpwpInputProps) {
  const isInvalid = Boolean(invalid ?? hasError);
  const displayValue = formatNpwpInput(String(value ?? ''));

  return (
    <input
      type="text"
      inputMode="numeric"
      aria-invalid={isInvalid ? true : undefined}
      value={displayValue}
      placeholder={placeholder}
      onChange={(e) => onValueChange(formatNpwpInput(e.target.value))}
      className={cn(
        CONTROL_BASE,
        'font-mono tracking-wide',
        isInvalid ? CONTROL_ERR : CONTROL_OK,
        className,
      )}
      {...props}
    />
  );
}

/**
 * Input Nomor Seri Faktur Pajak DJP 16 digit (XXX.XXX-XX.XXXXXXXX).
 */
export function NsfpInput({
  value,
  onValueChange,
  invalid,
  hasError,
  className,
  placeholder = '010.001-26.12345678',
  ...props
}: NsfpInputProps) {
  const isInvalid = Boolean(invalid ?? hasError);
  const displayValue = formatNsfpInput(String(value ?? ''));

  return (
    <input
      type="text"
      inputMode="numeric"
      aria-invalid={isInvalid ? true : undefined}
      value={displayValue}
      placeholder={placeholder}
      onChange={(e) => onValueChange(formatNsfpInput(e.target.value))}
      className={cn(
        CONTROL_BASE,
        'font-mono tracking-wide',
        isInvalid ? CONTROL_ERR : CONTROL_OK,
        className,
      )}
      {...props}
    />
  );
}

/**
 * Input Nomor Telepon / WhatsApp Indonesia dengan pemisah baca otomatis.
 */
export function PhoneInput({
  value,
  onValueChange,
  emitFormatted = false,
  invalid,
  hasError,
  className,
  placeholder = '0812-3456-7890',
  ...props
}: PhoneInputProps) {
  const isInvalid = Boolean(invalid ?? hasError);
  const rawStr = String(value ?? '');
  const displayValue = formatIndonesiaPhoneDisplay(rawStr);

  return (
    <input
      type="tel"
      inputMode="tel"
      maxLength={22}
      aria-invalid={isInvalid ? true : undefined}
      value={displayValue}
      placeholder={placeholder}
      onChange={(e) => {
        const nextDisplay = formatIndonesiaPhoneDisplay(e.target.value);
        onValueChange(emitFormatted ? nextDisplay : parsePhoneCanonical(e.target.value));
      }}
      className={cn(
        CONTROL_BASE,
        'font-mono tabular-nums',
        isInvalid ? CONTROL_ERR : CONTROL_OK,
        className,
      )}
      {...props}
    />
  );
}

/**
 * Input Persentase (0-100%) dengan suffix "%" rapi dan batas 2 desimal.
 */
export function PercentInput({
  value,
  onValueChange,
  maxDecimals = 2,
  min = 0,
  max = 100,
  hideSuffix = false,
  invalid,
  hasError,
  className,
  onBlur,
  placeholder = '0',
  ...props
}: PercentInputProps) {
  const isInvalid = Boolean(invalid ?? hasError);
  const strVal = String(value ?? '');

  function handleChange(e: ChangeEvent<HTMLInputElement>) {
    onValueChange(parsePercentInput(e.target.value, { maxDecimals, min, max }));
  }

  function handleBlur(e: FocusEvent<HTMLInputElement>) {
    const clamped = clampDecimalOnBlur(strVal, { allowNegative: false, maxDecimals, min, max });
    if (clamped !== strVal) onValueChange(clamped);
    onBlur?.(e);
  }

  const inputEl = (
    <input
      type="text"
      inputMode="decimal"
      aria-invalid={isInvalid ? true : undefined}
      value={strVal}
      placeholder={placeholder}
      onChange={handleChange}
      onBlur={handleBlur}
      className={cn(
        CONTROL_BASE,
        'font-mono tabular-nums',
        !hideSuffix && 'pr-9',
        isInvalid ? CONTROL_ERR : CONTROL_OK,
        className,
      )}
      {...props}
    />
  );

  if (hideSuffix) return inputEl;

  return (
    <div className="relative flex items-center">
      {inputEl}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-3 select-none font-mono text-xs font-semibold text-ink-mute"
      >
        %
      </span>
    </div>
  );
}

/**
 * Input Desimal / Pengukuran Klinis & Kuantitas (berat kg, suhu °C, volume mL, jarak km, dll.)
 * menerima tanda koma maupun titik, dan mengirim angka desimal kanonis bertitik ke state/API.
 */
export function DecimalUnitInput({
  value,
  onValueChange,
  unit,
  allowNegative = false,
  maxDecimals = 2,
  min,
  max,
  invalid,
  hasError,
  className,
  onBlur,
  placeholder = '0',
  ...props
}: DecimalUnitInputProps) {
  const isInvalid = Boolean(invalid ?? hasError);
  const strVal = String(value ?? '');

  function handleChange(e: ChangeEvent<HTMLInputElement>) {
    onValueChange(parseDecimalInput(e.target.value, { allowNegative, maxDecimals, min, max }));
  }

  function handleBlur(e: FocusEvent<HTMLInputElement>) {
    const clamped = clampDecimalOnBlur(strVal, { allowNegative, maxDecimals, min, max });
    if (clamped !== strVal) onValueChange(clamped);
    onBlur?.(e);
  }

  const inputEl = (
    <input
      type="text"
      inputMode={maxDecimals === 0 ? 'numeric' : 'decimal'}
      aria-invalid={isInvalid ? true : undefined}
      value={strVal}
      placeholder={placeholder}
      onChange={handleChange}
      onBlur={handleBlur}
      className={cn(
        CONTROL_BASE,
        'font-mono tabular-nums',
        unit && (unit.length > 4 ? 'pr-16' : 'pr-12'),
        isInvalid ? CONTROL_ERR : CONTROL_OK,
        className,
      )}
      {...props}
    />
  );

  if (!unit) return inputEl;

  return (
    <div className="relative flex items-center">
      {inputEl}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-3 select-none font-mono text-[11px] font-semibold text-ink-mute"
      >
        {unit}
      </span>
    </div>
  );
}

/**
 * Input Kode Terstandar (SKU/Cabang/COA auto-uppercase, Slug auto-lowercase,
 * Promo strict case-sensitive tanpa spasi, Kode Pos 5 digit, Mikrochip ISO 15 digit,
 * Rekening Bank, dan OTP 6 digit).
 */
export function CodeInput({
  value,
  onValueChange,
  mode,
  prefix,
  suffix,
  invalid,
  hasError,
  className,
  ...props
}: CodeInputProps) {
  const isInvalid = Boolean(invalid ?? hasError);
  const { display } = formatCodeByMode(String(value ?? ''), mode);

  const inputModeMap: Record<CodeInputProps['mode'], 'numeric' | 'text'> = {
    postal: 'numeric',
    otp: 'numeric',
    bank_account: 'numeric',
    coa: 'text',
    upper: 'text',
    slug: 'text',
    promo: 'text',
    microchip: 'text',
  };

  const inputEl = (
    <input
      type="text"
      inputMode={inputModeMap[mode]}
      autoCapitalize={mode === 'upper' ? 'characters' : 'none'}
      autoCorrect="off"
      spellCheck={false}
      aria-invalid={isInvalid ? true : undefined}
      value={display}
      onChange={(e) => {
        const res = formatCodeByMode(e.target.value, mode);
        onValueChange(res.canonical);
      }}
      className={cn(
        CONTROL_BASE,
        'font-mono',
        mode === 'otp' && 'tracking-[0.25em] text-center',
        prefix && 'pl-9',
        suffix && 'pr-10',
        isInvalid ? CONTROL_ERR : CONTROL_OK,
        className,
      )}
      {...props}
    />
  );

  if (!prefix && !suffix) return inputEl;

  return (
    <div className="relative flex items-center">
      {prefix && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-3 select-none font-mono text-xs font-semibold text-ink-mute"
        >
          {prefix}
        </span>
      )}
      {inputEl}
      {suffix && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-3 select-none font-mono text-xs font-semibold text-ink-mute"
        >
          {suffix}
        </span>
      )}
    </div>
  );
}
