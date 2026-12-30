'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PawPrint, ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { EmptyState } from '@/components/ui/empty-state';
import { Field, Input } from '@/components/ui/field';
import { QrCodeImage } from '@/components/ui/qr-code-image';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { toast } from '@/stores/toast.store';
import { pseudonymizeCustomerSchema } from './customers.schemas';
import type { CustomerDetailDrawerProps, CustomerItem, CustomerPetItem } from './customers.types';

export function CustomerDetailDrawer({
  open,
  onClose,
  orgId,
  orgSlug,
  customerId,
  canManage,
  canPseudonymize,
  onEdit,
}: CustomerDetailDrawerProps & {
  onEdit?: (customer: CustomerItem) => void;
}) {
  const queryClient = useQueryClient();
  const [showPseudoBox, setShowPseudoBox] = useState(false);
  const [pendingPseudoReason, setPendingPseudoReason] = useState<string | null>(null);

  const detailQuery = useQuery({
    queryKey: ['customers', orgId, 'detail', customerId],
    enabled: open && Boolean(customerId),
    queryFn: async () =>
      (await apiRequest<CustomerItem>(`/customers/${customerId}`, { organizationId: orgId })).data,
  });

  const petsQuery = useQuery({
    queryKey: ['customers', orgId, 'pets', customerId],
    enabled: open && Boolean(customerId),
    queryFn: async () =>
      (
        await apiRequest<{ items: CustomerPetItem[] }>(`/customers/${customerId}/pets`, {
          organizationId: orgId,
        })
      ).data.items,
  });

  const pseudoForm = useZodForm(pseudonymizeCustomerSchema, { reason: '' });
  const resetPseudoForm = pseudoForm.reset;

  useEffect(() => {
    setShowPseudoBox(false);
    setPendingPseudoReason(null);
    resetPseudoForm({ reason: '' });
  }, [open, customerId, resetPseudoForm]);

  const pseudoMutation = useMutation({
    mutationFn: (reason: string) =>
      apiRequest<CustomerItem>(`/customers/${customerId}/pseudonymize`, {
        method: 'POST',
        organizationId: orgId,
        body: { reason },
      }),
    onSuccess: () => {
      toast.success('Data pribadi pelanggan telah disamarkan.');
      setShowPseudoBox(false);
      setPendingPseudoReason(null);
      resetPseudoForm({ reason: '' });
      void queryClient.invalidateQueries({ queryKey: ['customers', orgId] });
    },
    onError: (err) => {
      setPendingPseudoReason(null);
      toast.error(describeApiError(err, 'Gagal menyamarkan data pelanggan.'));
    },
  });

  const customer = detailQuery.data;

  return (
    <>
      <Drawer
      open={open}
      onClose={onClose}
      title={customer ? customer.full_name : 'Detail pelanggan'}
      description={customer ? `Kode ${customer.code}` : undefined}
      footer={
        customer && canManage && !customer.is_pseudonymized ? (
          onEdit ? (
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                onClose();
                onEdit(customer);
              }}
            >
              Ubah profil
            </Button>
          ) : (
            <Link
              href={`/org/${orgSlug}/customers/${customer.id}/edit`}
              onClick={onClose}
              className="inline-flex h-10 items-center justify-center whitespace-nowrap rounded-lg border border-line-strong bg-white px-4 text-sm font-medium text-ink transition-colors hover:bg-paper-deep"
            >
              Ubah profil
            </Link>
          )
        ) : undefined
      }
    >
      {detailQuery.isLoading ? (
        <p className="text-sm text-ink-soft">Memuat detail pelanggan...</p>
      ) : !customer ? (
        <p className="text-sm text-ink-soft">Pelanggan tidak ditemukan.</p>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={customer.is_active ? 'forest' : 'neutral'}>
              {customer.is_active ? 'Aktif' : 'Nonaktif'}
            </Badge>
            {customer.is_pseudonymized && <Badge tone="clay">Disamarkan</Badge>}
            <Badge tone="neutral">Poin loyalitas: {customer.loyalty_points_balance}</Badge>
            <Link
              href={`/org/${orgSlug}/finance`}
              onClick={onClose}
              className="text-xs font-medium text-forest-700 underline underline-offset-2"
            >
              Lihat riwayat faktur
            </Link>
          </div>

          {!customer.is_pseudonymized && (
            <div className="flex flex-col gap-3 rounded-xl border border-forest-200 bg-forest-50/45 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <div className="min-w-0 flex-1 space-y-1 text-xs">
                <p className="font-semibold text-forest-900">Kartu Member QR Pelanggan</p>
                <p className="break-all font-mono text-sm font-bold text-ink">
                  PCO-MBR-{customer.id.slice(0, 8).toUpperCase()}
                </p>
                <p className="text-ink-soft">
                  Pindai di kasir POS untuk poin &amp; diskon level otomatis.
                </p>
              </div>
              <div className="shrink-0 self-center sm:self-auto">
                <QrCodeImage
                  value={`PCO-MBR-${customer.id.slice(0, 8).toUpperCase()}`}
                  size={84}
                  alt={`QR Member ${customer.full_name}`}
                />
              </div>
            </div>
          )}

          <dl className="grid gap-3 rounded-lg border border-line bg-paper-deep/40 p-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-ink-muted">Telepon</dt>
              <dd className="mt-0.5 font-medium">{customer.phone ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Email</dt>
              <dd className="mt-0.5 font-medium">{customer.email ?? '—'}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-ink-muted">Alamat</dt>
              <dd className="mt-0.5">
                {customer.addresses && customer.addresses.length > 0
                  ? customer.addresses
                      .map((a) => [a.line1, a.city, a.province].filter(Boolean).join(', '))
                      .join(' · ')
                  : '—'}
              </dd>
            </div>
            {customer.notes && (
              <div className="sm:col-span-2">
                <dt className="text-xs text-ink-muted">Catatan</dt>
                <dd className="mt-0.5 whitespace-pre-wrap text-ink-soft">{customer.notes}</dd>
              </div>
            )}
          </dl>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-semibold">Hewan peliharaan terkait</h3>
              <Link
                href={`/org/${orgSlug}/patients`}
                className="text-xs font-medium text-forest-700 hover:underline"
              >
                Buka daftar pasien
              </Link>
            </div>
            {petsQuery.isLoading ? (
              <p className="text-xs text-ink-soft">Memuat daftar hewan...</p>
            ) : !petsQuery.data || petsQuery.data.length === 0 ? (
              <EmptyState
                compact
                icon={<PawPrint className="h-5 w-5" aria-hidden="true" />}
                title="Belum ada hewan tertaut"
                description="Hewan peliharaan milik pelanggan ini akan muncul di sini."
              />
            ) : (
              <ul className="space-y-2">
                {petsQuery.data.map((pet) => (
                  <li
                    key={`${pet.pet_id}-${pet.valid_from}`}
                    className="flex items-center justify-between rounded-lg border border-line bg-white px-3.5 py-2.5 text-sm"
                  >
                    <div className="flex items-center gap-2.5">
                      <PawPrint className="h-4 w-4 text-forest-700" />
                      <div>
                        <Link
                          href={`/org/${orgSlug}/patients/${pet.pet_id}`}
                          className="font-medium text-ink hover:text-forest-700 hover:underline"
                        >
                          {pet.name}
                        </Link>
                        <p className="text-xs text-ink-muted">
                          {pet.species_name}
                          {pet.breed_name ? ` · ${pet.breed_name}` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {pet.is_primary && !pet.valid_until && <Badge tone="forest">Utama</Badge>}
                      {pet.valid_until && <Badge tone="neutral">Riwayat</Badge>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {canPseudonymize && !customer.is_pseudonymized && (
            <div className="rounded-lg border border-clay-300 bg-clay-50/60 p-4">
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-clay-700" />
                <div className="flex-1">
                  <p className="text-sm font-medium text-clay-900">
                    Privasi data (Samarkan identitas)
                  </p>
                  <p className="mt-0.5 text-xs text-clay-800">
                    Menghapus data identitas pribadi pelanggan (nama, telepon, email, alamat) secara
                    permanen sembari mempertahankan rekam medis dan faktur yang terikat.
                  </p>
                  {!showPseudoBox ? (
                    <Button
                      size="sm"
                      variant="danger"
                      className="mt-3"
                      onClick={() => setShowPseudoBox(true)}
                    >
                      Samarkan data pribadi
                    </Button>
                  ) : (
                    <form
                      noValidate
                      onSubmit={pseudoForm.handleSubmit((v) =>
                        setPendingPseudoReason(v.reason.trim()),
                      )}
                      className="mt-3 space-y-2.5"
                    >
                      <Field
                        label="Alasan penyamaran data"
                        htmlFor="pseudo-reason"
                        required
                        error={pseudoForm.errors.reason}
                      >
                        <Input
                          id="pseudo-reason"
                          placeholder="Contoh: Permintaan pemilik untuk menghapus data pribadi"
                          invalid={Boolean(pseudoForm.errors.reason)}
                          value={pseudoForm.values.reason}
                          onChange={(e) => pseudoForm.setValue('reason', e.target.value)}
                        />
                      </Field>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="danger"
                          type="submit"
                          loading={pseudoMutation.isPending}
                        >
                          Konfirmasi anonimisasi
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          type="button"
                          onClick={() => setShowPseudoBox(false)}
                        >
                          Batal
                        </Button>
                      </div>
                    </form>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
      </Drawer>

      <ConfirmDialog
        open={Boolean(pendingPseudoReason)}
        tone="danger"
        title={`Samarkan data pribadi ${customer?.full_name ?? 'pelanggan ini'}?`}
        description={
          <>
            Tindakan ini bersifat <strong>permanen dan tidak dapat dibatalkan</strong>. Nama,
            telepon, email, dan alamat milik{' '}
            <strong>{customer?.full_name ?? 'pelanggan ini'}</strong> akan dihapus secara permanen,
            sementara rekam medis dan riwayat faktur tetap dipertahankan.
          </>
        }
        confirmLabel="Ya, samarkan permanen"
        loading={pseudoMutation.isPending}
        onCancel={() => {
          if (!pseudoMutation.isPending) setPendingPseudoReason(null);
        }}
        onConfirm={() => {
          if (pendingPseudoReason) pseudoMutation.mutate(pendingPseudoReason);
        }}
      />
    </>
  );
}
