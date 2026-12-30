'use client';

import { ClipboardCheck, History, Wrench } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Alert, EmptyState, ErrorState } from '@/components/ui/feedback';
import { CodeInput, DecimalUnitInput, Field, Input, Select, Textarea } from '@/components/ui/field';
import { Badge } from '@/components/ui/panel';
import { formatDateTime } from '@/lib/format';
import { CALIBRATION_RESULT_OPTIONS } from './hospital-advanced.constants';
import type { EquipmentCalibrationItem, MedicalEquipmentItem } from './hospital-advanced.types';

export interface EquipmentFormState {
  assetCode: string;
  eqName: string;
  eqCategory: string;
  serialNumber: string;
  manufacturer: string;
  intervalDays: string;
}

export function EquipmentFormDrawer({
  open,
  editingEq,
  error,
  isSaving,
  state,
  onChange,
  onClose,
  onSubmit,
}: {
  open: boolean;
  editingEq: MedicalEquipmentItem | null;
  error: string | null;
  isSaving: boolean;
  state: EquipmentFormState;
  onChange: <K extends keyof EquipmentFormState>(field: K, value: EquipmentFormState[K]) => void;
  onClose: () => void;
  onSubmit: () => void;
}) {
  const isSubmitDisabled =
    (Boolean(editingEq) && !state.assetCode.trim()) ||
    !state.eqName.trim() ||
    !state.eqCategory.trim();

  return (
    <Drawer
      open={open}
      onClose={() => {
        if (!isSaving) onClose();
      }}
      title={editingEq ? `Ubah Alat Medis — ${editingEq.asset_code}` : 'Tambah Alat Medis Baru'}
      description="Daftarkan perangkat medis cabang beserta interval kalibrasi berkala."
      size="lg"
      footer={
        <>
          <Button type="button" variant="ghost" disabled={isSaving} onClick={onClose}>
            Batal
          </Button>
          <Button
            type="submit"
            form="equipment-drawer-form"
            loading={isSaving}
            disabled={isSubmitDisabled}
          >
            <Wrench className="h-4 w-4" aria-hidden="true" />
            {editingEq ? 'Simpan Perubahan' : 'Simpan Alat Medis'}
          </Button>
        </>
      }
    >
      <form
        id="equipment-drawer-form"
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
      >
        {error && <Alert tone="danger">{error}</Alert>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label={editingEq ? 'Kode Aset' : 'Kode Aset (Opsional)'}
            htmlFor="eq-code"
            required={Boolean(editingEq)}
            hint={
              editingEq
                ? undefined
                : 'Kosongkan agar dibuat otomatis dari kategori alat (mis. EQ-VENT-001), atau isi nomor inventaris stiker klinik.'
            }
          >
            <CodeInput
              id="eq-code"
              mode="upper"
              value={state.assetCode}
              onValueChange={(v) => onChange('assetCode', v)}
              placeholder={editingEq ? 'Mis. EQ-VENT-001' : 'Otomatis jika dikosongkan'}
            />
          </Field>
          <Field label="Kategori" htmlFor="eq-cat" required>
            <Input
              id="eq-cat"
              value={state.eqCategory}
              onChange={(e) => onChange('eqCategory', e.target.value)}
              placeholder="Ventilator / Monitor ICU"
            />
          </Field>
        </div>
        <Field label="Nama Alat Medis" htmlFor="eq-name" required>
          <Input
            id="eq-name"
            value={state.eqName}
            onChange={(e) => onChange('eqName', e.target.value)}
            placeholder="Mis. Mindray Vet Monitor uMEC12"
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Produsen / Merek (opsional)" htmlFor="eq-mfg">
            <Input
              id="eq-mfg"
              value={state.manufacturer}
              onChange={(e) => onChange('manufacturer', e.target.value)}
              placeholder="Mis. Mindray / IDEXX"
            />
          </Field>
          <Field label="Nomor Seri (opsional)" htmlFor="eq-sn">
            <Input
              id="eq-sn"
              value={state.serialNumber}
              onChange={(e) => onChange('serialNumber', e.target.value)}
              placeholder="Nomor seri pabrik"
            />
          </Field>
        </div>
        <Field label="Interval Kalibrasi (hari)" htmlFor="eq-interval" required>
          <DecimalUnitInput
            id="eq-interval"
            unit="hari"
            maxDecimals={0}
            value={state.intervalDays}
            onValueChange={(v) => onChange('intervalDays', v)}
            placeholder="180"
          />
        </Field>
      </form>
    </Drawer>
  );
}

export interface CalibrationFormState {
  calibratedAt: string;
  technicianName: string;
  certificateNumber: string;
  resultStatus: 'PASS' | 'CONDITIONAL' | 'FAIL';
  calNotes: string;
}

export function RecordCalibrationDrawer({
  targetEq,
  error,
  isSaving,
  state,
  onChange,
  onClose,
  onSubmit,
}: {
  targetEq: MedicalEquipmentItem | null;
  error: string | null;
  isSaving: boolean;
  state: CalibrationFormState;
  onChange: <K extends keyof CalibrationFormState>(
    field: K,
    value: CalibrationFormState[K],
  ) => void;
  onClose: () => void;
  onSubmit: () => void;
}) {
  return (
    <Drawer
      open={Boolean(targetEq)}
      onClose={() => {
        if (!isSaving) onClose();
      }}
      title={`Catat Kalibrasi — ${targetEq?.name ?? ''}`}
      description={
        targetEq
          ? `Kode aset ${targetEq.asset_code} · Interval ${targetEq.calibration_interval_days} hari`
          : undefined
      }
      size="md"
      footer={
        <>
          <Button type="button" variant="ghost" disabled={isSaving} onClick={onClose}>
            Batal
          </Button>
          <Button
            type="submit"
            form="record-calibration-drawer-form"
            loading={isSaving}
            disabled={!state.calibratedAt || !state.technicianName.trim()}
          >
            <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
            Simpan Hasil Kalibrasi
          </Button>
        </>
      }
    >
      <form
        id="record-calibration-drawer-form"
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
      >
        {error && <Alert tone="danger">{error}</Alert>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Tanggal Kalibrasi" htmlFor="cal-date" required>
            <Input
              id="cal-date"
              type="date"
              value={state.calibratedAt}
              onChange={(e) => onChange('calibratedAt', e.target.value)}
            />
          </Field>
          <Field label="Status Hasil Kalibrasi" htmlFor="cal-status" required>
            <Select
              id="cal-status"
              value={state.resultStatus}
              options={CALIBRATION_RESULT_OPTIONS}
              onChange={(e) =>
                onChange('resultStatus', e.target.value as 'PASS' | 'CONDITIONAL' | 'FAIL')
              }
            />
          </Field>
        </div>
        <Field label="Nama Teknisi / Lembaga Kalibrasi" htmlFor="cal-tech" required>
          <Input
            id="cal-tech"
            value={state.technicianName}
            onChange={(e) => onChange('technicianName', e.target.value)}
            placeholder="Masukkan nama teknisi biomedis / balai kalibrasi"
          />
        </Field>
        <Field label="Nomor Sertifikat (opsional)" htmlFor="cal-cert">
          <Input
            id="cal-cert"
            value={state.certificateNumber}
            onChange={(e) => onChange('certificateNumber', e.target.value)}
            placeholder="Mis. CAL-2026-00912"
          />
        </Field>
        <Field label="Catatan Teknis (opsional)" htmlFor="cal-notes">
          <Textarea
            id="cal-notes"
            rows={3}
            value={state.calNotes}
            onChange={(e) => onChange('calNotes', e.target.value)}
            placeholder="Deviasi sensor, penggantian suku cadang, atau rekomendasi teknisi…"
          />
        </Field>
      </form>
    </Drawer>
  );
}

export function CalibrationHistoryDrawer({
  equipment,
  isLoading,
  isError,
  error,
  items,
  onRetry,
  onClose,
}: {
  equipment: MedicalEquipmentItem | null;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  items: EquipmentCalibrationItem[];
  onRetry: () => void;
  onClose: () => void;
}) {
  return (
    <Drawer
      open={Boolean(equipment)}
      onClose={onClose}
      title={`Riwayat Kalibrasi — ${equipment?.name ?? ''}`}
      description={
        equipment ? `Kode aset ${equipment.asset_code} · Catatan kalibrasi historis` : undefined
      }
      size="lg"
      footer={
        <Button type="button" variant="secondary" onClick={onClose}>
          Tutup
        </Button>
      }
    >
      {isLoading ? (
        <p className="text-sm text-ink-soft">Memuat riwayat kalibrasi…</p>
      ) : isError ? (
        <ErrorState error={error} onRetry={onRetry} />
      ) : items.length === 0 ? (
        <EmptyState
          compact
          icon={<History className="h-5 w-5" aria-hidden="true" />}
          title="Belum ada riwayat kalibrasi"
          description="Catat hasil kalibrasi pertama untuk alat medis ini."
        />
      ) : (
        <div className="space-y-3">
          {items.map((cal) => (
            <div key={cal.id} className="rounded-xl border border-line bg-paper/35 p-3.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-ink">Tanggal: {cal.calibrated_at}</span>
                  <Badge
                    tone={
                      cal.result_status === 'PASS'
                        ? 'ok'
                        : cal.result_status === 'CONDITIONAL'
                          ? 'warn'
                          : 'danger'
                    }
                  >
                    {cal.result_status}
                  </Badge>
                </div>
                <span className="font-mono text-[11px] text-ink-mute">
                  Jatuh tempo berikutnya: {cal.next_due_at}
                </span>
              </div>
              <p className="mt-1.5 text-ink-soft">
                Teknisi: <strong className="text-ink">{cal.technician_name}</strong>
                {cal.certificate_number ? ` · Sertifikat: ${cal.certificate_number}` : ''}
              </p>
              {cal.notes && <p className="mt-1 text-ink-mute">{cal.notes}</p>}
              <p className="mt-1 text-[11px] text-ink-mute">
                Dicatat pada {formatDateTime(cal.created_at)}
              </p>
            </div>
          ))}
        </div>
      )}
    </Drawer>
  );
}
