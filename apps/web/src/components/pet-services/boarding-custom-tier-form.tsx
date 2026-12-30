'use client';

import { Button } from '@/components/ui/button';
import { CurrencyInput, Field, Input } from '@/components/ui/field';
import type { BoardingCustomTierFormProps } from './pet-services.types';

export function BoardingCustomTierForm({
  name,
  rate,
  saving,
  onNameChange,
  onRateChange,
  onSubmit,
}: BoardingCustomTierFormProps) {
  return (
    <div className="space-y-3 rounded-xl border border-forest-200 bg-forest-50/45 p-4">
      <p className="text-xs font-semibold text-forest-900">
        Buat Tipe Kamar Kustom Baru (mis. Kitten Nursery, Private Garden)
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nama tipe kamar" htmlFor="ct-name">
          <Input
            id="ct-name"
            placeholder="Contoh: Kitten Nursery"
            value={name}
            onChange={(e) => onNameChange(e.target.value)}
          />
        </Field>
        <Field label="Tarif default harian (opsional)" htmlFor="ct-rate">
          <CurrencyInput
            id="ct-rate"
            placeholder="Contoh: 225000"
            value={rate}
            onValueChange={(v) => onRateChange(v)}
          />
        </Field>
      </div>
      <div className="flex justify-end">
        <Button
          type="button"
          size="sm"
          disabled={name.trim().length < 2}
          loading={saving}
          onClick={onSubmit}
        >
          Simpan Tipe Kustom
        </Button>
      </div>
    </div>
  );
}
