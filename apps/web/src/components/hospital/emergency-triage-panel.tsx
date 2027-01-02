'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, BedDouble, Pencil, Plus, Receipt, Trash2 } from 'lucide-react';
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
  EMERGENCY_ACUITY_OPTIONS,
  EMERGENCY_STATUS_META,
  EMERGENCY_STATUS_OPTIONS,
} from './hospital.constants';
import { createEmergencySchema, updateEmergencySchema } from './hospital.schemas';
import type { EmergencyCaseItem } from './hospital.types';

function getEmergencyDeleteBlockReason(ec: EmergencyCaseItem): string | null {
  if (ec.invoice_id && ec.invoice_status !== 'VOIDED') {
    return `Kasus IGD ini terhubung dengan faktur aktif${ec.invoice_number ? ` (#${ec.invoice_number})` : ''}. Batalkan (void) faktur terlebih dahulu sebelum menghapus.`;
  }
  return null;
}

export function EmergencyTriagePanel({
  orgId,
  branchId,
  canManage,
  canIssueInvoice: canIssueInvoiceProp,
  canRecordPayment: canRecordPaymentProp,
  canReadInvoice: canReadInvoiceProp,
}: {
  orgId: string;
  orgSlug?: string;
  branchId: string | undefined;
  canManage: boolean;
  canIssueInvoice?: boolean;
  canRecordPayment?: boolean;
  canReadInvoice?: boolean;
}) {
  const qc = useQueryClient();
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

  const [createOpen, setCreateOpen] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [editingCase, setEditingCase] = useState<EmergencyCaseItem | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EmergencyCaseItem | null>(null);
  const [billingTarget, setBillingTarget] = useState<EmergencyCaseItem | null>(null);
  const pagination = useServerPagination(10);

  const petCombo = usePetCombobox(orgId, { enabled: createOpen });

  const form = useZodForm(createEmergencySchema, {
    pet_id: '',
    chief_complaint: '',
    acuity_level: 'SERIOUS',
  });

  const editForm = useZodForm(updateEmergencySchema, {
    chief_complaint: '',
    acuity_level: 'SERIOUS',
    status: 'ACTIVE',
  });

  const casesQuery = useQuery({
    queryKey: ['emergency-cases', orgId, branchId, pagination.page, pagination.pageSize],
    enabled: Boolean(branchId),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      return apiRequest<EmergencyCaseItem[]>(`/emergency-cases?${qs.toString()}`, {
        organizationId: orgId,
        branchId,
      });
    },
  });

  const createMut = useMutation({
    mutationFn: async (vals: typeof form.values) => {
      setCreateError(null);
      await apiRequest('/emergency-cases', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          pet_id: vals.pet_id,
          chief_complaint: vals.chief_complaint.trim(),
          acuity_level: vals.acuity_level,
        },
      });
    },
    onSuccess: async () => {
      toast.success('Kasus gawat darurat berhasil diregistrasi.');
      setCreateError(null);
      form.reset({ pet_id: '', chief_complaint: '', acuity_level: 'SERIOUS' });
      setCreateOpen(false);
      await qc.invalidateQueries({ queryKey: ['emergency-cases', orgId, branchId] });
    },
    onError: (err) => {
      const msg = describeApiError(err, 'Gagal mencatat kasus IGD.');
      setCreateError(msg);
      toast.error(msg);
    },
  });

  const updateMut = useMutation({
    mutationFn: async ({ id, vals }: { id: string; vals: typeof editForm.values }) => {
      setEditError(null);
      await apiRequest(`/emergency-cases/${id}`, {
        method: 'PATCH',
        organizationId: orgId,
        branchId,
        body: {
          chief_complaint: vals.chief_complaint.trim(),
          acuity_level: vals.acuity_level,
          status: vals.status,
        },
      });
    },
    onSuccess: async () => {
      toast.success('Data kasus gawat darurat berhasil diperbarui.');
      setEditError(null);
      setEditingCase(null);
      await qc.invalidateQueries({ queryKey: ['emergency-cases', orgId, branchId] });
    },
    onError: (err) => {
      const msg = describeApiError(err, 'Gagal memperbarui kasus IGD.');
      setEditError(msg);
      toast.error(msg);
    },
  });

  const deleteMut = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest(`/emergency-cases/${id}`, {
        method: 'DELETE',
        organizationId: orgId,
        branchId,
      });
    },
    onSuccess: async () => {
      toast.success('Kasus gawat darurat berhasil dihapus.');
      setDeleteTarget(null);
      await qc.invalidateQueries({ queryKey: ['emergency-cases', orgId, branchId] });
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal menghapus kasus IGD.'));
      setDeleteTarget(null);
    },
  });

  const openCreateDrawer = () => {
    setCreateError(null);
    form.reset({ pet_id: '', chief_complaint: '', acuity_level: 'SERIOUS' });
    setCreateOpen(true);
  };

  const openEditDrawer = (ec: EmergencyCaseItem) => {
    setEditError(null);
    editForm.reset({
      chief_complaint: ec.chief_complaint,
      acuity_level: (['STABLE', 'GUARDED', 'SERIOUS', 'CRITICAL'].includes(ec.acuity_level)
        ? ec.acuity_level
        : 'SERIOUS') as 'STABLE' | 'GUARDED' | 'SERIOUS' | 'CRITICAL',
      status: (['ACTIVE', 'STABILIZED', 'ADMITTED', 'DISCHARGED', 'DECEASED'].includes(ec.status)
        ? ec.status
        : 'ACTIVE') as 'ACTIVE' | 'STABILIZED' | 'ADMITTED' | 'DISCHARGED' | 'DECEASED',
    });
    setEditingCase(ec);
  };

  const cases = casesQuery.data?.data ?? [];
  const meta = pagination.resolveMeta(casesQuery.data?.meta, cases.length);

  return (
    <>
      <Panel
        title={`Kasus Gawat Darurat & Triase (${meta.totalItems})`}
        description="Pencatatan cepat pasien darurat dan riwayat penilaian prioritas."
        actions={
          canManage ? (
            <Button type="button" size="sm" onClick={openCreateDrawer} disabled={!branchId}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Registrasi IGD
            </Button>
          ) : undefined
        }
      >
        {casesQuery.isError ? (
          <ErrorState error={casesQuery.error} onRetry={() => void casesQuery.refetch()} />
        ) : !casesQuery.isLoading && cases.length === 0 ? (
          <EmptyState
            compact
            icon={<BedDouble className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada kasus gawat darurat"
            description="Kasus IGD yang masuk pada cabang ini akan tampil di sini."
            action={
              canManage ? (
                <Button type="button" size="sm" onClick={openCreateDrawer} disabled={!branchId}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Registrasi IGD
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="space-y-3">
            {cases.map((ec) => {
              const ac = ACUITY_META[ec.acuity_level] ?? {
                label: ec.acuity_level,
                tone: 'neutral' as const,
              };
              const st = EMERGENCY_STATUS_META[ec.status] ?? {
                label: ec.status,
                tone: 'neutral' as const,
              };
              const invMeta = ec.invoice_id
                ? getHospitalInvoiceBadgeMeta(ec.invoice_status)
                : null;
              const showBillAction = canIssueInvoice && !ec.invoice_id;
              const showViewInvoiceAction = Boolean(ec.invoice_id && canViewInvoiceDrawer);
              const deleteBlockReason = getEmergencyDeleteBlockReason(ec);
              return (
                <div key={ec.id} className="rounded-xl border border-line bg-white p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <AlertTriangle className="h-4 w-4 text-clay-600" aria-hidden="true" />
                        <span className="font-semibold text-ink">{ec.pet_name ?? ec.pet_id}</span>
                        <Badge tone={ac.tone}>{ac.label}</Badge>
                        <Badge tone={st.tone}>{st.label}</Badge>
                        {ec.invoice_id && invMeta && (
                          canViewInvoiceDrawer ? (
                            <button
                              type="button"
                              onClick={() => setBillingTarget(ec)}
                              className={cn(
                                'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors',
                                invMeta.className,
                              )}
                              title="Lihat ringkasan faktur & cetak A4"
                            >
                              <Receipt className="h-3 w-3 shrink-0" aria-hidden="true" />
                              <span>
                                Faktur #{ec.invoice_number ?? 'INV'} ({invMeta.label})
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
                                Faktur #{ec.invoice_number ?? 'INV'} ({invMeta.label})
                              </span>
                            </span>
                          )
                        )}
                      </div>
                      <p className="mt-1.5 text-sm text-ink">{ec.chief_complaint}</p>
                      <p className="mt-1 font-mono text-xs text-ink-soft">
                        Tiba: {formatDateTime(ec.arrival_at)}
                      </p>
                    </div>
                    {(canManage || showBillAction || showViewInvoiceAction) && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {showBillAction && (
                          <Button
                            type="button"
                            size="sm"
                            variant={
                              ec.status === 'DISCHARGED' || ec.status === 'STABILIZED'
                                ? 'primary'
                                : 'secondary'
                            }
                            iconLeft={<Receipt className="h-3.5 w-3.5" aria-hidden="true" />}
                            onClick={() => setBillingTarget(ec)}
                          >
                            Tagih / Bayar
                          </Button>
                        )}
                        {showViewInvoiceAction && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            iconLeft={<Receipt className="h-3.5 w-3.5" aria-hidden="true" />}
                            onClick={() => setBillingTarget(ec)}
                          >
                            Faktur
                          </Button>
                        )}
                        {canManage && (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              onClick={() => openEditDrawer(ec)}
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              Ubah
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={Boolean(deleteBlockReason)}
                              title={deleteBlockReason ?? undefined}
                              className="text-danger-600 hover:bg-danger-50 hover:text-danger-700"
                              onClick={() => setDeleteTarget(ec)}
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Hapus
                            </Button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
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

      <Drawer
        open={createOpen}
        onClose={() => {
          if (!createMut.isPending) {
            setCreateOpen(false);
            setCreateError(null);
          }
        }}
        title="Registrasi Kasus Gawat Darurat (IGD)"
        description="Rekam keluhan darurat pasien hewan untuk prioritas penanganan cepat."
        size="md"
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
              form="hospital-igd-drawer-form"
              loading={createMut.isPending}
              disabled={!branchId}
            >
              Simpan Kasus IGD
            </Button>
          </>
        }
      >
        <form
          id="hospital-igd-drawer-form"
          noValidate
          className="space-y-4"
          onSubmit={form.handleSubmit((v) => createMut.mutate(v))}
        >
          {createError && <Alert tone="danger">{createError}</Alert>}
          <Field label="Pasien hewan" htmlFor="igd-pet" error={form.errors.pet_id} required>
            <Select
              id="igd-pet"
              value={form.values.pet_id}
              invalid={Boolean(form.errors.pet_id)}
              placeholder="Pilih pasien…"
              {...petCombo.selectProps}
              onChange={(e) => form.setValue('pet_id', e.target.value)}
            />
          </Field>
          <Field
            label="Tingkat prioritas triase"
            htmlFor="igd-acuity"
            error={form.errors.acuity_level}
            required
          >
            <Select
              id="igd-acuity"
              placeholder="Pilih tingkat prioritas triase…"
              value={form.values.acuity_level}
              options={EMERGENCY_ACUITY_OPTIONS}
              onChange={(e) =>
                form.setValue(
                  'acuity_level',
                  e.target.value as 'STABLE' | 'GUARDED' | 'SERIOUS' | 'CRITICAL',
                )
              }
            />
          </Field>
          <Field
            label="Keluhan darurat"
            htmlFor="igd-complaint"
            error={form.errors.chief_complaint}
            required
          >
            <Textarea
              id="igd-complaint"
              placeholder="Tulis keluhan darurat…"
              rows={3}
              value={form.values.chief_complaint}
              invalid={Boolean(form.errors.chief_complaint)}
              onChange={(e) => form.setValue('chief_complaint', e.target.value)}
            />
          </Field>
        </form>
      </Drawer>

      {/* Drawer Ubah Kasus IGD */}
      <Drawer
        open={Boolean(editingCase)}
        onClose={() => {
          if (!updateMut.isPending) {
            setEditingCase(null);
            setEditError(null);
          }
        }}
        title={
          editingCase
            ? `Ubah Kasus IGD — ${editingCase.pet_name ?? editingCase.pet_id}`
            : 'Ubah Kasus IGD'
        }
        description="Perbarui status penanganan, tingkat prioritas triase, atau keluhan darurat pasien."
        size="md"
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={updateMut.isPending}
              onClick={() => {
                setEditingCase(null);
                setEditError(null);
              }}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="hospital-igd-edit-form"
              loading={updateMut.isPending}
            >
              Simpan Perubahan
            </Button>
          </>
        }
      >
        {editingCase && (
          <form
            id="hospital-igd-edit-form"
            noValidate
            className="space-y-4"
            onSubmit={editForm.handleSubmit((vals) =>
              updateMut.mutate({ id: editingCase.id, vals }),
            )}
          >
            {editError && <Alert tone="danger">{editError}</Alert>}
            <Field label="Status kasus IGD" htmlFor="edit-igd-status" error={editForm.errors.status} required>
              <Select
                id="edit-igd-status"
                placeholder="Pilih status kasus…"
                value={editForm.values.status}
                options={EMERGENCY_STATUS_OPTIONS}
                onChange={(e) =>
                  editForm.setValue(
                    'status',
                    e.target.value as
                      | 'ACTIVE'
                      | 'STABILIZED'
                      | 'ADMITTED'
                      | 'DISCHARGED'
                      | 'DECEASED',
                  )
                }
              />
            </Field>
            <Field
              label="Tingkat prioritas triase"
              htmlFor="edit-igd-acuity"
              error={editForm.errors.acuity_level}
              required
            >
              <Select
                id="edit-igd-acuity"
                placeholder="Pilih tingkat prioritas triase…"
                value={editForm.values.acuity_level}
                options={EMERGENCY_ACUITY_OPTIONS}
                onChange={(e) =>
                  editForm.setValue(
                    'acuity_level',
                    e.target.value as 'STABLE' | 'GUARDED' | 'SERIOUS' | 'CRITICAL',
                  )
                }
              />
            </Field>
            <Field
              label="Keluhan darurat"
              htmlFor="edit-igd-complaint"
              error={editForm.errors.chief_complaint}
              required
            >
              <Textarea
                id="edit-igd-complaint"
                placeholder="Tulis keluhan darurat…"
                rows={4}
                value={editForm.values.chief_complaint}
                invalid={Boolean(editForm.errors.chief_complaint)}
                onChange={(e) => editForm.setValue('chief_complaint', e.target.value)}
              />
            </Field>
          </form>
        )}
      </Drawer>

      {/* ConfirmDialog Hapus Kasus IGD */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Hapus kasus IGD ${deleteTarget?.pet_name ?? ''}?`}
        description="Kasus gawat darurat beserta catatan triase terkait akan dihapus permanen dari daftar IGD cabang ini."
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
        sourceType="EMERGENCY"
        sourceId={billingTarget?.id}
        title={
          billingTarget
            ? `Penagihan IGD / Darurat — ${billingTarget.pet_name ?? 'Pasien'}`
            : 'Penagihan IGD / Darurat'
        }
        canIssueInvoice={canIssueInvoice}
        canRecordPayment={canRecordPayment}
        onClose={() => setBillingTarget(null)}
        onSuccess={async () => {
          await qc.invalidateQueries({ queryKey: ['emergency-cases', orgId, branchId] });
        }}
      />
    </>
  );
}
