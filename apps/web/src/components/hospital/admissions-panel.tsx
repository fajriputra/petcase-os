'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BedDouble, Pencil, Plus, Receipt, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { QuickBillDrawer } from '@/components/finance/quick-bill-drawer';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { Alert, EmptyState, ErrorState } from '@/components/ui/feedback';
import { Field, Select, Textarea } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { usePetCombobox } from '@/hooks/use-entity-comboboxes';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/format';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import {
  getHospitalInvoiceBadgeMeta,
  useHospitalBillingPermissions,
} from './hospital-billing.utils';
import {
  ACUITY_META,
  ACUITY_SELECT_OPTIONS,
  ADMISSION_STATUS_META,
} from './hospital.constants';
import { createAdmissionSchema, updateAdmissionSchema } from './hospital.schemas';
import type { AdmissionListItem, HospitalWardItem } from './hospital.types';
import { SmartBedPicker } from './smart-bed-picker';

export function AdmissionsPanel({
  orgSlug,
  orgId,
  branchId,
  canManageAdmission,
  canIssueInvoice: canIssueInvoiceProp,
  canRecordPayment: canRecordPaymentProp,
  canReadInvoice: canReadInvoiceProp,
}: {
  orgSlug: string;
  orgId: string;
  branchId: string | undefined;
  canManageAdmission: boolean;
  canIssueInvoice?: boolean;
  canRecordPayment?: boolean;
  canReadInvoice?: boolean;
}) {
  const qc = useQueryClient();
  const searchParams = useSearchParams();
  const branchCode = searchParams.get('branch');
  const branchSuffix = branchCode ? `?branch=${encodeURIComponent(branchCode)}` : '';

  const { canIssueInvoice, canRecordPayment, canReadInvoice } = useHospitalBillingPermissions(
    orgId,
    branchId,
    {
      canIssueInvoice: canIssueInvoiceProp,
      canRecordPayment: canRecordPaymentProp,
      canReadInvoice: canReadInvoiceProp,
    },
  );
  const canViewInvoiceDrawer = canIssueInvoice || canReadInvoice;

  const [statusFilter, setStatusFilter] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [bedPickerResetKey, setBedPickerResetKey] = useState(0);

  const [editingAdmission, setEditingAdmission] = useState<AdmissionListItem | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdmissionListItem | null>(null);
  const [billingTarget, setBillingTarget] = useState<AdmissionListItem | null>(null);

  const pagination = useServerPagination(10, statusFilter);

  const petCombo = usePetCombobox(orgId, { enabled: createOpen });

  const wardsQuery = useQuery({
    queryKey: ['hospital-wards', orgId, branchId],
    enabled: Boolean(branchId) && createOpen,
    queryFn: async () =>
      (await apiRequest<HospitalWardItem[]>('/wards', { organizationId: orgId, branchId })).data,
  });

  const admissionsQuery = useQuery({
    queryKey: [
      'hospital-admissions',
      orgId,
      branchId,
      statusFilter,
      pagination.page,
      pagination.pageSize,
    ],
    enabled: Boolean(branchId),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      if (statusFilter) qs.set('status', statusFilter);
      return apiRequest<AdmissionListItem[]>(`/admissions?${qs.toString()}`, {
        organizationId: orgId,
        branchId,
      });
    },
  });

  const form = useZodForm(createAdmissionSchema, {
    pet_id: '',
    acuity_level: 'STABLE',
    bed_id: '',
    reason: '',
  });

  const editForm = useZodForm(updateAdmissionSchema, {
    acuity_level: 'STABLE',
    reason: '',
  });

  const createMut = useMutation({
    mutationFn: async (vals: typeof form.values) => {
      setCreateError(null);
      await apiRequest('/admissions', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          pet_id: vals.pet_id,
          acuity_level: vals.acuity_level,
          reason: vals.reason.trim(),
          ...(vals.bed_id ? { bed_id: vals.bed_id } : {}),
        },
      });
    },
    onSuccess: async () => {
      toast.success('Pasien berhasil didaftarkan ke rawat inap.');
      setCreateError(null);
      form.reset({ pet_id: '', acuity_level: 'STABLE', bed_id: '', reason: '' });
      setBedPickerResetKey((k) => k + 1);
      setCreateOpen(false);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['hospital-wards', orgId, branchId] }),
        qc.invalidateQueries({ queryKey: ['hospital-admissions', orgId, branchId] }),
      ]);
    },
    onError: (err) => {
      const msg = describeApiError(err, 'Gagal mendaftarkan pasien rawat inap.');
      setCreateError(msg);
      toast.error(msg);
    },
  });

  const updateMut = useMutation({
    mutationFn: async ({
      adm,
      vals,
    }: {
      adm: AdmissionListItem;
      vals: typeof editForm.values;
    }) => {
      setEditError(null);
      await apiRequest(`/admissions/${adm.id}`, {
        method: 'PATCH',
        organizationId: orgId,
        branchId,
        body: {
          version: adm.version,
          acuity_level: vals.acuity_level,
          reason: vals.reason.trim() || null,
        },
      });
    },
    onSuccess: async (_, variables) => {
      toast.success('Data sesi rawat inap berhasil diperbarui.');
      setEditError(null);
      setEditingAdmission(null);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['hospital-admissions', orgId, branchId] }),
        qc.invalidateQueries({ queryKey: ['admission-detail', orgId, variables.adm.id] }),
      ]);
    },
    onError: (err) => {
      const msg = describeApiError(err, 'Gagal memperbarui sesi rawat inap.');
      setEditError(msg);
      toast.error(msg);
    },
  });

  const deleteMut = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest(`/admissions/${id}`, {
        method: 'DELETE',
        organizationId: orgId,
        branchId,
      });
    },
    onSuccess: async () => {
      toast.success('Sesi rawat inap berhasil dihapus.');
      setDeleteTarget(null);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['hospital-admissions', orgId, branchId] }),
        qc.invalidateQueries({ queryKey: ['hospital-wards', orgId, branchId] }),
      ]);
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal menghapus sesi rawat inap.'));
      setDeleteTarget(null);
    },
  });

  const openCreateDrawer = () => {
    setCreateError(null);
    form.reset({ pet_id: '', acuity_level: 'STABLE', bed_id: '', reason: '' });
    setBedPickerResetKey((k) => k + 1);
    setCreateOpen(true);
  };

  const openEditDrawer = (adm: AdmissionListItem) => {
    setEditError(null);
    editForm.reset({
      acuity_level: (['STABLE', 'GUARDED', 'SERIOUS', 'CRITICAL'].includes(adm.acuity_level)
        ? adm.acuity_level
        : 'STABLE') as 'STABLE' | 'GUARDED' | 'SERIOUS' | 'CRITICAL',
      reason: adm.reason ?? '',
    });
    setEditingAdmission(adm);
  };

  const admissions = admissionsQuery.data?.data ?? [];
  const meta = pagination.resolveMeta(admissionsQuery.data?.meta, admissions.length);

  return (
    <>
      <Panel
        title={`Daftar Pasien Rawat Inap (${meta.totalItems})`}
        description="Kelola pendaftaran pasien rawat inap, pemantauan kondisi harian, dan penempatan tempat tidur."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-44"
              aria-label="Filter status rawat inap"
            >
              <option value="">Semua status</option>
              {Object.entries(ADMISSION_STATUS_META).map(([key, cfg]) => (
                <option key={key} value={key}>
                  {cfg.label}
                </option>
              ))}
            </Select>
            {canManageAdmission && (
              <Button type="button" size="sm" onClick={openCreateDrawer} disabled={!branchId}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Rawat Inap Baru
              </Button>
            )}
          </div>
        }
      >
        {admissionsQuery.isError ? (
          <ErrorState
            error={admissionsQuery.error}
            onRetry={() => void admissionsQuery.refetch()}
          />
        ) : !admissionsQuery.isLoading && admissions.length === 0 ? (
          <EmptyState
            compact
            icon={<BedDouble className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada pasien rawat inap"
            description="Pasien yang sedang menjalani perawatan rawat inap pada cabang ini akan tampil di sini."
            action={
              canManageAdmission ? (
                <Button type="button" size="sm" onClick={openCreateDrawer} disabled={!branchId}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Rawat Inap Baru
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="space-y-3">
            <div className="space-y-2.5">
              {admissions.map((adm) => {
                const st = ADMISSION_STATUS_META[adm.status] ?? {
                  label: adm.status,
                  tone: 'neutral' as const,
                };
                const ac = ACUITY_META[adm.acuity_level] ?? {
                  label: adm.acuity_level,
                  tone: 'neutral' as const,
                };
                const invMeta = adm.invoice_id
                  ? getHospitalInvoiceBadgeMeta(adm.invoice_status)
                  : null;
                return (
                  <div
                    key={adm.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-white p-3.5"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/org/${orgSlug}/hospital/admissions/${adm.id}${branchSuffix}`}
                          className="font-semibold text-forest-700 hover:underline"
                        >
                          {adm.pet_name ?? adm.pet_id}
                        </Link>
                        <Badge tone={st.tone}>{st.label}</Badge>
                        <Badge tone={ac.tone}>Kondisi: {ac.label}</Badge>
                        {adm.invoice_id && invMeta && (
                          canViewInvoiceDrawer ? (
                            <button
                              type="button"
                              onClick={() => setBillingTarget(adm)}
                              className={cn(
                                'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors',
                                invMeta.className,
                              )}
                              title="Lihat ringkasan faktur & cetak A4"
                            >
                              <Receipt className="h-3 w-3 shrink-0" aria-hidden="true" />
                              <span>
                                Faktur #{adm.invoice_number ?? 'INV'} ({invMeta.label})
                              </span>
                            </button>
                          ) : (
                            <span
                              className={cn(
                                'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium',
                                invMeta.className,
                              )}
                            >
                              <Receipt className="h-3 w-3 shrink-0" aria-hidden="true" />
                              <span>
                                Faktur #{adm.invoice_number ?? 'INV'} ({invMeta.label})
                              </span>
                            </span>
                          )
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-ink-soft">
                        Masuk: {formatDateTime(adm.admitted_at)}
                        {adm.active_bed_code
                          ? ` · Tempat Tidur ${adm.active_bed_code} (${adm.active_ward_name ?? ''})`
                          : ' · Belum ditempatkan'}
                      </p>
                      {adm.reason && (
                        <p className="mt-1 line-clamp-1 text-xs text-ink-mute">{adm.reason}</p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Link href={`/org/${orgSlug}/hospital/admissions/${adm.id}${branchSuffix}`}>
                        <Button size="sm" variant="secondary">
                          Buka Rekam Rawat
                        </Button>
                      </Link>
                      {canIssueInvoice && !adm.invoice_id && (
                        <Button
                          type="button"
                          size="sm"
                          variant={
                            ['DISCHARGED', 'TRANSFERRED', 'DECEASED'].includes(adm.status)
                              ? 'primary'
                              : 'secondary'
                          }
                          iconLeft={<Receipt className="h-3.5 w-3.5" aria-hidden="true" />}
                          onClick={() => setBillingTarget(adm)}
                        >
                          Tagih / Faktur
                        </Button>
                      )}
                      {adm.invoice_id && canViewInvoiceDrawer && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          iconLeft={<Receipt className="h-3.5 w-3.5" aria-hidden="true" />}
                          onClick={() => setBillingTarget(adm)}
                        >
                          Faktur
                        </Button>
                      )}
                      {canManageAdmission && (
                        <>
                          {!['DISCHARGED', 'TRANSFERRED', 'DECEASED'].includes(adm.status) && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => openEditDrawer(adm)}
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              Ubah
                            </Button>
                          )}
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="text-danger-600 hover:bg-danger-50 hover:text-danger-700"
                            onClick={() => setDeleteTarget(adm)}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Hapus
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="overflow-hidden rounded-xl border border-line bg-white">
              <TablePagination
                {...meta}
                pageSizeOptions={[10, 25, 50]}
                onPageChange={pagination.setPage}
                onPageSizeChange={pagination.setPageSize}
              />
            </div>
          </div>
        )}
      </Panel>

      {/* Drawer Pendaftaran Rawat Inap Baru */}
      <Drawer
        open={createOpen}
        onClose={() => {
          if (!createMut.isPending) {
            setCreateOpen(false);
            setCreateError(null);
          }
        }}
        title="Pendaftaran Rawat Inap Baru"
        description="Daftarkan pasien hewan ke layanan rawat inap dan pilih tempat tidur yang tersedia."
        size="lg"
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={createMut.isPending}
              onClick={() => {
                setCreateOpen(false);
                setCreateError(null);
              }}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="hospital-admission-drawer-form"
              loading={createMut.isPending}
              disabled={!branchId}
            >
              Daftarkan Rawat Inap
            </Button>
          </>
        }
      >
        <form
          id="hospital-admission-drawer-form"
          noValidate
          className="space-y-4"
          onSubmit={form.handleSubmit((v) => createMut.mutate(v))}
        >
          {createError && <Alert tone="danger">{createError}</Alert>}
          <Field label="Pasien hewan" htmlFor="adm-pet" error={form.errors.pet_id} required>
            <Select
              id="adm-pet"
              value={form.values.pet_id}
              invalid={Boolean(form.errors.pet_id)}
              placeholder="Pilih pasien…"
              {...petCombo.selectProps}
              onChange={(e) => form.setValue('pet_id', e.target.value)}
            />
          </Field>

          <Field
            label="Kondisi pasien"
            htmlFor="adm-acuity"
            error={form.errors.acuity_level}
            required
          >
            <Select
              id="adm-acuity"
              placeholder="Pilih kondisi pasien…"
              value={form.values.acuity_level}
              options={ACUITY_SELECT_OPTIONS}
              onChange={(e) =>
                form.setValue(
                  'acuity_level',
                  e.target.value as 'STABLE' | 'GUARDED' | 'SERIOUS' | 'CRITICAL',
                )
              }
            />
          </Field>

          <SmartBedPicker
            orgSlug={orgSlug}
            branchSuffix={branchSuffix}
            wards={wardsQuery.data ?? []}
            loading={wardsQuery.isLoading}
            isError={wardsQuery.isError}
            selectedBedId={form.values.bed_id ?? ''}
            onSelectBedId={(bedId) => form.setValue('bed_id', bedId)}
            mode="admission-create"
            idPrefix="adm-create-bed"
            resetKey={bedPickerResetKey}
          />

          <Field
            label="Alasan / indikasi rawat inap"
            htmlFor="adm-reason"
            error={form.errors.reason}
            required
          >
            <Textarea
              id="adm-reason"
              placeholder="Tulis alasan / indikasi rawat inap…"
              rows={3}
              value={form.values.reason}
              invalid={Boolean(form.errors.reason)}
              onChange={(e) => form.setValue('reason', e.target.value)}
            />
          </Field>
        </form>
      </Drawer>

      {/* Drawer Ubah Sesi Rawat Inap */}
      <Drawer
        open={Boolean(editingAdmission)}
        onClose={() => {
          if (!updateMut.isPending) {
            setEditingAdmission(null);
            setEditError(null);
          }
        }}
        title={
          editingAdmission
            ? `Ubah Rawat Inap — ${editingAdmission.pet_name ?? editingAdmission.pet_id}`
            : 'Ubah Rawat Inap'
        }
        description="Perbarui tingkat kondisi klinis atau alasan/indikasi rawat inap pasien."
        size="md"
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={updateMut.isPending}
              onClick={() => {
                setEditingAdmission(null);
                setEditError(null);
              }}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="hospital-admission-edit-form"
              loading={updateMut.isPending}
            >
              Simpan Perubahan
            </Button>
          </>
        }
      >
        {editingAdmission && (
          <form
            id="hospital-admission-edit-form"
            noValidate
            className="space-y-4"
            onSubmit={editForm.handleSubmit((vals) =>
              updateMut.mutate({ adm: editingAdmission, vals }),
            )}
          >
            {editError && <Alert tone="danger">{editError}</Alert>}
            <Field
              label="Kondisi pasien"
              htmlFor="edit-adm-acuity"
              error={editForm.errors.acuity_level}
              required
            >
              <Select
                id="edit-adm-acuity"
                placeholder="Pilih kondisi pasien…"
                value={editForm.values.acuity_level}
                options={ACUITY_SELECT_OPTIONS}
                onChange={(e) =>
                  editForm.setValue(
                    'acuity_level',
                    e.target.value as 'STABLE' | 'GUARDED' | 'SERIOUS' | 'CRITICAL',
                  )
                }
              />
            </Field>
            <Field
              label="Alasan / indikasi rawat inap"
              htmlFor="edit-adm-reason"
              error={editForm.errors.reason}
            >
              <Textarea
                id="edit-adm-reason"
                placeholder="Tulis alasan / indikasi rawat inap…"
                rows={4}
                value={editForm.values.reason}
                invalid={Boolean(editForm.errors.reason)}
                onChange={(e) => editForm.setValue('reason', e.target.value)}
              />
            </Field>
          </form>
        )}
      </Drawer>

      {/* ConfirmDialog Hapus Sesi Rawat Inap */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Hapus sesi rawat inap ${deleteTarget?.pet_name ?? ''}?`}
        description="Sesi rawat inap yang belum memiliki log pemantauan tanda vital, serah terima shift, log ICU, rekam medis, tindakan bedah, persetujuan, atau transfusi akan dihapus permanen beserta penempatan tempat tidurnya."
        confirmLabel="Ya, Hapus"
        tone="danger"
        loading={deleteMut.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteMut.mutate(deleteTarget.id);
        }}
      />

      <QuickBillDrawer
        open={Boolean(billingTarget)}
        orgId={orgId}
        branchId={branchId}
        sourceType="ADMISSION"
        sourceId={billingTarget?.id}
        title={
          billingTarget
            ? `Penagihan Rawat Inap — ${billingTarget.pet_name ?? 'Pasien'}`
            : 'Penagihan Rawat Inap'
        }
        canIssueInvoice={canIssueInvoice}
        canRecordPayment={canRecordPayment}
        onClose={() => setBillingTarget(null)}
        onSuccess={async () => {
          const targetId = billingTarget?.id;
          await Promise.all([
            qc.invalidateQueries({ queryKey: ['hospital-admissions', orgId, branchId] }),
            ...(targetId
              ? [qc.invalidateQueries({ queryKey: ['admission-detail', orgId, targetId] })]
              : []),
          ]);
        }}
      />
    </>
  );
}
