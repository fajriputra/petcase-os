'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  PawPrint,
  Plus,
  Trash2,
  User,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { EmptyState } from '@/components/ui/feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { formatDateTime, formatEnumLabel } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import {
  INCIDENT_NEXT_STATUS_MAP,
  INCIDENT_STATUS_META,
  SEVERITY_META,
} from './governance.constants';
import type {
  ClinicalIncidentItem,
  CorrectiveActionItem,
  GovernanceStaffOption,
} from './governance.types';

export function IncidentDetailCapaDrawer({
  incident,
  orgId,
  branchId,
  canManage,
  onClose,
}: {
  incident: ClinicalIncidentItem | null;
  orgId: string;
  branchId: string | undefined;
  canManage: boolean;
  onClose: () => void;
}) {
  const qc = useQueryClient();

  const [nextStatus, setNextStatus] = useState('');
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);

  const [capaPlan, setCapaPlan] = useState('');
  const [capaOwnerId, setCapaOwnerId] = useState('');
  const [capaDueDate, setCapaDueDate] = useState('');
  const [capaTouched, setCapaTouched] = useState(false);

  const [deletingCapa, setDeletingCapa] = useState<CorrectiveActionItem | null>(null);

  useEffect(() => {
    if (incident) {
      setNextStatus('');
      setCapaPlan('');
      setCapaOwnerId('');
      setCapaDueDate('');
      setCapaTouched(false);
    }
  }, [incident?.id]);

  const staffQuery = useQuery({
    queryKey: ['governance', orgId, branchId, 'incident-staff'],
    enabled: Boolean(incident) && Boolean(branchId) && canManage,
    staleTime: 60_000,
    queryFn: async () =>
      extractList<GovernanceStaffOption>(
        (
          await apiRequest<GovernanceStaffOption[]>('/clinical-incidents/staff-options', {
            organizationId: orgId,
            branchId,
          })
        ).data,
      ),
  });

  const staffOptions = useMemo(
    () => [
      { value: '', label: 'Diri saya (otomatis)' },
      ...(staffQuery.data ?? []).map((s) => ({
        value: s.user_id,
        label: `${s.full_name} (${s.email})`,
      })),
    ],
    [staffQuery.data],
  );

  const allowedNextStatuses = useMemo(() => {
    if (!incident) return [];
    const allowed = INCIDENT_NEXT_STATUS_MAP[incident.status] ?? [];
    return allowed.map((st) => ({
      value: st,
      label: INCIDENT_STATUS_META[st]?.label ?? formatEnumLabel(st),
    }));
  }, [incident]);

  const updateStatusMutation = useMutation({
    mutationFn: (status: string) => {
      if (!incident) throw new Error('Insiden tidak dipilih.');
      return apiRequest(`/clinical-incidents/${incident.id}`, {
        method: 'PATCH',
        organizationId: orgId,
        branchId,
        body: { status },
      });
    },
    onSuccess: async (_data, status) => {
      toast.success(
        `Status insiden diperbarui menjadi ${INCIDENT_STATUS_META[status]?.label ?? status}.`,
      );
      setNextStatus('');
      setConfirmCloseOpen(false);
      await qc.invalidateQueries({ queryKey: ['clinical-incidents', orgId, branchId] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal memperbarui status insiden.')),
  });

  const addCapaMutation = useMutation({
    mutationFn: () => {
      if (!incident) throw new Error('Insiden tidak dipilih.');
      return apiRequest(`/clinical-incidents/${incident.id}/corrective-actions`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          action_plan: capaPlan.trim(),
          owner_user_id: capaOwnerId || undefined,
          due_date: capaDueDate || undefined,
        },
      });
    },
    onSuccess: async () => {
      toast.success('Rencana tindakan perbaikan (CAPA) berhasil ditambahkan.');
      setCapaPlan('');
      setCapaOwnerId('');
      setCapaDueDate('');
      setCapaTouched(false);
      await qc.invalidateQueries({ queryKey: ['clinical-incidents', orgId, branchId] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal menambahkan tindakan perbaikan.')),
  });

  const toggleCapaMutation = useMutation({
    mutationFn: ({ actionId, completed }: { actionId: string; completed: boolean }) => {
      if (!incident) throw new Error('Insiden tidak dipilih.');
      return apiRequest(`/clinical-incidents/${incident.id}/corrective-actions/${actionId}`, {
        method: 'PATCH',
        organizationId: orgId,
        branchId,
        body: { completed },
      });
    },
    onSuccess: async (_data, vars) => {
      toast.success(
        vars.completed
          ? 'Tindakan perbaikan ditandai selesai.'
          : 'Tindakan perbaikan dibuka kembali.',
      );
      await qc.invalidateQueries({ queryKey: ['clinical-incidents', orgId, branchId] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal memperbarui status CAPA.')),
  });

  const deleteCapaMutation = useMutation({
    mutationFn: (actionId: string) => {
      if (!incident) throw new Error('Insiden tidak dipilih.');
      return apiRequest(`/clinical-incidents/${incident.id}/corrective-actions/${actionId}`, {
        method: 'DELETE',
        organizationId: orgId,
        branchId,
      });
    },
    onSuccess: async () => {
      toast.success('Tindakan perbaikan (CAPA) berhasil dihapus.');
      setDeletingCapa(null);
      await qc.invalidateQueries({ queryKey: ['clinical-incidents', orgId, branchId] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal menghapus tindakan perbaikan.')),
  });

  const isClosed = incident?.status === 'CLOSED';
  const sevMeta = incident
    ? (SEVERITY_META[incident.severity] ?? {
        label: formatEnumLabel(incident.severity),
        tone: 'neutral' as const,
      })
    : null;
  const statusMeta = incident
    ? (INCIDENT_STATUS_META[incident.status] ?? {
        label: formatEnumLabel(incident.status),
        tone: 'neutral' as const,
      })
    : null;

  const completedCount = (incident?.corrective_actions ?? []).filter((a) =>
    Boolean(a.completed_at),
  ).length;
  const totalCount = incident?.corrective_actions.length ?? 0;

  function handleApplyStatus() {
    if (!nextStatus) return;
    if (nextStatus === 'CLOSED') {
      setConfirmCloseOpen(true);
      return;
    }
    updateStatusMutation.mutate(nextStatus);
  }

  return (
    <>
      <Drawer
        open={Boolean(incident)}
        onClose={onClose}
        size="lg"
        title="Detail Insiden & Tindakan Perbaikan (CAPA)"
        description="Kelola progres investigasi, perbarui status insiden, dan pantau penyelesaian tindakan perbaikan."
        footer={
          <Button type="button" variant="secondary" onClick={onClose}>
            Tutup
          </Button>
        }
      >
        {incident && (
          <div className="space-y-5">
            {/* Ringkasan Insiden */}
            <div className="space-y-3 rounded-xl border border-line bg-paper/45 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-ink">
                  {formatEnumLabel(incident.incident_type)}
                </span>
                {sevMeta && <Badge tone={sevMeta.tone}>{sevMeta.label}</Badge>}
                {statusMeta && <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>}
              </div>

              <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink">
                {incident.description}
              </p>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-line/70 pt-2.5 text-xs text-ink-soft">
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-ink-mute" aria-hidden="true" />
                  Kejadian: {formatDateTime(incident.occurred_at)}
                </span>
                {incident.reported_by_name && (
                  <span className="inline-flex items-center gap-1">
                    <User className="h-3.5 w-3.5 text-ink-mute" aria-hidden="true" />
                    Pelapor: {incident.reported_by_name}
                  </span>
                )}
                {incident.pet_name && (
                  <span className="inline-flex items-center gap-1">
                    <PawPrint className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
                    Pasien: {incident.pet_name}
                  </span>
                )}
              </div>
            </div>

            {/* Pembaruan Status Insiden */}
            {canManage && !isClosed && allowedNextStatuses.length > 0 && (
              <div className="rounded-xl border border-line bg-white p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-mute">
                  Ubah Status Penanganan
                </p>
                <div className="mt-2.5 flex flex-wrap items-end gap-2">
                  <div className="min-w-[220px] flex-1">
                    <Select
                      aria-label="Pilih status insiden berikutnya"
                      value={nextStatus}
                      options={allowedNextStatuses}
                      placeholder="Pilih status berikutnya…"
                      onChange={(e) => setNextStatus(e.target.value)}
                    />
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    loading={updateStatusMutation.isPending}
                    disabled={!nextStatus}
                    onClick={handleApplyStatus}
                  >
                    Terapkan Status
                  </Button>
                </div>
              </div>
            )}

            {/* Daftar Tindakan Perbaikan (CAPA) */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-ink">
                  Tindakan Perbaikan / CAPA ({completedCount}/{totalCount} selesai)
                </h3>
                {isClosed && <Badge tone="neutral">Insiden Ditutup (Terkunci)</Badge>}
              </div>

              {incident.corrective_actions.length === 0 ? (
                <EmptyState
                  compact
                  title="Belum ada tindakan perbaikan"
                  description="Tambahkan rencana tindakan perbaikan (CAPA) beserta penanggung jawab dan tenggat waktunya di bawah."
                />
              ) : (
                <div className="space-y-2">
                  {incident.corrective_actions.map((act) => {
                    const done = Boolean(act.completed_at);
                    return (
                      <div
                        key={act.id}
                        className="flex items-start justify-between gap-3 rounded-xl border border-line bg-white p-3.5 text-xs"
                      >
                        <div className="flex min-w-0 flex-1 items-start gap-2.5">
                          <button
                            type="button"
                            disabled={!canManage || isClosed || toggleCapaMutation.isPending}
                            onClick={() =>
                              toggleCapaMutation.mutate({ actionId: act.id, completed: !done })
                            }
                            aria-label={done ? 'Tandai belum selesai' : 'Tandai selesai'}
                            className="mt-0.5 shrink-0 text-forest-700 transition-transform hover:scale-105 disabled:opacity-50"
                          >
                            {done ? (
                              <CheckCircle2 className="h-4 w-4 text-ok-600" />
                            ) : (
                              <Circle className="h-4 w-4 text-ink-mute" />
                            )}
                          </button>
                          <div className="min-w-0 flex-1 space-y-1">
                            <p
                              className={
                                done
                                  ? 'text-sm text-ink-mute line-through'
                                  : 'text-sm font-medium text-ink'
                              }
                            >
                              {act.action_plan}
                            </p>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-soft">
                              <span className="inline-flex items-center gap-1">
                                <User className="h-3 w-3 text-ink-mute" aria-hidden="true" />
                                PIC: {act.owner_name ?? 'Staf'}
                              </span>
                              {act.due_date && (
                                <span className="inline-flex items-center gap-1">
                                  <Calendar className="h-3 w-3 text-ink-mute" aria-hidden="true" />
                                  Target: {act.due_date}
                                </span>
                              )}
                              {act.completed_at && (
                                <span className="text-ok-600">
                                  Selesai {formatDateTime(act.completed_at)}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {canManage && !isClosed && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            aria-label="Hapus CAPA"
                            onClick={() => setDeletingCapa(act)}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-danger-600" />
                          </Button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Form Tambah CAPA Baru */}
              {canManage && !isClosed && (
                <div className="space-y-3 rounded-xl border border-dashed border-line-strong bg-paper/35 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-ink-mute">
                    Tambah Tindakan Perbaikan Baru
                  </p>
                  <Field
                    label="Rencana Tindakan Perbaikan"
                    htmlFor="capa-plan"
                    required
                    error={
                      capaTouched && capaPlan.trim().length < 3
                        ? 'Rencana tindakan minimal 3 karakter.'
                        : undefined
                    }
                  >
                    <Textarea
                      id="capa-plan"
                      rows={2}
                      maxLength={2000}
                      hasError={capaTouched && capaPlan.trim().length < 3}
                      value={capaPlan}
                      onChange={(e) => setCapaPlan(e.target.value)}
                      placeholder="Mis. Terapkan double-check dosis obat high-alert oleh 2 petugas…"
                    />
                  </Field>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Penanggung Jawab (PIC)" htmlFor="capa-owner">
                      <Select
                        id="capa-owner"
                        value={capaOwnerId}
                        options={staffOptions}
                        onChange={(e) => setCapaOwnerId(e.target.value)}
                      />
                    </Field>
                    <Field label="Batas Waktu (Opsional)" htmlFor="capa-due">
                      <Input
                        id="capa-due"
                        type="date"
                        value={capaDueDate}
                        onChange={(e) => setCapaDueDate(e.target.value)}
                      />
                    </Field>
                  </div>
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      size="sm"
                      loading={addCapaMutation.isPending}
                      iconLeft={<Plus className="h-3.5 w-3.5" />}
                      onClick={() => {
                        setCapaTouched(true);
                        if (capaPlan.trim().length < 3) return;
                        addCapaMutation.mutate();
                      }}
                    >
                      Tambah CAPA
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </Drawer>

      <ConfirmDialog
        open={confirmCloseOpen}
        title="Tutup permanen laporan insiden?"
        description="Laporan insiden berstatus Ditutup (CLOSED) bersifat final. Detail kronologi dan daftar CAPA tidak akan dapat diubah lagi."
        confirmLabel="Ya, Tutup Insiden"
        loading={updateStatusMutation.isPending}
        onCancel={() => setConfirmCloseOpen(false)}
        onConfirm={() => updateStatusMutation.mutate('CLOSED')}
      />

      <ConfirmDialog
        open={Boolean(deletingCapa)}
        tone="danger"
        title="Hapus tindakan perbaikan (CAPA)?"
        description={
          <>
            Rencana tindakan <strong>“{deletingCapa?.action_plan}”</strong> akan dihapus dari daftar
            CAPA insiden ini.
          </>
        }
        confirmLabel="Ya, Hapus CAPA"
        loading={deleteCapaMutation.isPending}
        onCancel={() => setDeletingCapa(null)}
        onConfirm={() => {
          if (deletingCapa) deleteCapaMutation.mutate(deletingCapa.id);
        }}
      />
    </>
  );
}
