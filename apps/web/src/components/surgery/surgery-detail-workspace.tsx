'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Lock,
  Pencil,
  Play,
  Printer,
  Receipt,
  XCircle,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { QuickBillDrawer } from '@/components/finance/quick-bill-drawer';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CheckboxField } from '@/components/ui/checkbox-field';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { Alert, ErrorState } from '@/components/ui/feedback';
import { Field, Input, Textarea } from '@/components/ui/field';
import { Panel } from '@/components/ui/panel';
import type { MyOrganizationSummary } from '@/components/workspace-shell.types';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { extractList } from '@/lib/extract-list';
import { formatDateTime } from '@/lib/format';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { printSurgeryReportA4 } from '@/lib/print-document';
import { toast } from '@/stores/toast.store';
import { SURGERY_STATUS_META, SURGERY_STEPS } from './surgery.constants';
import { getSurgeryInvoiceBadgeTone, useSurgeryBillingPermissions } from './surgery.hooks';
import { updateSurgerySchema } from './surgery.schemas';
import type { SurgeryDetailItem } from './surgery.types';
import { SurgeryAnesthesiaCard } from './surgery-anesthesia-card';
import { SurgeryNotesRecoveryCard } from './surgery-notes-recovery-card';

const PRE_START_STATUSES = ['REQUESTED', 'SCHEDULED', 'PREPARATION', 'PRE_OP'];

function toLocalDateTimeInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function SurgeryDetailWorkspace({
  orgId,
  orgSlug,
  branchId,
  surgeryId,
  canManage,
  canOperate,
  canAnesthesia,
  canIssueInvoice,
  canRecordPayment,
  canReadInvoice,
}: {
  orgId: string;
  orgSlug?: string;
  branchId: string | undefined;
  surgeryId: string;
  canManage: boolean;
  canOperate: boolean;
  canAnesthesia: boolean;
  canIssueInvoice?: boolean;
  canRecordPayment?: boolean;
  canReadInvoice?: boolean;
}) {
  const params = useParams<{ orgSlug?: string }>();
  const resolvedOrgSlug = orgSlug ?? params.orgSlug ?? '';
  const qc = useQueryClient();
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [quickBillOpen, setQuickBillOpen] = useState(false);

  const billingPerms = useSurgeryBillingPermissions(orgId, branchId, {
    canIssueInvoice,
    canRecordPayment,
    canReadInvoice,
  });
  const canViewInvoice = billingPerms.canIssueInvoice || billingPerms.canReadInvoice;

  // Drawers & ConfirmDialogs
  const [preOpDrawerOpen, setPreOpDrawerOpen] = useState(false);
  const [preOpChecks, setPreOpChecks] = useState({
    fasting_confirmed: false,
    pre_anesthesia_fit: false,
    owner_consent_signed: false,
    iv_sterile_ready: false,
  });

  const [editDrawerOpen, setEditDrawerOpen] = useState(false);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [confirmCompleteOpen, setConfirmCompleteOpen] = useState(false);

  const editForm = useZodForm(updateSurgerySchema, {
    procedure_name: '',
    scheduled_at: '',
    notes: '',
  });

  const detailQuery = useQuery({
    queryKey: ['surgery-detail', orgId, surgeryId],
    queryFn: async () =>
      (
        await apiRequest<SurgeryDetailItem>(`/surgeries/${surgeryId}`, {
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

  const refresh = async () => {
    setErrMsg(null);
    await qc.invalidateQueries({ queryKey: ['surgery-detail', orgId, surgeryId] });
    await qc.invalidateQueries({ queryKey: ['surgeries', orgId] });
  };

  const preOpChecklistMut = useMutation({
    mutationFn: async () => {
      await apiRequest(`/surgeries/${surgeryId}/checklists`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          phase: 'PRE_OP',
          items_json: preOpChecks,
        },
      });
    },
    onSuccess: async () => {
      toast.success('Daftar periksa pra-operasi berhasil dilengkapi.');
      setPreOpDrawerOpen(false);
      await refresh();
    },
    onError: (err) => {
      const msg = describeApiError(err, 'Gagal menyimpan daftar periksa pra-operasi.');
      toast.error(msg);
      setErrMsg(msg);
    },
  });

  const updateScheduleMut = useMutation({
    mutationFn: async ({ version, vals }: { version: number; vals: typeof editForm.values }) => {
      await apiRequest(`/surgeries/${surgeryId}`, {
        method: 'PATCH',
        organizationId: orgId,
        branchId,
        body: {
          procedure_name: vals.procedure_name.trim(),
          scheduled_start_at: vals.scheduled_at
            ? new Date(vals.scheduled_at).toISOString()
            : null,
          notes: vals.notes?.trim() || null,
          version,
        },
      });
    },
    onSuccess: async () => {
      toast.success('Jadwal pembedahan berhasil diperbarui.');
      setEditDrawerOpen(false);
      await refresh();
    },
    onError: (err) => {
      const msg = describeApiError(err, 'Gagal memperbarui jadwal pembedahan.');
      toast.error(msg);
      setErrMsg(msg);
    },
  });

  const startMut = useMutation({
    mutationFn: async (version: number) => {
      await apiRequest(`/surgeries/${surgeryId}/start`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: { version },
      });
    },
    onSuccess: async () => {
      toast.success('Tindakan pembedahan dimulai.');
      await refresh();
    },
    onError: (err) => {
      const msg = describeApiError(err, 'Gagal memulai tindakan pembedahan.');
      toast.error(msg);
      setErrMsg(msg);
    },
  });

  const completeMut = useMutation({
    mutationFn: async (version: number) => {
      await apiRequest(`/surgeries/${surgeryId}/complete`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: { version },
      });
    },
    onSuccess: async () => {
      toast.success('Pembedahan selesai dan seluruh catatan medis dikunci permanen.');
      setConfirmCompleteOpen(false);
      await refresh();
    },
    onError: (err) => {
      const msg = describeApiError(err, 'Gagal menyelesaikan dan mengunci catatan bedah.');
      toast.error(msg);
      setConfirmCompleteOpen(false);
      setErrMsg(msg);
    },
  });

  const cancelMut = useMutation({
    mutationFn: async (version: number) => {
      await apiRequest(`/surgeries/${surgeryId}/cancel`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: { version },
      });
    },
    onSuccess: async () => {
      toast.success('Jadwal pembedahan telah dibatalkan.');
      setConfirmCancelOpen(false);
      await refresh();
    },
    onError: (err) => {
      const msg = describeApiError(err, 'Gagal membatalkan pembedahan.');
      toast.error(msg);
      setConfirmCancelOpen(false);
      setErrMsg(msg);
    },
  });

  if (detailQuery.isLoading) {
    return <p className="text-sm text-ink-soft">Memuat detail pembedahan…</p>;
  }
  if (detailQuery.isError || !detailQuery.data) {
    return <ErrorState error={detailQuery.error} onRetry={() => void detailQuery.refetch()} />;
  }

  const s = detailQuery.data;
  const meta = SURGERY_STATUS_META[s.status] ?? { label: s.status, tone: 'neutral' as const };
  const isFrozen = s.status === 'COMPLETED' || s.status === 'CANCELLED';
  const isPreStart = PRE_START_STATUSES.includes(s.status);
  const hasInvoice = Boolean(s.invoice_id && s.invoice_number);
  const canCreateBill =
    billingPerms.canIssueInvoice && !hasInvoice && Boolean(branchId) && s.status !== 'CANCELLED';
  const canViewExistingInvoice = hasInvoice && canViewInvoice && Boolean(branchId);
  const preOpDone =
    s.checklists.some((c) => c.phase === 'PRE_OP') || !['REQUESTED', 'SCHEDULED'].includes(s.status);

  const allPreOpChecked =
    preOpChecks.fasting_confirmed &&
    preOpChecks.pre_anesthesia_fit &&
    preOpChecks.owner_consent_signed &&
    preOpChecks.iv_sterile_ready;

  // Compute 8-step stepper status
  const isStartedOrLater =
    Boolean(s.started_at) || ['IN_PROGRESS', 'RECOVERY', 'COMPLETED'].includes(s.status);
  const stepDoneFlags = [
    true, // 1. Penjadwalan
    s.team_members.length > 0 || isStartedOrLater, // 2. Tim Bedah
    preOpDone, // 3. Daftar Periksa Pra-Op
    isStartedOrLater, // 4. Mulai Tindakan
    s.anesthesia_records.length > 0 || s.status === 'COMPLETED', // 5. Anestesi
    s.surgical_notes.length > 0 || s.status === 'COMPLETED', // 6. Catatan Bedah
    s.recovery_records.length > 0 || s.status === 'COMPLETED', // 7. Pemulihan
    s.status === 'COMPLETED', // 8. Kunci Catatan
  ];
  const activeStepIdx =
    s.status === 'CANCELLED' ? -1 : stepDoneFlags.findIndex((done) => !done);

  const openPreOpDrawer = () => {
    setPreOpChecks({
      fasting_confirmed: false,
      pre_anesthesia_fit: false,
      owner_consent_signed: false,
      iv_sterile_ready: false,
    });
    setPreOpDrawerOpen(true);
  };

  const openEditDrawer = () => {
    editForm.reset({
      procedure_name: s.procedure_name,
      scheduled_at: toLocalDateTimeInput(s.scheduled_at),
      notes: s.notes ?? '',
    });
    setEditDrawerOpen(true);
  };

  const handlePrintA4 = () => {
    const cachedOrgs = qc.getQueryData<MyOrganizationSummary[]>(['me', 'organizations']);
    const activeOrg = cachedOrgs?.find((o) => o.organization_id === orgId);
    const targetBranchId = s.branch_id || branchId;
    const branchDetail = (branchesQuery.data ?? []).find((b) => b.id === targetBranchId);
    const fallbackBranch = activeOrg?.branches.find((b) => b.id === targetBranchId);

    const surgeonMember =
      s.team_members.find((m) => m.role_in_surgery === 'LEAD_SURGEON') ??
      s.team_members.find((m) => m.role_in_surgery === 'ASSISTANT_SURGEON');
    const anesthetistMember =
      s.team_members.find((m) => m.role_in_surgery === 'ANESTHETIST') ??
      s.team_members.find((m) => m.role_in_surgery === 'SCRUB_NURSE');

    printSurgeryReportA4({
      org_name: s.org_name ?? activeOrg?.name ?? null,
      org_logo_url: s.org_logo_url ?? null,
      branch_name: s.branch_name ?? branchDetail?.name ?? fallbackBranch?.name ?? null,
      branch_address: s.branch_address ?? branchDetail?.address ?? null,
      branch_phone: s.branch_phone ?? branchDetail?.phone ?? null,
      surgeon_name: surgeonMember?.user_name ?? s.surgeon_name ?? null,
      anesthetist_name: anesthetistMember?.user_name ?? s.anesthetist_name ?? null,
      id: s.id,
      procedure_name: s.procedure_name,
      pet_name: s.pet_name ?? s.pet_id,
      status_label: meta.label,
      scheduled_start_at: s.scheduled_at ?? s.started_at ?? new Date().toISOString(),
      started_at: s.started_at,
      completed_at: s.completed_at,
      checklists: s.checklists.map((c) => ({
        phase: c.phase,
        completed_at: c.completed_at,
      })),
      anesthesia_records: s.anesthesia_records.map((a) => ({
        protocol_summary: a.protocol_summary,
        locked_at: a.finalized_at,
      })),
      surgical_notes: s.surgical_notes.map((n) => ({
        findings: n.findings,
        steps: n.procedure_steps,
      })),
      recovery_records: s.recovery_records.map((r) => ({
        summary: r.status_summary,
      })),
    });
  };

  return (
    <div className="space-y-6">
      {/* Top Bar: Back Link, Quick Bill & Print A4 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`/org/${resolvedOrgSlug}/surgery`}
          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-ink-soft transition-colors hover:bg-paper-deep hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Kembali ke Daftar Pembedahan</span>
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {(canCreateBill || canViewExistingInvoice) && (
            <Button
              type="button"
              size="sm"
              variant={hasInvoice ? 'secondary' : 'primary'}
              iconLeft={<Receipt className="h-4 w-4" />}
              onClick={() => setQuickBillOpen(true)}
            >
              {hasInvoice ? 'Lihat Faktur' : 'Buat Tagihan / Faktur'}
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="secondary"
            iconLeft={<Printer className="h-4 w-4" />}
            onClick={handlePrintA4}
          >
            Cetak Laporan Bedah A4
          </Button>
        </div>
      </div>

      {errMsg && <Alert tone="danger">{errMsg}</Alert>}

      <Panel
        title={`${s.procedure_name} — ${s.pet_name ?? s.pet_id}`}
        description={`Jadwal: ${s.scheduled_at ? formatDateTime(s.scheduled_at) : 'Belum dijadwalkan'} · Daftar periksa: ${s.checklists.length} · Persetujuan ditandatangani: ${s.signed_consents_count ?? 0}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={meta.tone}>{meta.label}</Badge>
            {hasInvoice &&
              (canViewExistingInvoice ? (
                <button
                  type="button"
                  onClick={() => setQuickBillOpen(true)}
                  className="inline-flex cursor-pointer rounded-full transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-600/40"
                  title="Lihat ringkasan faktur & cetak A4"
                >
                  <Badge
                    tone={getSurgeryInvoiceBadgeTone(s.invoice_status)}
                    className="gap-1 font-mono text-xs"
                  >
                    <Receipt className="h-3 w-3" aria-hidden="true" />
                    Faktur #{s.invoice_number}
                  </Badge>
                </button>
              ) : (
                <Badge
                  tone={getSurgeryInvoiceBadgeTone(s.invoice_status)}
                  className="gap-1 font-mono text-xs"
                >
                  <Receipt className="h-3 w-3" aria-hidden="true" />
                  Faktur #{s.invoice_number}
                </Badge>
              ))}
            {isFrozen && (
              <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-forest-700">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                Catatan Terkunci
              </span>
            )}
          </div>
        }
      >
        {/* 8-Step Surgery Workflow Stepper */}
        <div className="mb-5 flex flex-wrap gap-2">
          {SURGERY_STEPS.map((label, idx) => {
            const isCompleted = stepDoneFlags[idx];
            const isCurrent = idx === activeStepIdx;
            return (
              <span
                key={label}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition-colors',
                  isCompleted
                    ? 'border-emerald-300 bg-emerald-50 font-medium text-emerald-800'
                    : isCurrent
                      ? 'border-forest-700 bg-forest-700 font-semibold text-white shadow-xs'
                      : 'border-line bg-paper-deep/60 text-ink-mute',
                )}
              >
                {isCompleted && (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                )}
                {label}
              </span>
            );
          })}
        </div>

        {s.notes && (
          <p className="mb-4 rounded-lg border border-line/70 bg-paper/40 px-3.5 py-2.5 text-xs text-ink-soft">
            <strong className="text-ink">Catatan persiapan:</strong> {s.notes}
          </p>
        )}

        {!isFrozen && (
          <div className="flex flex-wrap items-center gap-2">
            {isPreStart && (
              <>
                {!preOpDone && canManage && (
                  <Button
                    type="button"
                    size="sm"
                    iconLeft={<ClipboardCheck className="h-4 w-4" />}
                    onClick={openPreOpDrawer}
                  >
                    Lengkapi Periksa Pra-Op
                  </Button>
                )}

                {preOpDone && (
                  <Badge tone="ok" className="gap-1 px-2.5 py-1 text-xs">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Pra-Op Selesai
                  </Badge>
                )}

                {canOperate && preOpDone && (
                  <Button
                    type="button"
                    size="sm"
                    iconLeft={<Play className="h-4 w-4" />}
                    loading={startMut.isPending}
                    onClick={() => startMut.mutate(s.version)}
                  >
                    Mulai Pembedahan
                  </Button>
                )}

                {canOperate && !preOpDone && (s.signed_consents_count ?? 0) > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    iconLeft={<Play className="h-4 w-4" />}
                    loading={startMut.isPending}
                    onClick={() => startMut.mutate(s.version)}
                  >
                    Mulai Pembedahan
                  </Button>
                )}

                {canManage && (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      iconLeft={<Pencil className="h-3.5 w-3.5" />}
                      onClick={openEditDrawer}
                    >
                      Ubah Jadwal
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="text-danger-600 hover:bg-danger-50 hover:text-danger-700"
                      iconLeft={<XCircle className="h-3.5 w-3.5" />}
                      onClick={() => setConfirmCancelOpen(true)}
                    >
                      Batalkan
                    </Button>
                  </>
                )}
              </>
            )}

            {canOperate && ['IN_PROGRESS', 'RECOVERY'].includes(s.status) && (
              <Button
                type="button"
                size="sm"
                iconLeft={<Lock className="h-4 w-4" />}
                onClick={() => setConfirmCompleteOpen(true)}
              >
                Selesaikan &amp; Kunci Catatan Bedah
              </Button>
            )}
          </div>
        )}
      </Panel>

      <div className="space-y-6">
        <SurgeryAnesthesiaCard
          surgery={s}
          orgId={orgId}
          branchId={branchId}
          canAnesthesia={canAnesthesia}
          isFrozen={isFrozen}
          onSaved={refresh}
          onError={setErrMsg}
        />
        <SurgeryNotesRecoveryCard
          surgery={s}
          orgId={orgId}
          branchId={branchId}
          canOperate={canOperate}
          isFrozen={isFrozen}
          onSaved={refresh}
          onError={setErrMsg}
        />
      </div>

      {/* Drawer Checklist Pra-Op */}
      <Drawer
        open={preOpDrawerOpen && !preOpDone && !isFrozen}
        onClose={() => {
          if (!preOpChecklistMut.isPending) setPreOpDrawerOpen(false);
        }}
        title="Daftar Periksa Keselamatan Pra-Operasi"
        description="Pastikan seluruh poin keselamatan pra-bedah telah diverifikasi sebelum tindakan dimulai."
        size="md"
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={preOpChecklistMut.isPending}
              onClick={() => setPreOpDrawerOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="button"
              loading={preOpChecklistMut.isPending}
              disabled={!allPreOpChecked}
              onClick={() => preOpChecklistMut.mutate()}
            >
              <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
              Konfirmasi Pra-Op Selesai
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Alert tone="info">
            <p>
              Centang seluruh item pemeriksaan di bawah untuk membuka tombol{' '}
              <strong>Mulai Pembedahan</strong>.
            </p>
          </Alert>
          <div className="space-y-3 rounded-xl border border-line bg-paper/35 p-4">
            <CheckboxField
              name="preop_fasting"
              label="Puasa pra-operasi terkonfirmasi"
              description="Pasien telah menjalani puasa pakan/air sesuai protokol anestesi."
              checked={preOpChecks.fasting_confirmed}
              onChange={(e) =>
                setPreOpChecks((p) => ({ ...p, fasting_confirmed: e.target.checked }))
              }
            />
            <CheckboxField
              name="preop_anesthesia_fit"
              label="Pemeriksaan pra-anestesi layak"
              description="Tanda vital, auskultasi jantung-paru, dan hasil lab pra-bedah dinilai layak."
              checked={preOpChecks.pre_anesthesia_fit}
              onChange={(e) =>
                setPreOpChecks((p) => ({ ...p, pre_anesthesia_fit: e.target.checked }))
              }
            />
            <CheckboxField
              name="preop_consent"
              label="Persetujuan pemilik ditandatangani"
              description="Informed consent tindakan bedah & risiko anestesi telah disetujui pemilik."
              checked={preOpChecks.owner_consent_signed}
              onChange={(e) =>
                setPreOpChecks((p) => ({ ...p, owner_consent_signed: e.target.checked }))
              }
            />
            <CheckboxField
              name="preop_iv_sterile"
              label="Akses IV / persiapan alat steril siap"
              description="Kateter IV terpasang, instrumen steril, mesin anestesi, dan oksigen siap digunakan."
              checked={preOpChecks.iv_sterile_ready}
              onChange={(e) =>
                setPreOpChecks((p) => ({ ...p, iv_sterile_ready: e.target.checked }))
              }
            />
          </div>
        </div>
      </Drawer>

      {/* Drawer Ubah Jadwal Bedah */}
      <Drawer
        open={editDrawerOpen && isPreStart && !isFrozen}
        onClose={() => {
          if (!updateScheduleMut.isPending) setEditDrawerOpen(false);
        }}
        title="Ubah Jadwal Pembedahan"
        description={`Pasien: ${s.pet_name ?? s.pet_id}`}
        size="md"
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={updateScheduleMut.isPending}
              onClick={() => setEditDrawerOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="surgery-detail-edit-form"
              loading={updateScheduleMut.isPending}
            >
              Simpan Perubahan
            </Button>
          </>
        }
      >
        <form
          id="surgery-detail-edit-form"
          noValidate
          className="space-y-4"
          onSubmit={editForm.handleSubmit((vals) =>
            updateScheduleMut.mutate({ version: s.version, vals }),
          )}
        >
          <Field
            label="Nama prosedur bedah"
            htmlFor="detail-edit-proc"
            required
            error={editForm.errors.procedure_name}
          >
            <Input
              id="detail-edit-proc"
              value={editForm.values.procedure_name}
              invalid={Boolean(editForm.errors.procedure_name)}
              onChange={(e) => editForm.setValue('procedure_name', e.target.value)}
            />
          </Field>
          <Field label="Jadwal operasi" htmlFor="detail-edit-date">
            <Input
              id="detail-edit-date"
              type="datetime-local"
              value={editForm.values.scheduled_at ?? ''}
              onChange={(e) => editForm.setValue('scheduled_at', e.target.value)}
            />
          </Field>
          <Field label="Catatan persiapan / rencana anestesi" htmlFor="detail-edit-notes">
            <Textarea
              id="detail-edit-notes"
              rows={3}
              value={editForm.values.notes ?? ''}
              onChange={(e) => editForm.setValue('notes', e.target.value)}
            />
          </Field>
        </form>
      </Drawer>

      {/* ConfirmDialog Batalkan Pembedahan */}
      <ConfirmDialog
        open={confirmCancelOpen}
        title="Batalkan jadwal pembedahan ini?"
        description="Status pembedahan akan berubah menjadi Dibatalkan dan tidak dapat dimulai kembali."
        confirmLabel="Ya, Batalkan Bedah"
        tone="danger"
        loading={cancelMut.isPending}
        onCancel={() => setConfirmCancelOpen(false)}
        onConfirm={() => cancelMut.mutate(s.version)}
      />

      {/* ConfirmDialog Selesaikan & Kunci Catatan Bedah */}
      <ConfirmDialog
        open={confirmCompleteOpen}
        title="Selesaikan dan kunci catatan bedah?"
        description="Setelah dikunci, seluruh catatan anestesi, laporan temuan bedah, dan catatan pemulihan bersifat permanen dan tidak dapat diubah lagi demi keutuhan rekam medis."
        confirmLabel="Ya, Selesaikan & Kunci"
        tone="primary"
        loading={completeMut.isPending}
        onCancel={() => setConfirmCompleteOpen(false)}
        onConfirm={() => completeMut.mutate(s.version)}
      />

      <QuickBillDrawer
        open={quickBillOpen}
        orgId={orgId}
        branchId={branchId}
        sourceType="SURGERY"
        sourceId={s.id}
        title={
          hasInvoice
            ? `Faktur Pembedahan — ${s.pet_name ?? s.procedure_name}`
            : `Buat Tagihan Pembedahan — ${s.pet_name ?? s.procedure_name}`
        }
        canIssueInvoice={billingPerms.canIssueInvoice}
        canRecordPayment={billingPerms.canRecordPayment}
        onClose={() => setQuickBillOpen(false)}
        onSuccess={refresh}
      />
    </div>
  );
}
