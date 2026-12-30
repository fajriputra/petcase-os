'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Activity, Pencil, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { AdmissionListItem } from '@/components/hospital/hospital.types';
import { InfiniteScrollSentinel } from '@/components/shared/infinite-scroll-sentinel';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { Alert, EmptyState, ErrorState } from '@/components/ui/feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { Panel } from '@/components/ui/panel';
import { useServerInfiniteList } from '@/hooks/use-server-infinite-list';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import type { IcuLogItem } from './hospital-advanced.types';

export function IcuLogsPanel({
  orgId,
  branchId,
  canManage,
}: {
  orgId: string;
  branchId: string | undefined;
  canManage: boolean;
}) {
  const qc = useQueryClient();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingLog, setEditingLog] = useState<IcuLogItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<IcuLogItem | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [admissionId, setAdmissionId] = useState('');
  const [ventilationMode, setVentilationMode] = useState('');
  const [fio2, setFio2] = useState('');
  const [peep, setPeep] = useState('');
  const [tidalVolume, setTidalVolume] = useState('');
  const [respRate, setRespRate] = useState('');
  const [spo2, setSpo2] = useState('');
  const [etco2, setEtco2] = useState('');
  const [mapMmhg, setMapMmhg] = useState('');
  const [notes, setNotes] = useState('');

  const icuFeed = useServerInfiniteList<IcuLogItem>({
    queryKey: ['hospital-advanced', orgId, branchId, 'icu'],
    enabled: Boolean(branchId),
    pageSize: 15,
    fetchPage: async (page, pageSize) => {
      const res = await apiRequest<IcuLogItem[]>(
        `/hospital-advanced/icu-logs?page=${page}&page_size=${pageSize}`,
        { organizationId: orgId, branchId },
      );
      return { items: res.data ?? [], meta: res.meta };
    },
  });

  const admissionsQuery = useQuery({
    queryKey: ['hospital-admissions-active-options', orgId, branchId],
    enabled: Boolean(branchId) && drawerOpen && !editingLog,
    queryFn: async () =>
      (
        await apiRequest<AdmissionListItem[]>('/admissions?page=1&page_size=50', {
          organizationId: orgId,
          branchId,
        })
      ).data ?? [],
  });

  const activeAdmissionOptions = useMemo(
    () =>
      (admissionsQuery.data ?? [])
        .filter((a) => !['DISCHARGED', 'TRANSFERRED', 'DECEASED'].includes(a.status))
        .map((a) => ({
          value: a.id,
          label: `${a.pet_name ?? a.pet_id}${a.active_bed_code ? ` · Bed ${a.active_bed_code}` : ''}`,
        })),
    [admissionsQuery.data],
  );

  const saveMutation = useMutation({
    mutationFn: () => {
      setFormError(null);
      if (!editingLog && !admissionId) {
        throw new Error('Pilih pasien rawat inap aktif terlebih dahulu.');
      }
      if (!ventilationMode.trim()) throw new Error('Mode ventilasi wajib diisi.');

      const parseNum = (raw: string, allowNull: boolean) => {
        const trimmed = raw.trim();
        if (!trimmed) return allowNull ? null : undefined;
        const n = Number(trimmed);
        if (!Number.isFinite(n)) throw new Error('Pastikan seluruh parameter numerik berupa angka valid.');
        return n;
      };

      if (editingLog) {
        return apiRequest(`/hospital-advanced/icu-logs/${editingLog.id}`, {
          method: 'PATCH',
          organizationId: orgId,
          branchId,
          body: {
            ventilation_mode: ventilationMode.trim(),
            fio2_percent: parseNum(fio2, true),
            peep_cmh2o: parseNum(peep, true),
            tidal_volume_ml: parseNum(tidalVolume, true),
            respiratory_rate: parseNum(respRate, true),
            spo2_percent: parseNum(spo2, true),
            etco2_mmhg: parseNum(etco2, true),
            map_mmhg: parseNum(mapMmhg, true),
            notes: notes.trim() || null,
          },
        });
      }

      return apiRequest('/hospital-advanced/icu-logs', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          admission_id: admissionId,
          ventilation_mode: ventilationMode.trim(),
          fio2_percent: parseNum(fio2, false),
          peep_cmh2o: parseNum(peep, false),
          tidal_volume_ml: parseNum(tidalVolume, false),
          respiratory_rate: parseNum(respRate, false),
          spo2_percent: parseNum(spo2, false),
          etco2_mmhg: parseNum(etco2, false),
          map_mmhg: parseNum(mapMmhg, false),
          notes: notes.trim() || undefined,
        },
      });
    },
    onSuccess: () => {
      toast.success(
        editingLog
          ? 'Log pemantauan ICU & ventilator berhasil diperbarui.'
          : 'Log pemantauan ICU & ventilator berhasil dicatat.',
      );
      setFormError(null);
      setDrawerOpen(false);
      setEditingLog(null);
      setNotes('');
      void qc.invalidateQueries({ queryKey: ['hospital-advanced', orgId, branchId, 'icu'] });
    },
    onError: (e) => {
      const msg = describeApiError(e, 'Gagal menyimpan log ICU.');
      setFormError(msg);
      toast.error(msg);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/hospital-advanced/icu-logs/${id}`, {
        method: 'DELETE',
        organizationId: orgId,
        branchId,
      }),
    onSuccess: () => {
      toast.success('Log pemantauan ICU berhasil dihapus.');
      setDeleteTarget(null);
      void qc.invalidateQueries({ queryKey: ['hospital-advanced', orgId, branchId, 'icu'] });
    },
    onError: (e) => {
      toast.error(describeApiError(e, 'Gagal menghapus log ICU.'));
      setDeleteTarget(null);
    },
  });

  const openCreateDrawer = () => {
    setEditingLog(null);
    setFormError(null);
    setAdmissionId('');
    setVentilationMode('');
    setFio2('');
    setPeep('');
    setTidalVolume('');
    setRespRate('');
    setSpo2('');
    setEtco2('');
    setMapMmhg('');
    setNotes('');
    setDrawerOpen(true);
  };

  const openEditDrawer = (log: IcuLogItem) => {
    setEditingLog(log);
    setFormError(null);
    setAdmissionId(log.admission_id);
    setVentilationMode(log.ventilation_mode);
    setFio2(log.fio2_percent != null ? String(Number(log.fio2_percent)) : '');
    setPeep(log.peep_cmh2o != null ? String(Number(log.peep_cmh2o)) : '');
    setTidalVolume(log.tidal_volume_ml != null ? String(log.tidal_volume_ml) : '');
    setRespRate(log.respiratory_rate != null ? String(log.respiratory_rate) : '');
    setSpo2(log.spo2_percent != null ? String(Number(log.spo2_percent)) : '');
    setEtco2(log.etco2_mmhg != null ? String(Number(log.etco2_mmhg)) : '');
    setMapMmhg(log.map_mmhg != null ? String(Number(log.map_mmhg)) : '');
    setNotes(log.notes ?? '');
    setDrawerOpen(true);
  };

  return (
    <>
      <Panel
        title={`Log Pemantauan ICU & Ventilator (${icuFeed.totalItems})`}
        description="Parameter FiO2, PEEP, SpO2, EtCO2, dan MAP pasien rawat intensif."
        actions={
          canManage ? (
            <Button type="button" size="sm" onClick={openCreateDrawer} disabled={!branchId}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Catat Log ICU
            </Button>
          ) : undefined
        }
      >
        {icuFeed.isError ? (
          <ErrorState error={icuFeed.error} onRetry={() => void icuFeed.refetch()} />
        ) : icuFeed.items.length === 0 && !icuFeed.isLoading ? (
          <EmptyState
            icon={<Activity className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada log ICU / ventilator"
            description="Parameter FiO2, PEEP, SpO2, EtCO2, dan MAP pasien rawat intensif tercatat di sini."
            action={
              canManage ? (
                <Button type="button" size="sm" onClick={openCreateDrawer} disabled={!branchId}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Catat Log ICU
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="max-h-[32rem] space-y-2.5 overflow-y-auto pr-1">
            {icuFeed.items.map((log) => (
              <div key={log.id} className="rounded-xl border border-line bg-white p-4 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-ink">
                        Mode: {log.ventilation_mode}
                      </p>
                      <span className="font-mono text-ink-mute">
                        {formatDateTime(log.recorded_at)}
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-ink-soft">
                      FiO2: {log.fio2_percent ?? '—'}% · PEEP: {log.peep_cmh2o ?? '—'} · SpO2:{' '}
                      {log.spo2_percent ?? '—'}% · EtCO2: {log.etco2_mmhg ?? '—'}
                      {log.tidal_volume_ml != null ? ` · TV: ${log.tidal_volume_ml} mL` : ''}
                      {log.respiratory_rate != null ? ` · RR: ${log.respiratory_rate}/mnt` : ''}
                      {log.map_mmhg ? ` · MAP: ${log.map_mmhg}` : ''}
                    </p>
                    {log.notes && <p className="mt-1 text-ink-mute">{log.notes}</p>}
                  </div>
                  {canManage && (
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => openEditDrawer(log)}
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        Ubah
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-danger-600 hover:bg-danger-50 hover:text-danger-700"
                        onClick={() => setDeleteTarget(log)}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Hapus
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            ))}
            <InfiniteScrollSentinel
              hasNextPage={icuFeed.hasNextPage}
              isFetchingNextPage={icuFeed.isFetchingNextPage}
              onLoadMore={icuFeed.fetchNextPage}
              totalLoaded={icuFeed.items.length}
              totalItems={icuFeed.totalItems}
              endLabel="Seluruh log ICU ditampilkan"
            />
          </div>
        )}
      </Panel>

      <Drawer
        open={drawerOpen}
        onClose={() => {
          if (!saveMutation.isPending) {
            setDrawerOpen(false);
            setEditingLog(null);
            setFormError(null);
          }
        }}
        title={
          editingLog
            ? `Ubah Log ICU — ${editingLog.ventilation_mode}`
            : 'Catat Log Pemantauan ICU & Ventilator'
        }
        description="Catat atau perbarui parameter pemantauan intensif pasien ICU. Perubahan dan penghapusan dicatat dalam log audit."
        size="lg"
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={saveMutation.isPending}
              onClick={() => {
                setDrawerOpen(false);
                setEditingLog(null);
                setFormError(null);
              }}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="icu-log-drawer-form"
              loading={saveMutation.isPending}
              disabled={(!editingLog && !admissionId) || !ventilationMode.trim()}
            >
              {editingLog ? 'Simpan Perubahan' : 'Simpan Log ICU'}
            </Button>
          </>
        }
      >
        <form
          id="icu-log-drawer-form"
          noValidate
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
        >
          {formError && <Alert tone="danger">{formError}</Alert>}
          {!editingLog && (
            <Field label="Pasien Rawat Inap Aktif" htmlFor="icu-adm" required>
              <Select
                id="icu-adm"
                placeholder="Pilih pasien rawat inap aktif…"
                loading={admissionsQuery.isLoading}
                value={admissionId}
                options={activeAdmissionOptions}
                onChange={(e) => setAdmissionId(e.target.value)}
              />
            </Field>
          )}
          <Field label="Mode Ventilasi" htmlFor="icu-mode" required>
            <Input
              id="icu-mode"
              value={ventilationMode}
              onChange={(e) => setVentilationMode(e.target.value)}
              placeholder="Mis. CPAP / AC-VC / SIMV / Oksigen Kandang"
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="FiO2 (%)" htmlFor="icu-fio2">
              <Input
                id="icu-fio2"
                type="number"
                min={21}
                max={100}
                value={fio2}
                onChange={(e) => setFio2(e.target.value)}
                placeholder="Mis. 40"
              />
            </Field>
            <Field label="PEEP (cmH2O)" htmlFor="icu-peep">
              <Input
                id="icu-peep"
                type="number"
                min={0}
                max={30}
                value={peep}
                onChange={(e) => setPeep(e.target.value)}
                placeholder="Mis. 5"
              />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="SpO2 (%)" htmlFor="icu-spo2">
              <Input
                id="icu-spo2"
                type="number"
                min={0}
                max={100}
                value={spo2}
                onChange={(e) => setSpo2(e.target.value)}
                placeholder="Mis. 98"
              />
            </Field>
            <Field label="EtCO2 (mmHg)" htmlFor="icu-etco2">
              <Input
                id="icu-etco2"
                type="number"
                min={0}
                max={120}
                value={etco2}
                onChange={(e) => setEtco2(e.target.value)}
                placeholder="Mis. 35"
              />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Tidal Vol (mL)" htmlFor="icu-tv">
              <Input
                id="icu-tv"
                type="number"
                min={10}
                max={2000}
                value={tidalVolume}
                onChange={(e) => setTidalVolume(e.target.value)}
                placeholder="Opsional"
              />
            </Field>
            <Field label="Laju Napas (/mnt)" htmlFor="icu-rr">
              <Input
                id="icu-rr"
                type="number"
                min={1}
                max={120}
                value={respRate}
                onChange={(e) => setRespRate(e.target.value)}
                placeholder="Opsional"
              />
            </Field>
            <Field label="MAP (mmHg)" htmlFor="icu-map">
              <Input
                id="icu-map"
                type="number"
                min={0}
                max={300}
                value={mapMmhg}
                onChange={(e) => setMapMmhg(e.target.value)}
                placeholder="Opsional"
              />
            </Field>
          </div>
          <Field label="Catatan Observasi (opsional)" htmlFor="icu-notes">
            <Textarea
              id="icu-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Respons oksigenasi, kesadaran, atau penyesuaian ventilator…"
            />
          </Field>
        </form>
      </Drawer>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Hapus log ICU (${deleteTarget?.ventilation_mode ?? ''})?`}
        description="Log pemantauan ICU ini akan dihapus dari daftar, namun ringkasannya tetap tersimpan pada catatan audit."
        confirmLabel="Ya, Hapus"
        tone="danger"
        loading={deleteMutation.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
      />
    </>
  );
}
