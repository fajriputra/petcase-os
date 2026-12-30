'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ClipboardCheck, History, Pencil, Plus, Trash2, Wrench } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState, ErrorState } from '@/components/ui/feedback';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatEnumLabel } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import {
  CalibrationHistoryDrawer,
  EquipmentFormDrawer,
  RecordCalibrationDrawer,
  type CalibrationFormState,
  type EquipmentFormState,
} from './equipment-calibration-drawers';
import type { EquipmentCalibrationItem, MedicalEquipmentItem } from './hospital-advanced.types';

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function getCalibrationStatusMeta(eq: MedicalEquipmentItem): {
  label: string;
  tone: 'ok' | 'warn' | 'danger' | 'neutral';
} {
  if (eq.status === 'OUT_OF_SERVICE') {
    return { label: 'Gagal / Nonaktif', tone: 'danger' };
  }
  if (!eq.next_calibration_due_at) {
    return { label: 'Belum Terkalibrasi', tone: 'warn' };
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(`${eq.next_calibration_due_at}T00:00:00`);
  const diffDays = Math.ceil((due.getTime() - today.getTime()) / 86_400_000);
  if (diffDays < 0) {
    return { label: 'Kedaluwarsa', tone: 'danger' };
  }
  if (diffDays <= 30) {
    return { label: `Segera Jatuh Tempo (${diffDays}h)`, tone: 'warn' };
  }
  return { label: 'Terkalibrasi Valid', tone: 'ok' };
}

const INITIAL_EQUIPMENT_FORM: EquipmentFormState = {
  assetCode: '',
  eqName: '',
  eqCategory: '',
  serialNumber: '',
  manufacturer: '',
  intervalDays: '180',
};

const INITIAL_CALIBRATION_FORM: CalibrationFormState = {
  calibratedAt: todayIsoDate(),
  technicianName: '',
  certificateNumber: '',
  resultStatus: 'PASS',
  calNotes: '',
};

export function EquipmentCalibrationPanel({
  orgId,
  branchId,
  canManage,
}: {
  orgId: string;
  branchId: string | undefined;
  canManage: boolean;
}) {
  const qc = useQueryClient();
  const pag = useServerPagination(10);

  // Create/Edit Equipment Drawer
  const [eqDrawerOpen, setEqDrawerOpen] = useState(false);
  const [editingEq, setEditingEq] = useState<MedicalEquipmentItem | null>(null);
  const [eqFormError, setEqFormError] = useState<string | null>(null);
  const [eqForm, setEqForm] = useState<EquipmentFormState>(INITIAL_EQUIPMENT_FORM);

  // Record Calibration Drawer
  const [calTargetEq, setCalTargetEq] = useState<MedicalEquipmentItem | null>(null);
  const [calFormError, setCalFormError] = useState<string | null>(null);
  const [calForm, setCalForm] = useState<CalibrationFormState>(INITIAL_CALIBRATION_FORM);

  // History Drawer
  const [historyEq, setHistoryEq] = useState<MedicalEquipmentItem | null>(null);

  // Delete ConfirmDialog
  const [deleteTarget, setDeleteTarget] = useState<MedicalEquipmentItem | null>(null);

  const eqQuery = useQuery({
    queryKey: ['hospital-advanced', orgId, branchId, 'equipments', pag.page, pag.pageSize],
    enabled: Boolean(branchId),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const res = await apiRequest<MedicalEquipmentItem[]>(
        `/hospital-advanced/equipments?page=${pag.page}&page_size=${pag.pageSize}`,
        { organizationId: orgId, branchId },
      );
      return { items: res.data ?? [], meta: res.meta };
    },
  });

  const historyQuery = useQuery({
    queryKey: ['hospital-advanced', orgId, branchId, 'equipment-calibrations', historyEq?.id],
    enabled: Boolean(branchId) && Boolean(historyEq?.id),
    queryFn: async () => {
      const res = await apiRequest<EquipmentCalibrationItem[]>(
        `/hospital-advanced/equipments/${historyEq!.id}/calibrations?page=1&page_size=50`,
        { organizationId: orgId, branchId },
      );
      return res.data ?? [];
    },
  });

  const saveEqMutation = useMutation({
    mutationFn: () => {
      setEqFormError(null);
      const interval = Number(eqForm.intervalDays) || 180;
      const trimmedAssetCode = eqForm.assetCode.trim();
      if (editingEq && !trimmedAssetCode) {
        throw new Error('Kode aset alat medis wajib diisi.');
      }
      if (!eqForm.eqName.trim() || !eqForm.eqCategory.trim()) {
        throw new Error('Nama alat medis dan kategori wajib diisi.');
      }
      if (interval < 7 || interval > 1825) {
        throw new Error('Interval kalibrasi harus antara 7 hingga 1825 hari.');
      }
      const payload = {
        asset_code: trimmedAssetCode || undefined,
        name: eqForm.eqName.trim(),
        category: eqForm.eqCategory.trim(),
        serial_number: eqForm.serialNumber.trim() || (editingEq ? null : undefined),
        manufacturer: eqForm.manufacturer.trim() || (editingEq ? null : undefined),
        calibration_interval_days: Math.round(interval),
      };
      if (editingEq) {
        return apiRequest<MedicalEquipmentItem>(`/hospital-advanced/equipments/${editingEq.id}`, {
          method: 'PATCH',
          organizationId: orgId,
          branchId,
          body: payload,
        });
      }
      return apiRequest<MedicalEquipmentItem>('/hospital-advanced/equipments', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: payload,
      });
    },
    onSuccess: (res) => {
      const code = res.data?.asset_code;
      toast.success(
        editingEq
          ? 'Data alat medis berhasil diperbarui.'
          : code
            ? `Alat medis berhasil didaftarkan (${code}).`
            : 'Alat medis berhasil didaftarkan untuk jadwal kalibrasi.',
      );
      setEqFormError(null);
      setEqDrawerOpen(false);
      setEditingEq(null);
      void qc.invalidateQueries({ queryKey: ['hospital-advanced', orgId, branchId, 'equipments'] });
    },
    onError: (e) => {
      const msg = describeApiError(e, 'Gagal menyimpan alat medis.');
      setEqFormError(msg);
      toast.error(msg);
    },
  });

  const deleteEqMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/hospital-advanced/equipments/${id}`, {
        method: 'DELETE',
        organizationId: orgId,
        branchId,
      }),
    onSuccess: () => {
      toast.success('Alat medis berhasil dihapus.');
      setDeleteTarget(null);
      void qc.invalidateQueries({ queryKey: ['hospital-advanced', orgId, branchId, 'equipments'] });
    },
    onError: (e) => {
      toast.error(describeApiError(e, 'Gagal menghapus alat medis.'));
      setDeleteTarget(null);
    },
  });

  const recordCalMutation = useMutation({
    mutationFn: () => {
      setCalFormError(null);
      if (!calTargetEq) throw new Error('Alat medis belum dipilih.');
      if (!calForm.calibratedAt) throw new Error('Tanggal kalibrasi wajib diisi.');
      if (!calForm.technicianName.trim()) {
        throw new Error('Nama teknisi / lembaga kalibrasi wajib diisi.');
      }
      return apiRequest(`/hospital-advanced/equipments/${calTargetEq.id}/calibrations`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          calibrated_at: calForm.calibratedAt,
          technician_name: calForm.technicianName.trim(),
          certificate_number: calForm.certificateNumber.trim() || undefined,
          result_status: calForm.resultStatus,
          notes: calForm.calNotes.trim() || undefined,
        },
      });
    },
    onSuccess: () => {
      toast.success('Catatan kalibrasi alat medis berhasil disimpan.');
      const targetId = calTargetEq?.id;
      setCalFormError(null);
      setCalTargetEq(null);
      void qc.invalidateQueries({ queryKey: ['hospital-advanced', orgId, branchId, 'equipments'] });
      if (targetId) {
        void qc.invalidateQueries({
          queryKey: ['hospital-advanced', orgId, branchId, 'equipment-calibrations', targetId],
        });
      }
    },
    onError: (e) => {
      const msg = describeApiError(e, 'Gagal mencatat hasil kalibrasi.');
      setCalFormError(msg);
      toast.error(msg);
    },
  });

  const openCreateEq = () => {
    setEditingEq(null);
    setEqFormError(null);
    setEqForm({ ...INITIAL_EQUIPMENT_FORM });
    setEqDrawerOpen(true);
  };

  const openEditEq = (eq: MedicalEquipmentItem) => {
    setEditingEq(eq);
    setEqFormError(null);
    setEqForm({
      assetCode: eq.asset_code,
      eqName: eq.name,
      eqCategory: eq.category,
      serialNumber: eq.serial_number ?? '',
      manufacturer: eq.manufacturer ?? '',
      intervalDays: String(eq.calibration_interval_days ?? 180),
    });
    setEqDrawerOpen(true);
  };

  const openCalibrateDrawer = (eq: MedicalEquipmentItem) => {
    setCalTargetEq(eq);
    setCalFormError(null);
    setCalForm({
      calibratedAt: todayIsoDate(),
      technicianName: '',
      certificateNumber: '',
      resultStatus: 'PASS',
      calNotes: '',
    });
  };

  const items = eqQuery.data?.items ?? [];
  const meta = pag.resolveMeta(eqQuery.data?.meta, items.length);

  return (
    <>
      <Panel
        title={`Aset & Kalibrasi Alat Medis (${meta.totalItems})`}
        description="Kelola perangkat medis cabang, catat hasil kalibrasi resmi teknisi, dan pantau riwayat sertifikat."
        actions={
          canManage ? (
            <Button type="button" size="sm" onClick={openCreateEq} disabled={!branchId}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Tambah Alat Medis
            </Button>
          ) : undefined
        }
      >
        {eqQuery.isError ? (
          <ErrorState error={eqQuery.error} onRetry={() => void eqQuery.refetch()} />
        ) : items.length === 0 && !eqQuery.isLoading ? (
          <EmptyState
            compact
            icon={<Wrench className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada alat medis terdaftar"
            description="Daftarkan perangkat medis cabang untuk melacak status dan tenggat kalibrasi."
            action={
              canManage ? (
                <Button type="button" size="sm" onClick={openCreateEq} disabled={!branchId}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Tambah Alat Medis
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="space-y-3">
            <div className="space-y-2.5">
              {items.map((eq) => {
                const calBadge = getCalibrationStatusMeta(eq);
                return (
                  <div
                    key={eq.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-white px-4 py-3 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-forest-800">
                          {eq.asset_code}
                        </span>
                        <span className="font-semibold text-ink">{eq.name}</span>
                        <Badge tone={calBadge.tone}>{calBadge.label}</Badge>
                      </div>
                      <p className="mt-1 text-xs text-ink-soft">
                        {formatEnumLabel(eq.category)}
                        {eq.manufacturer ? ` · ${eq.manufacturer}` : ''}
                        {eq.serial_number ? ` · S/N ${eq.serial_number}` : ''} · Interval{' '}
                        {eq.calibration_interval_days} hari
                      </p>
                      <p className="mt-0.5 text-xs text-ink-mute">
                        Kalibrasi terakhir: {eq.last_calibrated_at ?? 'Belum pernah'} · Jatuh tempo:{' '}
                        {eq.next_calibration_due_at ?? 'Belum dijadwalkan'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setHistoryEq(eq)}
                      >
                        <History className="h-3.5 w-3.5" aria-hidden="true" />
                        Riwayat
                      </Button>
                      {canManage && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => openCalibrateDrawer(eq)}
                          >
                            <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
                            Catat Kalibrasi
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => openEditEq(eq)}
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            Ubah
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="text-danger-600 hover:bg-danger-50 hover:text-danger-700"
                            onClick={() => setDeleteTarget(eq)}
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
                currentPage={meta.currentPage}
                pageSize={meta.pageSize}
                totalItems={meta.totalItems}
                totalPages={meta.totalPages}
                onPageChange={pag.setPage}
                onPageSizeChange={pag.setPageSize}
              />
            </div>
          </div>
        )}
      </Panel>

      <EquipmentFormDrawer
        open={eqDrawerOpen}
        editingEq={editingEq}
        error={eqFormError}
        isSaving={saveEqMutation.isPending}
        state={eqForm}
        onChange={(field, value) => setEqForm((prev) => ({ ...prev, [field]: value }))}
        onClose={() => {
          setEqDrawerOpen(false);
          setEditingEq(null);
          setEqFormError(null);
        }}
        onSubmit={() => saveEqMutation.mutate()}
      />

      <RecordCalibrationDrawer
        targetEq={calTargetEq}
        error={calFormError}
        isSaving={recordCalMutation.isPending}
        state={calForm}
        onChange={(field, value) => setCalForm((prev) => ({ ...prev, [field]: value }))}
        onClose={() => {
          setCalTargetEq(null);
          setCalFormError(null);
        }}
        onSubmit={() => recordCalMutation.mutate()}
      />

      <CalibrationHistoryDrawer
        equipment={historyEq}
        isLoading={historyQuery.isLoading}
        isError={historyQuery.isError}
        error={historyQuery.error}
        items={historyQuery.data ?? []}
        onRetry={() => void historyQuery.refetch()}
        onClose={() => setHistoryEq(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Hapus alat medis ${deleteTarget?.name ?? ''}?`}
        description="Data alat medis dan riwayat kalibrasinya akan dihapus dari daftar aset cabang ini."
        confirmLabel="Ya, Hapus"
        tone="danger"
        loading={deleteEqMutation.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteEqMutation.mutate(deleteTarget.id);
        }}
      />
    </>
  );
}
