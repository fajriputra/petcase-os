'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Alert } from '@/components/ui/feedback';
import { Field, Input, Select } from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import { apiRequest } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { BOARDING_ROOM_TIERS } from './pet-services.constants';
import { createBoardingRoomSchema } from './pet-services.schemas';

export function BoardingRoomCreateForm({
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
  const backHref = `/org/${orgSlug}/pet-services`;
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const form = useZodForm(createBoardingRoomSchema, {
    code: '',
    name: '',
    room_tier: 'STANDARD',
    daily_rate: '150000',
  });

  const createMut = useMutation({
    mutationFn: async (vals: typeof form.values) => {
      await apiRequest('/boarding-rooms', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: vals,
      });
    },
    onSuccess: async () => {
      setErrorMsg(null);
      toast.success('Kamar penitipan baru berhasil ditambahkan.');
      await qc.invalidateQueries({ queryKey: ['boarding-rooms', orgId, branchId] });
      router.push(backHref);
    },
    onError: (e: Error) => setErrorMsg(e.message),
  });

  return (
    <FormPageLayout
      backHref={backHref}
      backLabel="Kembali ke grooming & penitipan"
      title="Tambah kamar penitipan"
      description="Tambahkan kamar penitipan baru untuk cabang aktif."
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={form.handleSubmit((v) => createMut.mutate(v))}
      >
        {errorMsg && <Alert tone="danger">{errorMsg}</Alert>}
        <Field label="Kode kamar" error={form.errors.code} required>
          <Input
            value={form.values.code}
            hasError={Boolean(form.errors.code)}
            onChange={(e) => form.setValue('code', e.target.value)}
            placeholder="CONDO-01"
          />
        </Field>
        <Field label="Nama kamar" error={form.errors.name} required>
          <Input
            value={form.values.name}
            hasError={Boolean(form.errors.name)}
            onChange={(e) => form.setValue('name', e.target.value)}
            placeholder="Cat Condo Lantai 1"
          />
        </Field>
        <Field label="Kelas kamar" error={form.errors.room_tier} required>
          <Select
            placeholder="Pilih kelas kamar…"
            value={form.values.room_tier}
            options={BOARDING_ROOM_TIERS}
            onChange={(e) =>
              form.setValue(
                'room_tier',
                e.target.value as 'STANDARD' | 'VIP' | 'CAT_CONDO' | 'LARGE_DOG',
              )
            }
          />
        </Field>
        <Field label="Tarif harian (IDR)" error={form.errors.daily_rate} required>
          <Input
            placeholder="Masukkan tarif harian (idr)"
            value={form.values.daily_rate}
            hasError={Boolean(form.errors.daily_rate)}
            onChange={(e) => form.setValue('daily_rate', e.target.value)}
          />
        </Field>
        <FormPageActions
          cancelHref={backHref}
          submitLabel="Simpan kamar"
          loading={createMut.isPending}
          disabled={!branchId}
        />
      </form>
    </FormPageLayout>
  );
}
