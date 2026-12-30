'use client';

import { CodeInput, FieldShell, SelectField, TextField } from '@/components/ui/field';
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
        <FieldShell id="slug" label="Alamat URL (slug)" error={errors.slug}>
          {(aria) => (
            <CodeInput
              mode="slug"
              id="slug"
              name="slug"
              placeholder="klinik-hewan-nusantara"
              className="text-sm"
              value={values.slug}
              invalid={Boolean(errors.slug)}
              onValueChange={onSlugChange}
              onBlur={() => onBlurField('slug')}
              {...aria}
            />
          )}
        </FieldShell>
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
