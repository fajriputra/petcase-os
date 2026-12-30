'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Sparkles } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { CheckboxField } from '@/components/ui/checkbox-field';
import { Alert } from '@/components/ui/feedback';
import { Field, Input } from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import { apiRequest } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { createWardSchema, parseOptionalCapacity } from './hospital.schemas';
import type { HospitalWardItem } from './hospital.types';

export function WardCreateForm({
  orgId,
  orgSlug,
  branchId,
}: {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
}) {
  const router = useRouter();
  const qc = useQueryClient();
  const backHref = `/org/${orgSlug}/hospital/wards`;
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const form = useZodForm(createWardSchema, {
    name: '',
    is_isolation: false,
    max_rooms: '',
  });

  const createMut = useMutation({
    mutationFn: async (vals: typeof form.values) =>
      apiRequest<HospitalWardItem>('/wards', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          name: vals.name.trim(),
          is_isolation: vals.is_isolation,
          max_rooms: parseOptionalCapacity(vals.max_rooms),
        },
      }),
    onSuccess: async (res) => {
      setErrMsg(null);
      const code = res.data?.code;
      toast.success(
        code
          ? `Bangsal rawat inap baru berhasil ditambahkan (${code}).`
          : 'Bangsal rawat inap baru berhasil ditambahkan.',
      );
      await qc.invalidateQueries({ queryKey: ['hospital-wards', orgId, branchId] });
      router.push(backHref);
    },
    onError: (e: Error) => setErrMsg(e.message),
  });

  return (
    <FormPageLayout
      backHref={backHref}
      backLabel="Kembali ke rawat inap & IGD"
      title="Tambah bangsal rawat inap"
      description="Tambahkan bangsal baru untuk pengelompokan ruang dan tempat tidur rawat inap."
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={form.handleSubmit((v) => createMut.mutate(v))}
      >
        {errMsg && <Alert tone="danger">{errMsg}</Alert>}
        <div className="flex items-start gap-2.5 rounded-lg border border-forest-200/80 bg-forest-50/50 px-3.5 py-2.5 text-xs leading-relaxed text-forest-800">
          <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-forest-700" aria-hidden="true" />
          <span>Kode bangsal dibuat otomatis oleh sistem (mis. BGS-ISOLASI-01)</span>
        </div>
        <Field label="Nama bangsal" error={form.errors.name} required>
          <Input
            value={form.values.name}
            hasError={Boolean(form.errors.name)}
            onChange={(e) => form.setValue('name', e.target.value)}
            placeholder="Bangsal ICU Hewan"
          />
        </Field>
        <Field
          label="Maksimal Ruang (Opsional)"
          htmlFor="ward-create-max-rooms"
          hint="Kosongkan bila tanpa batas"
          error={form.errors.max_rooms}
        >
          <Input
            id="ward-create-max-rooms"
            type="number"
            min={1}
            max={500}
            step={1}
            inputMode="numeric"
            value={form.values.max_rooms}
            hasError={Boolean(form.errors.max_rooms)}
            onChange={(e) => form.setValue('max_rooms', e.target.value)}
            placeholder="Contoh: 5"
          />
        </Field>
        <div className="rounded-lg border border-line bg-paper/40 px-3.5 py-2.5">
          <CheckboxField
            name="is_isolation"
            label="Bangsal isolasi penyakit menular"
            checked={form.values.is_isolation}
            onChange={(e) => form.setValue('is_isolation', e.target.checked)}
          />
        </div>
        <FormPageActions
          cancelHref={backHref}
          submitLabel="Simpan bangsal"
          loading={createMut.isPending}
          disabled={!branchId}
        />
      </form>
    </FormPageLayout>
  );
}
