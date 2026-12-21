'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRightLeft } from 'lucide-react';
import { useState } from 'react';
import type { CustomerListPayload } from '@/components/customers/customers.types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { Panel } from '@/components/ui/panel';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import { PET_OWNER_TRANSFER_INITIAL } from './patients.constants';
import { transferOwnerSchema, type TransferOwnerValues } from './patients.schemas';
import type { PetOwnerRecord } from './patients.types';

interface PetOwnerTransferPanelProps {
  orgId: string;
  petId: string;
  owners: PetOwnerRecord[];
  canManageOwner: boolean;
}

export function PetOwnerTransferPanel({
  orgId,
  petId,
  owners,
  canManageOwner,
}: PetOwnerTransferPanelProps) {
  const queryClient = useQueryClient();
  const [openForm, setOpenForm] = useState(false);
  const form = useZodForm(transferOwnerSchema, PET_OWNER_TRANSFER_INITIAL);

  const customersQuery = useQuery({
    queryKey: ['customers', orgId, 'owner-transfer-options'],
    enabled: openForm,
    queryFn: async () =>
      (
        await apiRequest<CustomerListPayload>('/customers?is_active=true&limit=100', {
          organizationId: orgId,
        })
      ).data.items,
  });

  const mutation = useMutation({
    mutationFn: (values: TransferOwnerValues) =>
      apiRequest<PetOwnerRecord>(`/pets/${petId}/owners`, {
        method: 'POST',
        organizationId: orgId,
        body: {
          customer_id: values.customer_id,
          relationship: values.relationship,
          is_primary: values.is_primary,
          transfer_reason: values.transfer_reason.trim(),
        },
      }),
    onSuccess: () => {
      toast.success('Riwayat kepemilikan hewan berhasil diperbarui.');
      form.reset(PET_OWNER_TRANSFER_INITIAL);
      setOpenForm(false);
      void queryClient.invalidateQueries({ queryKey: ['pets', orgId, 'detail', petId] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal memperbarui kepemilikan hewan.')),
  });

  return (
    <Panel
      title="Kepemilikan & riwayat transfer (Effective-Dated)"
      description="Transfer pemilik utama menutup relasi lama tanpa menghapus jejak historis."
      actions={
        canManageOwner ? (
          <Button size="sm" variant="secondary" onClick={() => setOpenForm((v) => !v)}>
            <ArrowRightLeft className="h-3.5 w-3.5" />
            Transfer / tambah pemilik
          </Button>
        ) : undefined
      }
    >
      {openForm && (
        <form
          noValidate
          onSubmit={form.handleSubmit((v) => mutation.mutate(v))}
          className="mb-5 space-y-3 rounded-lg border border-line bg-paper-deep/40 p-4"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Pelanggan" htmlFor="tr-cust" required error={form.errors.customer_id}>
              <Select
                placeholder="Pilih pelanggan..."
                id="tr-cust"
                invalid={Boolean(form.errors.customer_id)}
                value={form.values.customer_id}
                onChange={(e) => form.setValue('customer_id', e.target.value)}
              >
                <option value="">Pilih pelanggan...</option>
                {(customersQuery.data ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.full_name} ({c.code})
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Hubungan" htmlFor="tr-rel">
              <Select
                placeholder="Pilih hubungan…"
                id="tr-rel"
                value={form.values.relationship}
                onChange={(e) =>
                  form.setValue(
                    'relationship',
                    e.target.value as TransferOwnerValues['relationship'],
                  )
                }
              >
                <option value="OWNER">Pemilik (OWNER)</option>
                <option value="CAREGIVER">Pengasuh (CAREGIVER)</option>
                <option value="PAYER">Penanggung Biaya (PAYER)</option>
              </Select>
            </Field>
          </div>
          <Field
            label="Alasan (dicatat pada audit log)"
            htmlFor="tr-reason"
            required
            error={form.errors.transfer_reason}
          >
            <Input
              id="tr-reason"
              placeholder="Contoh: Adopsi resmi ke pemilik baru"
              invalid={Boolean(form.errors.transfer_reason)}
              value={form.values.transfer_reason}
              onChange={(e) => form.setValue('transfer_reason', e.target.value)}
            />
          </Field>
          <label className="flex items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              checked={form.values.is_primary}
              onChange={(e) => form.setValue('is_primary', e.target.checked)}
              className="h-4 w-4 rounded border-line text-forest-700"
            />
            Jadikan pemilik utama aktif (otomatis menutup pemilik utama sebelumnya)
          </label>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setOpenForm(false)}>
              Batal
            </Button>
            <Button type="submit" size="sm" loading={mutation.isPending}>
              Simpan kepemilikan
            </Button>
          </div>
        </form>
      )}

      <div className="divide-y divide-line rounded-lg border border-line bg-white">
        {owners.map((o) => (
          <div
            key={o.id}
            className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
          >
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-ink">{o.customer_name}</span>
                <span className="font-mono text-xs text-ink-muted">{o.customer_code}</span>
                {o.is_primary && !o.valid_until && <Badge tone="forest">Pemilik Utama Aktif</Badge>}
                {o.valid_until && <Badge tone="neutral">Riwayat Sebelumnya</Badge>}
                <Badge tone="neutral">{o.relationship}</Badge>
              </div>
              {o.transfer_reason && (
                <p className="mt-0.5 text-xs text-ink-soft">Catatan: {o.transfer_reason}</p>
              )}
            </div>
            <div className="text-xs text-ink-muted">
              Mulai {formatDateTime(o.valid_from)}
              {o.valid_until ? ` · Berakhir ${formatDateTime(o.valid_until)}` : ''}
            </div>
          </div>
        ))}
      </div>
    </Panel>
  );
}
