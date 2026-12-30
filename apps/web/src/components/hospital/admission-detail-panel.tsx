'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRightLeft,
  BedDouble,
  CheckCircle2,
  Plus,
  Printer,
  Receipt,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import type { ObservationTypeRow } from '@/components/catalogs/catalogs.types';
import { QuickBillDrawer } from '@/components/finance/quick-bill-drawer';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Alert, EmptyState, ErrorState } from '@/components/ui/feedback';
import {
  CheckboxField,
  CodeInput,
  DecimalUnitInput,
  Field,
  Input,
  Select,
  Textarea,
} from '@/components/ui/field';
import { Panel } from '@/components/ui/panel';
import type { MyOrganizationSummary } from '@/components/workspace-shell.types';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { extractList } from '@/lib/extract-list';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { printAdmissionSummaryA4 } from '@/lib/print-document';
import { toast } from '@/stores/toast.store';
import {
  getHospitalInvoiceBadgeMeta,
  useHospitalBillingPermissions,
} from './hospital-billing.utils';
import {
  ACUITY_META,
  ADMISSION_STATUS_META,
  DISCHARGE_OUTCOME_OPTIONS,
} from './hospital.constants';
import { createMonitoringSchema } from './hospital.schemas';
import type {
  AdmissionDetailItem,
  AdmissionDetailPanelProps,
  HospitalWardItem,
} from './hospital.types';
import { SmartBedPicker } from './smart-bed-picker';

