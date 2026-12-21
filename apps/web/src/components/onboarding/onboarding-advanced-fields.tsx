'use client';

import { SelectField, TextField } from '@/components/ui/field';
import {
  ONBOARDING_COUNTRY_OPTIONS,
  ONBOARDING_CURRENCY_OPTIONS,
  ONBOARDING_TIMEZONE_OPTIONS,
} from './onboarding.constants';
import type { OnboardingAdvancedFieldsProps } from './onboarding.types';

export function OnboardingAdvancedFields({
  values,
  errors,
  onSlugChange,
  onBranchNameChange,
  onCountryChange,
  onTimezoneChange,
  onCurrencyChange,
  onBlurField,
}: OnboardingAdvancedFieldsProps) {
  return (
    <div className="space-y-4 border-t border-line pt-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          name="slug"
          label="Alamat URL (slug)"
          placeholder="klinik-hewan-nusantara"
          className="font-mono text-sm"
          value={values.slug}
          error={errors.slug}
          onChange={(e) => onSlugChange(e.target.value.toLowerCase())}
          onBlur={() => onBlurField('slug')}
        />
        <TextField
          name="branchName"
          label="Nama cabang pertama"
          placeholder="Cabang Utama"
          value={values.branchName}
          error={errors.branchName}
          onChange={(e) => onBranchNameChange(e.target.value)}
          onBlur={() => onBlurField('branchName')}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <SelectField
          placeholder="Pilih negara…"
          name="countryCode"
          label="Negara"
          value={values.countryCode}
          error={errors.countryCode}
          onChange={(e) => onCountryChange(e.target.value)}
          options={ONBOARDING_COUNTRY_OPTIONS}
        />
        <SelectField
          placeholder="Pilih zona waktu…"
          name="timezone"
          label="Zona waktu"
          value={values.timezone}
          error={errors.timezone}
          onChange={(e) => onTimezoneChange(e.target.value)}
          options={ONBOARDING_TIMEZONE_OPTIONS}
        />
        <SelectField
          placeholder="Pilih mata uang…"
          name="currencyCode"
          label="Mata uang"
          value={values.currencyCode}
          error={errors.currencyCode}
          onChange={(e) => onCurrencyChange(e.target.value)}
          options={ONBOARDING_CURRENCY_OPTIONS}
        />
      </div>
    </div>
  );
}
