'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, Lock, Plus, Printer, Receipt } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { QuickBillDrawer } from '@/components/finance/quick-bill-drawer';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { Alert, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Field, Input, Select } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import type { MyOrganizationSummary } from '@/components/workspace-shell.types';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { formatDateTime, formatEnumLabel } from '@/lib/format';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { printLabResultA4 } from '@/lib/print-document';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';
import {
  LAB_PRIORITY_LABELS,
  LAB_RESULT_CREATE_INITIAL,
  LAB_RESULT_FLAG_OPTIONS,
  LAB_SAMPLE_CREATE_INITIAL,
  LAB_STATUS_LABELS,
} from './laboratory.constants';
import { getLabInvoiceBadgeTone, useLabBillingPermissions } from './laboratory.hooks';
import {
  createLabResultSchema,
  createLabSampleSchema,
  type CreateLabResultValues,
  type CreateLabSampleValues,
} from './laboratory.schemas';
import type { LabOrderItem, LabResultFlag } from './laboratory.types';

export function LabOrderDetailPageContent({
  orgId,
  orgSlug,
  branchId,
  orderId,
  canManage,
  canVerify,
  canIssueInvoice,
  canRecordPayment,
  canReadInvoice,
}: {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  orderId: string;
  canManage: boolean;
  canVerify: boolean;
  canIssueInvoice?: boolean;
  canRecordPayment?: boolean;
  canReadInvoice?: boolean;
}) {
  const queryClient = useQueryClient();
  const [confirmVerify, setConfirmVerify] = useState(false);
  const [showSampleDrawer, setShowSampleDrawer] = useState(false);
  const [showResultDrawer, setShowResultDrawer] = useState(false);
  const [quickBillOpen, setQuickBillOpen] = useState(false);

  const billingPerms = useLabBillingPermissions(orgId, branchId, {
    canIssueInvoice,
    canRecordPayment,
    canReadInvoice,
  });
  const canViewInvoice = billingPerms.canIssueInvoice || billingPerms.canReadInvoice;

  const sampleForm = useZodForm(createLabSampleSchema, LAB_SAMPLE_CREATE_INITIAL);
  const resultForm = useZodForm(createLabResultSchema, LAB_RESULT_CREATE_INITIAL);

  const labOrderQueryKey = ['lab-order', orgId, branchId ?? 'org', orderId] as const;

  const orderQuery = useQuery({
    queryKey: labOrderQueryKey,
    queryFn: async () =>
      (
        await apiRequest<LabOrderItem>(`/laboratory/orders/${orderId}`, {
          organizationId: orgId,
          branchId,
        })
      ).data,
  });

  const branchesQuery = useQuery({
    queryKey: ['branches', orgId, 'print-branding'],
    staleTime: 300_000,
    retry: false,
    queryFn: async () =>
      extractList<{
        id: string;
        name: string;
        address?: string | null;
        phone?: string | null;
      }>((await apiRequest<unknown>('/branches?page=1&page_size=100', { organizationId: orgId })).data),
  });

  const addSampleMutation = useMutation({
    mutationFn: (values: CreateLabSampleValues) =>
      apiRequest(`/laboratory/orders/${orderId}/samples`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: { sample_type: values.sample_type, notes: values.notes || undefined },
      }),
    onSuccess: () => {
      sampleForm.reset(LAB_SAMPLE_CREATE_INITIAL);
      setShowSampleDrawer(false);
      toast.success('Sampel laboratorium berhasil dicatat.');
      void queryClient.invalidateQueries({ queryKey: labOrderQueryKey });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal mencatat sampel.')),
  });

  const addResultMutation = useMutation({
    mutationFn: (values: CreateLabResultValues) =>
      apiRequest(`/laboratory/orders/${orderId}/results`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          parameter_code: values.parameter_code,
          parameter_name: values.parameter_name,
          result_value: values.result_value,
          unit: values.unit || undefined,
          reference_range: values.reference_range || undefined,
          flag: values.flag,
          notes: values.notes || undefined,
        },
      }),
    onSuccess: () => {
      resultForm.reset(LAB_RESULT_CREATE_INITIAL);
      setShowResultDrawer(false);
      toast.success('Parameter hasil laboratorium berhasil ditambahkan.');
      void queryClient.invalidateQueries({ queryKey: labOrderQueryKey });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menyimpan hasil parameter.')),
  });

  const verifyMutation = useMutation({
    mutationFn: () =>
      apiRequest<LabOrderItem>(`/laboratory/orders/${orderId}/verify`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
      }),
    onSuccess: () => {
      setConfirmVerify(false);
      toast.success('Hasil laboratorium terverifikasi dan dikunci secara permanen.');
      void queryClient.invalidateQueries({ queryKey: labOrderQueryKey });
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, branchId ?? null, 'lab-orders'),
      });
    },
    onError: (err) => {
      setConfirmVerify(false);
      toast.error(describeApiError(err, 'Gagal memverifikasi hasil laboratorium.'));
    },
  });

  if (orderQuery.isLoading) return <Skeleton className="h-72 w-full" />;
  if (orderQuery.isError || !orderQuery.data) {
    return <ErrorState error={orderQuery.error} onRetry={() => void orderQuery.refetch()} />;
  }

  const order = orderQuery.data;
  const isLocked = order.status === 'VERIFIED' || order.status === 'CANCELLED';
  const hasInvoice = Boolean(order.invoice_id && order.invoice_number);
  const canCreateBill =
    billingPerms.canIssueInvoice && !hasInvoice && Boolean(branchId) && order.status !== 'CANCELLED';
  const canViewExistingInvoice = hasInvoice && canViewInvoice && Boolean(branchId);

  const handlePrintA4 = () => {
    const priorityLabel =
      LAB_PRIORITY_LABELS[order.priority] ?? formatEnumLabel(order.priority);
    const cachedOrgs = queryClient.getQueryData<MyOrganizationSummary[]>(['me', 'organizations']);
    const activeOrg = cachedOrgs?.find((o) => o.organization_id === orgId);
    const targetBranchId = order.branch_id || branchId;
    const branchDetail = (branchesQuery.data ?? []).find((b) => b.id === targetBranchId);
    const fallbackBranch = activeOrg?.branches.find((b) => b.id === targetBranchId);

    printLabResultA4({
      org_name: order.org_name ?? activeOrg?.name ?? null,
      org_logo_url: order.org_logo_url ?? null,
      branch_name: order.branch_name ?? branchDetail?.name ?? fallbackBranch?.name ?? null,
      branch_address: order.branch_address ?? branchDetail?.address ?? null,
      branch_phone: order.branch_phone ?? branchDetail?.phone ?? null,
      verified_by_name: order.verified_by_name ?? null,
      ordered_by_name: order.ordered_by_name ?? null,
      order_number: order.order_number,
      panel_name: order.panel_name,
      pet_name: order.pet_name,
      status_label: LAB_STATUS_LABELS[order.status] ?? formatEnumLabel(order.status),
      priority_label: priorityLabel,
      created_at: order.created_at,
      verified_at: order.verified_at,
      clinical_notes: order.clinical_notes,
      samples: order.samples.map((s) => ({
        sample_type: s.sample_type,
        barcode: s.sample_code,
        status: s.status,
      })),
      results: order.results.map((r) => ({
        parameter_code: r.parameter_code,
        parameter_name: r.parameter_name,
        result_value: r.result_value,
        unit: r.unit,
        reference_range: r.reference_range,
        flag: r.flag,
      })),
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`/org/${orgSlug}/laboratory`}
          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-ink-soft transition-colors hover:bg-paper-deep hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Kembali ke Daftar Laboratorium</span>
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {(canCreateBill || canViewExistingInvoice) && (
            <Button
              type="button"
              variant={hasInvoice ? 'secondary' : 'primary'}
              size="sm"
              iconLeft={<Receipt className="h-4 w-4" />}
              onClick={() => setQuickBillOpen(true)}
            >
              {hasInvoice ? 'Lihat Faktur' : 'Tagih / Faktur'}
            </Button>
          )}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            iconLeft={<Printer className="h-4 w-4" />}
            onClick={handlePrintA4}
          >
            Cetak Hasil Lab A4
          </Button>
          {canVerify && !isLocked && order.results.length > 0 && (
            <Button
              type="button"
              size="sm"
              iconLeft={<CheckCircle2 className="h-4 w-4" />}
              onClick={() => setConfirmVerify(true)}
            >
              Verifikasi &amp; Kunci Hasil
            </Button>
          )}
        </div>
      </div>

      {isLocked && (
        <Alert tone={order.status === 'CANCELLED' ? 'warn' : 'ok'}>
          <p className="leading-relaxed">
            <Lock className="mr-1.5 inline h-3.5 w-3.5 align-text-bottom" aria-hidden="true" />
            {order.status === 'CANCELLED' ? (
              <>Order laboratorium ini telah dibatalkan dan tidak dapat diubah.</>
            ) : (
              <>
                Hasil laboratorium ini sudah diverifikasi pada{' '}
                <strong>{order.verified_at ? formatDateTime(order.verified_at) : '—'}</strong> dan
                bersifat permanen (tidak dapat diubah).
              </>
            )}
          </p>
        </Alert>
      )}

      <Panel
        title={`${order.order_number} · ${order.panel_name}`}
        description={`Pasien: ${order.pet_name} · Dibuat ${formatDateTime(order.created_at)}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              tone={
                order.priority === 'STAT'
                  ? 'danger'
                  : order.priority === 'URGENT'
                    ? 'warn'
                    : 'neutral'
              }
            >
              {LAB_PRIORITY_LABELS[order.priority] ?? formatEnumLabel(order.priority)}
            </Badge>
            <Badge tone={order.status === 'VERIFIED' ? 'ok' : 'forest'}>
              {LAB_STATUS_LABELS[order.status] ?? formatEnumLabel(order.status)}
            </Badge>
            {hasInvoice &&
              (canViewExistingInvoice ? (
                <button
                  type="button"
                  onClick={() => setQuickBillOpen(true)}
                  className="inline-flex cursor-pointer rounded-full transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-600/40"
                  title="Lihat ringkasan faktur & cetak A4"
                >
                  <Badge
                    tone={getLabInvoiceBadgeTone(order.invoice_status)}
                    className="gap-1 font-mono text-xs"
                  >
                    <Receipt className="h-3 w-3" aria-hidden="true" />
                    Faktur #{order.invoice_number}
                  </Badge>
                </button>
              ) : (
                <Badge
                  tone={getLabInvoiceBadgeTone(order.invoice_status)}
                  className="gap-1 font-mono text-xs"
                >
                  <Receipt className="h-3 w-3" aria-hidden="true" />
                  Faktur #{order.invoice_number}
                </Badge>
              ))}
          </div>
        }
      >
        {order.clinical_notes && (
          <p className="text-sm text-ink-soft">Catatan klinis: {order.clinical_notes}</p>
        )}
      </Panel>

      <div className="space-y-6">
        <Panel
          title={`Sampel Tercatat (${order.samples.length})`}
          actions={
            canManage && !isLocked ? (
              <Button
                type="button"
                size="sm"
                iconLeft={<Plus className="h-3.5 w-3.5" />}
                onClick={() => {
                  sampleForm.reset(LAB_SAMPLE_CREATE_INITIAL);
                  setShowSampleDrawer(true);
                }}
              >
                Catat Sampel
              </Button>
            ) : undefined
          }
        >
          {order.samples.length === 0 ? (
            <p className="text-sm text-ink-mute">Belum ada sampel yang dicatat.</p>
          ) : (
            <ul className="divide-y divide-line text-sm">
              {order.samples.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-2 py-2.5">
                  <div>
                    <p className="font-medium text-ink">
                      <span className="font-mono text-xs text-forest-800">{s.sample_code}</span> ·{' '}
                      {s.sample_type}
                    </p>
                    {s.notes && <p className="text-xs text-ink-mute">{s.notes}</p>}
                  </div>
                  <Badge tone="neutral">{formatEnumLabel(s.status)}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel
          title={`Hasil Parameter Pemeriksaan (${order.results.length})`}
          actions={
            canManage && !isLocked ? (
              <Button
                type="button"
                size="sm"
                iconLeft={<Plus className="h-3.5 w-3.5" />}
                onClick={() => {
                  resultForm.reset(LAB_RESULT_CREATE_INITIAL);
                  setShowResultDrawer(true);
                }}
              >
                Tambah Parameter Hasil
              </Button>
            ) : undefined
          }
        >
          {order.results.length === 0 ? (
            <p className="text-sm text-ink-mute">Belum ada parameter hasil yang diinput.</p>
          ) : (
            <>
              <div className="space-y-2.5 md:hidden">
                {order.results.map((r) => (
                  <div
                    key={r.id}
                    className="space-y-2 rounded-xl border border-line bg-paper/35 p-3.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-ink">{r.parameter_name}</p>
                        <p className="font-mono text-[11px] text-ink-mute">{r.parameter_code}</p>
                      </div>
                      <Badge
                        tone={
                          r.flag === 'CRITICAL'
                            ? 'danger'
                            : r.flag === 'HIGH' || r.flag === 'LOW'
                              ? 'warn'
                              : 'ok'
                        }
                      >
                        {formatEnumLabel(r.flag)}
                      </Badge>
                    </div>
                    <div className="grid grid-cols-2 gap-2 border-t border-line/70 pt-2">
                      <div>
                        <p className="text-[11px] text-ink-mute">Hasil</p>
                        <p className="font-mono font-semibold text-ink">
                          {r.result_value} {r.unit ?? ''}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-ink-mute">Rentang Rujukan</p>
                        <p className="font-mono text-ink-soft">{r.reference_range ?? '—'}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-line text-xs text-ink-mute">
                    <tr>
                      <th className="py-2 pr-3">Parameter</th>
                      <th className="py-2 pr-3">Hasil</th>
                      <th className="py-2 pr-3">Rujukan</th>
                      <th className="py-2">Flag</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {order.results.map((r) => (
                      <tr key={r.id}>
                        <td className="py-2.5 pr-3">
                          <p className="font-medium text-ink">{r.parameter_name}</p>
                          <p className="font-mono text-[11px] text-ink-mute">{r.parameter_code}</p>
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-xs font-semibold text-ink">
                          {r.result_value} {r.unit ?? ''}
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-xs text-ink-mute">
                          {r.reference_range ?? '—'}
                        </td>
                        <td className="py-2.5">
                          <Badge
                            tone={
                              r.flag === 'CRITICAL'
                                ? 'danger'
                                : r.flag === 'HIGH' || r.flag === 'LOW'
                                  ? 'warn'
                                  : 'ok'
                            }
                          >
                            {formatEnumLabel(r.flag)}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </Panel>
      </div>

      {/* Drawer Catat Sampel */}
      <Drawer
        open={showSampleDrawer && !isLocked}
        onClose={() => {
          if (!addSampleMutation.isPending) setShowSampleDrawer(false);
        }}
        title="Catat Sampel Laboratorium"
        description={`Order ${order.order_number} · ${order.pet_name}`}
        size="md"
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={addSampleMutation.isPending}
              onClick={() => setShowSampleDrawer(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="lab-sample-drawer-form"
              loading={addSampleMutation.isPending}
            >
              Simpan Sampel
            </Button>
          </>
        }
      >
        <form
          id="lab-sample-drawer-form"
          noValidate
          onSubmit={sampleForm.handleSubmit((v) => addSampleMutation.mutate(v))}
          className="space-y-4"
        >
          <Field
            label="Jenis sampel"
            htmlFor="smp-type"
            required
            error={sampleForm.errors.sample_type}
          >
            <Input
              id="smp-type"
              placeholder="Contoh: Darah EDTA 2 mL / Urin / Swab"
              invalid={Boolean(sampleForm.errors.sample_type)}
              value={sampleForm.values.sample_type}
              onChange={(e) => sampleForm.setValue('sample_type', e.target.value)}
            />
          </Field>
          <Field label="Catatan pengambilan (opsional)" htmlFor="smp-note">
            <Input
              id="smp-note"
              placeholder="Contoh: Diambil dari vena sefalika, kondisi baik"
              value={sampleForm.values.notes}
              onChange={(e) => sampleForm.setValue('notes', e.target.value)}
            />
          </Field>
        </form>
      </Drawer>

      {/* Drawer Tambah Parameter Hasil */}
      <Drawer
        open={showResultDrawer && !isLocked}
        onClose={() => {
          if (!addResultMutation.isPending) setShowResultDrawer(false);
        }}
        title="Tambah Parameter Hasil Pemeriksaan"
        description={`Order ${order.order_number} · ${order.panel_name}`}
        size="lg"
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={addResultMutation.isPending}
              onClick={() => setShowResultDrawer(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="lab-result-drawer-form"
              loading={addResultMutation.isPending}
            >
              Simpan Parameter Hasil
            </Button>
          </>
        }
      >
        <form
          id="lab-result-drawer-form"
          noValidate
          onSubmit={resultForm.handleSubmit((v) => addResultMutation.mutate(v))}
          className="space-y-4"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Kode parameter"
              htmlFor="res-code"
              required
              error={resultForm.errors.parameter_code}
            >
              <Input
                id="res-code"
                placeholder="Contoh: WBC"
                invalid={Boolean(resultForm.errors.parameter_code)}
                value={resultForm.values.parameter_code}
                onChange={(e) => resultForm.setValue('parameter_code', e.target.value)}
              />
            </Field>
            <Field
              label="Nama parameter"
              htmlFor="res-name"
              required
              error={resultForm.errors.parameter_name}
            >
              <Input
                id="res-name"
                placeholder="Contoh: Leukosit (Sel Darah Putih)"
                invalid={Boolean(resultForm.errors.parameter_name)}
                value={resultForm.values.parameter_name}
                onChange={(e) => resultForm.setValue('parameter_name', e.target.value)}
              />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field
              label="Nilai hasil"
              htmlFor="res-val"
              required
              error={resultForm.errors.result_value}
            >
              <Input
                id="res-val"
                placeholder="Contoh: 12.4"
                invalid={Boolean(resultForm.errors.result_value)}
                value={resultForm.values.result_value}
                onChange={(e) => resultForm.setValue('result_value', e.target.value)}
              />
            </Field>
            <Field label="Satuan" htmlFor="res-unit">
              <Input
                id="res-unit"
                placeholder="Contoh: 10^9/L"
                value={resultForm.values.unit}
                onChange={(e) => resultForm.setValue('unit', e.target.value)}
              />
            </Field>
            <Field label="Rentang rujukan" htmlFor="res-ref">
              <Input
                id="res-ref"
                placeholder="Contoh: 5.5 - 19.5"
                value={resultForm.values.reference_range}
                onChange={(e) => resultForm.setValue('reference_range', e.target.value)}
              />
            </Field>
          </div>
          <Field label="Penanda klinis (Flag)" htmlFor="res-flag">
            <Select
              id="res-flag"
              placeholder="Pilih flag hasil…"
              value={resultForm.values.flag}
              options={LAB_RESULT_FLAG_OPTIONS}
              onChange={(e) => resultForm.setValue('flag', e.target.value as LabResultFlag)}
            />
          </Field>
        </form>
      </Drawer>

      <ConfirmDialog
        open={confirmVerify}
        title="Verifikasi dan kunci hasil laboratorium?"
        description="Setelah diverifikasi oleh dokter/tenaga berwenang, hasil laboratorium akan bersifat permanen dan tidak dapat diubah lagi."
        confirmLabel="Ya, verifikasi & kunci"
        loading={verifyMutation.isPending}
        onCancel={() => setConfirmVerify(false)}
        onConfirm={() => verifyMutation.mutate()}
      />

      <QuickBillDrawer
        open={quickBillOpen}
        orgId={orgId}
        branchId={branchId}
        sourceType="LAB_ORDER"
        sourceId={order.id}
        title={
          hasInvoice
            ? `Faktur Lab ${order.order_number} — ${order.pet_name}`
            : `Tagih Order Lab ${order.order_number} — ${order.pet_name}`
        }
        canIssueInvoice={billingPerms.canIssueInvoice}
        canRecordPayment={billingPerms.canRecordPayment}
        onClose={() => setQuickBillOpen(false)}
        onSuccess={async () => {
          await queryClient.invalidateQueries({ queryKey: ['lab-order', orgId] });
          await queryClient.invalidateQueries({
            queryKey: tenantQueryKey(orgId, branchId ?? null, 'lab-orders'),
          });
        }}
      />
    </div>
  );
}