export function AdmissionDetailPanel({
  orgId,
  orgSlug,
  branchId,
  admissionId,
  canRecordCare,
  canManageAdmission,
  canIssueInvoice: canIssueInvoiceProp,
  canRecordPayment: canRecordPaymentProp,
  canReadInvoice: canReadInvoiceProp,
}: AdmissionDetailPanelProps) {
  const params = useParams<{ orgSlug?: string }>();
  const searchParams = useSearchParams();
  const resolvedOrgSlug = orgSlug ?? params.orgSlug ?? '';
  const branchCode = searchParams.get('branch');
  const branchSuffix = branchCode ? `?branch=${encodeURIComponent(branchCode)}` : '';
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

  const [monitoringDrawerOpen, setMonitoringDrawerOpen] = useState(false);
  const [selectedObsTypeId, setSelectedObsTypeId] = useState('');
  const [monitoringError, setMonitoringError] = useState<string | null>(null);
  const [dischargeDrawerOpen, setDischargeDrawerOpen] = useState(false);
  const [dischargeError, setDischargeError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<'DISCHARGED' | 'TRANSFERRED' | 'DECEASED'>('DISCHARGED');
  const [openBillingAfterDischarge, setOpenBillingAfterDischarge] = useState(true);
  const [billingDrawerOpen, setBillingDrawerOpen] = useState(false);

  const [bedDrawerOpen, setBedDrawerOpen] = useState(false);
  const [bedResetKey, setBedResetKey] = useState(0);
  const [selectedBedId, setSelectedBedId] = useState('');
  const [transferReason, setTransferReason] = useState('');
  const [bedAssignError, setBedAssignError] = useState<string | null>(null);

  const detailQuery = useQuery({
    queryKey: ['admission-detail', orgId, admissionId],
    queryFn: async () =>
      (
        await apiRequest<AdmissionDetailItem>(`/admissions/${admissionId}`, {
          organizationId: orgId,
          branchId,
        })
      ).data,
  });

  const wardsQuery = useQuery({
    queryKey: ['hospital-wards', orgId, branchId],
    enabled: Boolean(branchId) && bedDrawerOpen,
    queryFn: async () =>
      (await apiRequest<HospitalWardItem[]>('/wards', { organizationId: orgId, branchId })).data,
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

  const obsTypesQuery = useQuery({
    queryKey: ['catalogs', 'observation-types', orgId],
    enabled: monitoringDrawerOpen,
    staleTime: 60_000,
    retry: false,
    queryFn: async () =>
      extractList<ObservationTypeRow>(
        (
          await apiRequest<unknown>('/catalogs/observation-types?page=1&page_size=100', {
            organizationId: orgId,
          })
        ).data,
      ),
  });

  const activeObsTypes = useMemo(
    () => (obsTypesQuery.data ?? []).filter((t) => t.is_active !== false),
    [obsTypesQuery.data],
  );

  const obsTypeOptions = useMemo(
    () => [
      { value: '', label: 'Input parameter manual / kustom' },
      ...activeObsTypes.map((item) => ({
        value: item.id,
        label: `${item.code} — ${item.display_name}${item.default_unit ? ` (${item.default_unit})` : ''}`,
      })),
    ],
    [activeObsTypes],
  );

  const monForm = useZodForm(createMonitoringSchema, {
    observation_code: '',
    numeric_value: '',
    unit: '',
    text_value: '',
  });

  const monMut = useMutation({
    mutationFn: async (vals: typeof monForm.values) => {
      setMonitoringError(null);
      await apiRequest(`/admissions/${admissionId}/monitorings`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          observation_code: vals.observation_code.trim(),
          numeric_value: vals.numeric_value?.trim() || undefined,
          unit: vals.unit?.trim() || undefined,
          text_value: vals.text_value?.trim() || undefined,
        },
      });
    },
    onSuccess: async () => {
      toast.success('Pemantauan tanda vital berhasil dicatat.');
      setMonitoringError(null);
      setSelectedObsTypeId('');
      monForm.reset({ observation_code: '', numeric_value: '', unit: '', text_value: '' });
      setMonitoringDrawerOpen(false);
      await qc.invalidateQueries({ queryKey: ['admission-detail', orgId, admissionId] });
    },
    onError: (err) => {
      const msg = describeApiError(err, 'Gagal mencatat pemantauan tanda vital.');
      setMonitoringError(msg);
      toast.error(msg);
    },
  });

  const assignBedMut = useMutation({
    mutationFn: async () => {
      setBedAssignError(null);
      if (!selectedBedId) {
        throw new Error('Pilih tempat tidur yang tersedia terlebih dahulu.');
      }
      await apiRequest(`/admissions/${admissionId}/bed-assignments`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          bed_id: selectedBedId,
          transfer_reason: transferReason.trim() || undefined,
        },
      });
    },
    onSuccess: async () => {
      toast.success('Penempatan tempat tidur pasien berhasil diperbarui.');
      setBedAssignError(null);
      setSelectedBedId('');
      setTransferReason('');
      setBedDrawerOpen(false);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['admission-detail', orgId, admissionId] }),
        qc.invalidateQueries({ queryKey: ['hospital-admissions', orgId, branchId] }),
        qc.invalidateQueries({ queryKey: ['hospital-wards', orgId, branchId] }),
      ]);
    },
    onError: (err) => {
      const msg = describeApiError(err, 'Gagal memperbarui penempatan tempat tidur.');
      setBedAssignError(msg);
      toast.error(msg);
    },
  });

  const dischargeMut = useMutation({
    mutationFn: async ({
      version,
    }: {
      version: number;
      shouldOpenBilling: boolean;
    }) => {
      setDischargeError(null);
      await apiRequest(`/admissions/${admissionId}/discharge`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: { version, outcome_status: outcome },
      });
    },
    onSuccess: async (_, variables) => {
      toast.success('Status rawat inap pasien telah diselesaikan.');
      setDischargeError(null);
      setDischargeDrawerOpen(false);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['admission-detail', orgId, admissionId] }),
        qc.invalidateQueries({ queryKey: ['hospital-admissions', orgId, branchId] }),
        qc.invalidateQueries({ queryKey: ['hospital-wards', orgId, branchId] }),
      ]);
      if (variables.shouldOpenBilling) {
        setBillingDrawerOpen(true);
      }
    },
    onError: (err) => {
      const msg = describeApiError(err, 'Gagal menyelesaikan rawat inap.');
      setDischargeError(msg);
      toast.error(msg);
    },
  });

  const openBedAssignDrawer = () => {
    setBedAssignError(null);
    setSelectedBedId('');
    setTransferReason('');
    setBedResetKey((k) => k + 1);
    setBedDrawerOpen(true);
  };

  if (detailQuery.isLoading) {
    return <p className="text-sm text-ink-soft">Memuat rekam rawat inap…</p>;
  }
  if (detailQuery.isError || !detailQuery.data) {
    return <ErrorState error={detailQuery.error} onRetry={() => void detailQuery.refetch()} />;
  }

  const adm = detailQuery.data;
  const st = ADMISSION_STATUS_META[adm.status] ?? { label: adm.status, tone: 'neutral' as const };
  const ac = ACUITY_META[adm.acuity_level] ?? {
    label: adm.acuity_level,
    tone: 'neutral' as const,
  };
  const isTerminal = ['DISCHARGED', 'TRANSFERRED', 'DECEASED'].includes(adm.status);
  const invMeta = adm.invoice_id ? getHospitalInvoiceBadgeMeta(adm.invoice_status) : null;

  const handlePrintA4 = () => {
    const cachedOrgs = qc.getQueryData<MyOrganizationSummary[]>(['me', 'organizations']);
    const activeOrg = cachedOrgs?.find((o) => o.organization_id === orgId);
    const targetBranchId = adm.branch_id || branchId;
    const branchDetail = (branchesQuery.data ?? []).find((b) => b.id === targetBranchId);
    const fallbackBranch = activeOrg?.branches.find((b) => b.id === targetBranchId);

    const attendingDoctorName =
      adm.attending_doctor_name ??
      adm.doctor_rounds.find((r) => Boolean(r.author_name))?.author_name ??
      null;
    const nurseName =
      adm.nurse_name ??
      adm.nursing_notes.find((n) => Boolean(n.author_name))?.author_name ??
      null;

    printAdmissionSummaryA4({
      org_name: adm.org_name ?? activeOrg?.name ?? null,
      org_logo_url: adm.org_logo_url ?? null,
      branch_name: adm.branch_name ?? branchDetail?.name ?? fallbackBranch?.name ?? null,
      branch_address: adm.branch_address ?? branchDetail?.address ?? null,
      branch_phone: adm.branch_phone ?? branchDetail?.phone ?? null,
      attending_doctor_name: attendingDoctorName,
      nurse_name: nurseName,
      id: adm.id,
      pet_name: adm.pet_name ?? adm.pet_id,
      status_label: st.label,
      acuity_label: ac.label,
      admitted_at: adm.admitted_at,
      reason: adm.reason ?? 'Perawatan rawat inap',
      monitorings: adm.monitorings.map((m) => {
        const code = m.observation_code.toUpperCase();
        const val = m.numeric_value ?? m.text_value ?? null;
        const numVal = m.numeric_value ? Number(m.numeric_value) : null;
        const isTemp = code.includes('TEMP') || code.includes('SUHU');
        const isHr = code === 'HR' || code.includes('NADI') || code.includes('HEART');
        const isRr = code === 'RR' || code.includes('NAPAS') || code.includes('RESP');
        return {
          recorded_at: m.observed_at,
          temperature_c: isTemp ? val : null,
          heart_rate_bpm: isHr && numVal !== null && !Number.isNaN(numVal) ? numVal : null,
          respiratory_rate_rpm: isRr && numVal !== null && !Number.isNaN(numVal) ? numVal : null,
          notes:
            !isTemp && !isHr && !isRr
              ? `${m.observation_code}: ${val ?? '—'} ${m.unit ?? ''}`.trim()
              : (m.text_value ?? null),
        };
      }),
      bed_assignments: adm.bed_assignments.map((b) => ({
        bed_label: b.ward_name
          ? `${b.bed_code ?? b.bed_id} (${b.ward_name})`
          : (b.bed_code ?? b.bed_id),
        assigned_at: b.assigned_at,
        released_at: b.released_at,
      })),
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`/org/${resolvedOrgSlug}/hospital/admissions${branchSuffix}`}
          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-ink-soft transition-colors hover:bg-paper-deep hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Kembali ke Pasien Rawat Inap</span>
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            iconLeft={<Printer className="h-4 w-4" />}
            onClick={handlePrintA4}
          >
            Cetak Ringkasan A4
          </Button>
          {canIssueInvoice && !adm.invoice_id && (
            <Button
              type="button"
              variant={isTerminal ? 'primary' : 'secondary'}
              size="sm"
              iconLeft={<Receipt className="h-4 w-4" />}
              onClick={() => setBillingDrawerOpen(true)}
            >
              Tagih / Faktur
            </Button>
          )}
          {adm.invoice_id && canViewInvoiceDrawer && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              iconLeft={<Receipt className="h-4 w-4" />}
              onClick={() => setBillingDrawerOpen(true)}
            >
              Lihat Faktur
            </Button>
          )}
          {canManageAdmission && !isTerminal && (
            <>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                iconLeft={<ArrowRightLeft className="h-4 w-4" />}
                onClick={openBedAssignDrawer}
              >
                {adm.active_bed_code ? 'Pindah Tempat Tidur' : 'Tempatkan Tempat Tidur'}
              </Button>
              <Button
                type="button"
                size="sm"
                iconLeft={<CheckCircle2 className="h-4 w-4" />}
                onClick={() => {
                  setDischargeError(null);
                  setOpenBillingAfterDischarge(true);
                  setDischargeDrawerOpen(true);
                }}
              >
                Pulangkan Pasien
              </Button>
            </>
          )}
        </div>
      </div>

      {isTerminal && !adm.invoice_id && canIssueInvoice && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-600/30 bg-emerald-50/75 p-4">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <Receipt className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-emerald-950">
                Pasien Sudah Dipulangkan — Faktur Rawat Inap Belum Diterbitkan
              </p>
              <p className="text-xs text-emerald-900/80">
                Terbitkan faktur otomatis dari lama rawat × tarif tempat tidur harian beserta obat
                rawat inap yang telah diberikan.
              </p>
            </div>
          </div>
          <Button
            type="button"
            size="sm"
            className="bg-emerald-600 text-white hover:bg-emerald-700 active:bg-emerald-800"
            iconLeft={<Receipt className="h-4 w-4" aria-hidden="true" />}
            onClick={() => setBillingDrawerOpen(true)}
          >
            Tagih / Faktur Sekarang
          </Button>
        </div>
      )}

      <Panel
        title={`Pasien: ${adm.pet_name ?? adm.pet_id}`}
        description={adm.reason ?? 'Catatan perawatan rawat inap'}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={st.tone}>{st.label}</Badge>
            <Badge tone={ac.tone}>Kondisi: {ac.label}</Badge>
            {adm.invoice_id && invMeta && (
              canViewInvoiceDrawer ? (
                <button
                  type="button"
                  onClick={() => setBillingDrawerOpen(true)}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors',
                    invMeta.className,
                  )}
                  title="Lihat ringkasan faktur & cetak A4"
                >
                  <Receipt className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    Faktur #{adm.invoice_number ?? 'INV'} ({invMeta.label})
                  </span>
                </button>
              ) : (
                <span
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium',
                    invMeta.className,
                  )}
                >
                  <Receipt className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    Faktur #{adm.invoice_number ?? 'INV'} ({invMeta.label})
                  </span>
                </span>
              )
            )}
          </div>
        }
      >
        <div className="grid gap-3 text-sm text-ink-soft sm:grid-cols-3">
          <div>
            <span className="text-xs text-ink-mute">Tanggal Masuk</span>
            <p className="font-medium text-ink">{new Date(adm.admitted_at).toLocaleString('id-ID')}</p>
          </div>
          <div>
            <span className="text-xs text-ink-mute">Tempat Tidur Aktif</span>
            <p className="font-mono font-medium text-ink">
              {adm.active_bed_code
                ? `${adm.active_bed_code}${adm.active_ward_name ? ` (${adm.active_ward_name})` : ''}`
                : 'Belum ditempatkan'}
            </p>
          </div>
          <div>
            <span className="text-xs text-ink-mute">Tanggal Selesai / Pulang</span>
            <p className="font-medium text-ink">
              {adm.discharged_at ? new Date(adm.discharged_at).toLocaleString('id-ID') : 'Masih dirawat'}
            </p>
          </div>
        </div>
      </Panel>

      <div className="space-y-6">
        <Panel
          title={`Pemantauan Tanda Vital (${adm.monitorings.length})`}
          description="Rekaman suhu, nadi, respirasi, dan parameter pemantauan berkala."
          actions={
            canRecordCare && !isTerminal ? (
              <Button
                type="button"
                size="sm"
                iconLeft={<Plus className="h-3.5 w-3.5" />}
                onClick={() => {
                  setMonitoringError(null);
                  setSelectedObsTypeId('');
                  monForm.reset({
                    observation_code: '',
                    numeric_value: '',
                    unit: '',
                    text_value: '',
                  });
                  setMonitoringDrawerOpen(true);
                }}
              >
                Catat Tanda Vital
              </Button>
            ) : undefined
          }
        >
          {adm.monitorings.length === 0 ? (
            <EmptyState
              compact
              icon={<BedDouble className="h-5 w-5" aria-hidden="true" />}
              title="Belum ada pemantauan"
              description="Catat tanda vital pasien secara berkala selama perawatan."
            />
          ) : (
            <div className="max-h-96 space-y-2 overflow-y-auto pr-1">
              {adm.monitorings.map((m) => (
                <div
                  key={m.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-white px-3.5 py-2.5 text-xs"
                >
                  <span className="font-mono font-semibold text-ink">{m.observation_code}</span>
                  <span className="font-medium text-ink">
                    {m.numeric_value ?? m.text_value ?? '—'} {m.unit ?? ''}
                  </span>
                  <span className="text-ink-soft">
                    {new Date(m.observed_at).toLocaleString('id-ID')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Panel>

        <Panel
          title={`Riwayat Penempatan Tempat Tidur (${adm.bed_assignments.length})`}
          actions={
            canManageAdmission && !isTerminal ? (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                iconLeft={<ArrowRightLeft className="h-3.5 w-3.5" />}
                onClick={openBedAssignDrawer}
              >
                {adm.active_bed_code ? 'Pindah Tempat Tidur' : 'Tempatkan Tempat Tidur'}
              </Button>
            ) : undefined
          }
        >
          {adm.bed_assignments.length === 0 ? (
            <EmptyState
              compact
              title="Belum ditempatkan"
              description="Riwayat penempatan dan pemindahan tempat tidur akan tampil di sini."
            />
          ) : (
            <div className="max-h-96 space-y-2 overflow-y-auto pr-1">
              {adm.bed_assignments.map((ba) => (
                <div
                  key={ba.id}
                  className="rounded-lg border border-line bg-white px-3.5 py-2.5 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold text-ink">
                      {ba.bed_code} {ba.ward_name ? `(${ba.ward_name})` : ''}
                    </span>
                    <Badge tone={ba.released_at ? 'neutral' : 'ok'}>
                      {ba.released_at ? 'Selesai' : 'Aktif'}
                    </Badge>
                  </div>
                  <p className="mt-1 text-ink-soft">
                    Masuk: {new Date(ba.assigned_at).toLocaleString('id-ID')}
                    {ba.released_at
                      ? ` · Dilepas: ${new Date(ba.released_at).toLocaleString('id-ID')}`
                      : ''}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>

      {/* Drawer Penempatan / Pemindahan Tempat Tidur */}
      <Drawer
        open={bedDrawerOpen && !isTerminal}
        onClose={() => {
          if (!assignBedMut.isPending) {
            setBedDrawerOpen(false);
            setBedAssignError(null);
          }
        }}
        title={adm.active_bed_code ? 'Pindah Tempat Tidur Pasien' : 'Tempatkan Tempat Tidur Pasien'}
        description={`Pasien: ${adm.pet_name ?? adm.pet_id}`}
        size="lg"
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={assignBedMut.isPending}
              onClick={() => {
                setBedDrawerOpen(false);
                setBedAssignError(null);
              }}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="admission-bed-assign-form"
              loading={assignBedMut.isPending}
              disabled={!selectedBedId}
            >
              {adm.active_bed_code ? 'Pindahkan Tempat Tidur' : 'Simpan Penempatan'}
            </Button>
          </>
        }
      >
        <form
          id="admission-bed-assign-form"
          noValidate
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            assignBedMut.mutate();
          }}
        >
          {bedAssignError && <Alert tone="danger">{bedAssignError}</Alert>}
          {adm.active_bed_code && (
            <Alert tone="info">
              <p>
                Tempat tidur saat ini:{' '}
                <strong className="font-mono">
                  {adm.active_bed_code}
                  {adm.active_ward_name ? ` (${adm.active_ward_name})` : ''}
                </strong>
                . Tempat tidur lama akan dilepas otomatis saat pasien dipindahkan.
              </p>
            </Alert>
          )}

          <SmartBedPicker
            orgSlug={resolvedOrgSlug}
            branchSuffix={branchSuffix}
            wards={wardsQuery.data ?? []}
            loading={wardsQuery.isLoading}
            isError={wardsQuery.isError}
            selectedBedId={selectedBedId}
            onSelectBedId={setSelectedBedId}
            mode="bed-transfer"
            idPrefix="adm-transfer-bed"
            resetKey={bedResetKey}
          />

          <Field
            label="Alasan penempatan / pemindahan (opsional)"
            htmlFor="adm-transfer-reason"
          >
            <Textarea
              id="adm-transfer-reason"
              rows={2}
              value={transferReason}
              onChange={(e) => setTransferReason(e.target.value)}
              placeholder="Contoh: Pindah ke ruang isolasi atau pemulihan pasca operasi…"
            />
          </Field>
        </form>
      </Drawer>

      {/* Drawer Catat Tanda Vital */}
      <Drawer
        open={monitoringDrawerOpen && !isTerminal}
        onClose={() => {
          if (!monMut.isPending) {
            setMonitoringDrawerOpen(false);
            setMonitoringError(null);
          }
        }}
        title="Catat Pemantauan Tanda Vital"
        description={`Pasien: ${adm.pet_name ?? adm.pet_id}`}
        size="md"
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={monMut.isPending}
              onClick={() => {
                setMonitoringDrawerOpen(false);
                setMonitoringError(null);
              }}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="admission-monitoring-drawer-form"
              loading={monMut.isPending}
            >
              Simpan Pemantauan
            </Button>
          </>
        }
      >
        <form
          id="admission-monitoring-drawer-form"
          noValidate
          className="space-y-4"
          onSubmit={monForm.handleSubmit((v) => monMut.mutate(v))}
        >
          {monitoringError && <Alert tone="danger">{monitoringError}</Alert>}
          <Field
            label="Tipe Observasi Standar (Opsional)"
            htmlFor="mon-obs-type"
            hint="Pilih dari katalog untuk mengisi kode observasi dan satuan secara otomatis."
          >
            <Select
              id="mon-obs-type"
              placeholder="Pilih parameter dari katalog…"
              value={selectedObsTypeId}
              options={obsTypeOptions}
              loading={obsTypesQuery.isLoading}
              onChange={(e) => {
                const nextId = e.target.value;
                setSelectedObsTypeId(nextId);
                const found = activeObsTypes.find((t) => t.id === nextId);
                if (found) {
                  monForm.setValue('observation_code', found.code);
                  monForm.setValue('unit', found.default_unit ?? '');
                }
              }}
            />
          </Field>
          <Field
            label="Kode / Parameter Observasi"
            htmlFor="mon-code"
            required
            error={monForm.errors.observation_code}
          >
            <CodeInput
              id="mon-code"
              mode="upper"
              value={monForm.values.observation_code}
              invalid={Boolean(monForm.errors.observation_code)}
              onValueChange={(v) => monForm.setValue('observation_code', v)}
              placeholder="Contoh: TEMP_C / HR / RR / SPO2"
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nilai Numerik" htmlFor="mon-val" error={monForm.errors.numeric_value}>
              <DecimalUnitInput
                id="mon-val"
                allowNegative
                maxDecimals={4}
                unit={monForm.values.unit?.trim() || undefined}
                value={monForm.values.numeric_value ?? ''}
                invalid={Boolean(monForm.errors.numeric_value)}
                onValueChange={(v) => monForm.setValue('numeric_value', v)}
                placeholder="Contoh: 38.5"
              />
            </Field>
            <Field label="Satuan" htmlFor="mon-unit">
              <Input
                id="mon-unit"
                value={monForm.values.unit ?? ''}
                onChange={(e) => monForm.setValue('unit', e.target.value)}
                placeholder="°C / bpm / rpm"
              />
            </Field>
          </div>
          <Field label="Catatan Klinis (opsional)" htmlFor="mon-text">
            <Input
              id="mon-text"
              value={monForm.values.text_value ?? ''}
              onChange={(e) => monForm.setValue('text_value', e.target.value)}
              placeholder="Keterangan tambahan kondisi pasien…"
            />
          </Field>
        </form>
      </Drawer>

      {/* Drawer Pulangkan / Selesaikan Rawat Inap */}
      <Drawer
        open={dischargeDrawerOpen && !isTerminal}
        onClose={() => {
          if (!dischargeMut.isPending) setDischargeDrawerOpen(false);
        }}
        title="Pulangkan / Selesaikan Rawat Inap"
        description={`Pasien: ${adm.pet_name ?? adm.pet_id}`}
        size="md"
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={dischargeMut.isPending}
              onClick={() => setDischargeDrawerOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant={outcome === 'DECEASED' ? 'danger' : 'primary'}
              loading={dischargeMut.isPending}
              onClick={() =>
                dischargeMut.mutate({
                  version: adm.version,
                  shouldOpenBilling: Boolean(
                    !adm.invoice_id && canIssueInvoice && openBillingAfterDischarge,
                  ),
                })
              }
            >
              Konfirmasi &amp; Selesaikan Rawat Inap
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {dischargeError && <Alert tone="danger">{dischargeError}</Alert>}
          <Alert tone="info">
            <p>
              Menyelesaikan rawat inap akan secara otomatis melepaskan tempat tidur aktif agar dapat
              digunakan oleh pasien lain.
            </p>
          </Alert>
          <Field label="Status Akhir Rawat Inap" htmlFor="discharge-outcome" required>
            <Select
              id="discharge-outcome"
              placeholder="Pilih status kepulangan…"
              value={outcome}
              options={DISCHARGE_OUTCOME_OPTIONS}
              onChange={(e) =>
                setOutcome(e.target.value as 'DISCHARGED' | 'TRANSFERRED' | 'DECEASED')
              }
            />
          </Field>
          {!adm.invoice_id && canIssueInvoice && (
            <div className="rounded-xl border border-emerald-600/25 bg-emerald-50/45 p-3.5">
              <CheckboxField
                name="admission-open-billing-after-discharge"
                checked={openBillingAfterDischarge}
                onChange={(e) => setOpenBillingAfterDischarge(e.target.checked)}
                label="Langsung buka Penagihan / Faktur Rawat Inap setelah dipulangkan"
                description="Hitung otomatis lama rawat × tarif tempat tidur harian beserta obat yang telah diberikan."
              />
            </div>
          )}
        </div>
      </Drawer>

      <QuickBillDrawer
        open={billingDrawerOpen}
        orgId={orgId}
        branchId={branchId}
        sourceType="ADMISSION"
        sourceId={adm.id}
        title={`Penagihan Rawat Inap — ${adm.pet_name ?? 'Pasien'}`}
        canIssueInvoice={canIssueInvoice}
        canRecordPayment={canRecordPayment}
        onClose={() => setBillingDrawerOpen(false)}
        onSuccess={async () => {
          await Promise.all([
            qc.invalidateQueries({ queryKey: ['admission-detail', orgId, admissionId] }),
            qc.invalidateQueries({ queryKey: ['hospital-admissions', orgId, branchId] }),
          ]);
        }}
      />
    </div>
  );
}
