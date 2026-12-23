'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Activity, Droplets, Radio, Wrench } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { extractList } from '@/lib/extract-list';
import { formatDateTime, formatEnumLabel } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import {
  HOSPITAL_ADVANCED_TABS,
  type HospitalAdvancedTabId,
  IMAGING_MODALITY_OPTIONS,
  LAB_PROTOCOL_OPTIONS,
} from './hospital-advanced.constants';
import type {
  BloodUnitItem,
  IcuLogItem,
  ImagingStudyItem,
  LabDeviceMsgItem,
  MedicalEquipmentItem,
} from './hospital-advanced.types';

export function HospitalAdvancedInner({
  orgId,
  branchId,
  canManage,
}: {
  orgId: string;
  branchId: string | undefined;
  canManage: boolean;
}) {
  const qc = useQueryClient();
  const [tab, setTab] = useState<HospitalAdvancedTabId>('blood');

  // Blood bank form
  const [unitCode, setUnitCode] = useState('');
  const [bloodType, setBloodType] = useState('DEA 1.1+');
  const [speciesCode, setSpeciesCode] = useState('DOG');
  const [volumeMl, setVolumeMl] = useState('250');

  // Equipment form
  const [assetCode, setAssetCode] = useState('');
  const [eqName, setEqName] = useState('');
  const [eqCategory, setEqCategory] = useState('Ventilator / Monitor ICU');

  // Imaging form
  const [imgPetId, setImgPetId] = useState('');
  const [modality, setModality] = useState('XRAY');
  const [bodyPart, setBodyPart] = useState('');
  const [pacsUrl, setPacsUrl] = useState('');

  // HL7/ASTM ingest form
  const [deviceName, setDeviceName] = useState('IDEXX Catalyst One');
  const [protocol, setProtocol] = useState('HL7');
  const [rawPayload, setRawPayload] = useState(
    'OBX|1|NM|WBC^White Blood Cell||11.4|10^9/L|5.5-19.5|N\nOBX|2|NM|HGB^Hemoglobin||13.2|g/dL|9.3-15.3|N',
  );

  const petsQuery = useQuery({
    queryKey: ['patients', orgId, 'options'],
    queryFn: async () =>
      extractList<{ id: string; name: string }>(
        (await apiRequest<unknown>('/pets', { organizationId: orgId })).data,
      ),
  });

  const bloodQuery = useQuery({
    queryKey: ['hospital-advanced', orgId, branchId, 'blood'],
    enabled: Boolean(branchId) && tab === 'blood',
    queryFn: async () =>
      (
        await apiRequest<BloodUnitItem[]>('/hospital-advanced/blood-bank', {
          organizationId: orgId,
          branchId,
        })
      ).data,
  });

  const icuQuery = useQuery({
    queryKey: ['hospital-advanced', orgId, branchId, 'icu'],
    enabled: Boolean(branchId) && tab === 'icu',
    queryFn: async () =>
      (
        await apiRequest<IcuLogItem[]>('/hospital-advanced/icu-logs', {
          organizationId: orgId,
          branchId,
        })
      ).data,
  });

  const eqQuery = useQuery({
    queryKey: ['hospital-advanced', orgId, branchId, 'equipments'],
    enabled: Boolean(branchId) && tab === 'equipment',
    queryFn: async () =>
      (
        await apiRequest<MedicalEquipmentItem[]>('/hospital-advanced/equipments', {
          organizationId: orgId,
          branchId,
        })
      ).data,
  });

  const imagingQuery = useQuery({
    queryKey: ['hospital-advanced', orgId, branchId, 'imaging'],
    enabled: Boolean(branchId) && tab === 'imaging',
    queryFn: async () =>
      (
        await apiRequest<ImagingStudyItem[]>('/hospital-advanced/imaging-studies', {
          organizationId: orgId,
          branchId,
        })
      ).data,
  });

  const hl7Query = useQuery({
    queryKey: ['hospital-advanced', orgId, branchId, 'hl7'],
    enabled: Boolean(branchId) && tab === 'hl7',
    queryFn: async () =>
      (
        await apiRequest<LabDeviceMsgItem[]>('/hospital-advanced/lab-device/messages', {
          organizationId: orgId,
          branchId,
        })
      ).data,
  });

  const addBloodMutation = useMutation({
    mutationFn: () =>
      apiRequest('/hospital-advanced/blood-bank', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          unit_code: unitCode.trim(),
          species_code: speciesCode.trim(),
          blood_type: bloodType.trim(),
          component_type: 'Whole Blood',
          volume_ml: Number(volumeMl) || 250,
          expires_at: new Date(Date.now() + 30 * 86_400_000).toISOString(),
        },
      }),
    onSuccess: () => {
      toast.success('Unit kantong darah berhasil didaftarkan.');
      setUnitCode('');
      void qc.invalidateQueries({ queryKey: ['hospital-advanced', orgId, branchId, 'blood'] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal menambah unit darah.')),
  });

  const addEqMutation = useMutation({
    mutationFn: () =>
      apiRequest('/hospital-advanced/equipments', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          asset_code: assetCode.trim(),
          name: eqName.trim(),
          category: eqCategory.trim(),
          calibration_interval_days: 180,
        },
      }),
    onSuccess: () => {
      toast.success('Alat medis berhasil didaftarkan untuk jadwal kalibrasi.');
      setAssetCode('');
      setEqName('');
      void qc.invalidateQueries({ queryKey: ['hospital-advanced', orgId, branchId, 'equipments'] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal mendaftarkan alat medis.')),
  });

  const calibrateMutation = useMutation({
    mutationFn: (equipmentId: string) =>
      apiRequest(`/hospital-advanced/equipments/${equipmentId}/calibrations`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          calibrated_at: new Date().toISOString().slice(0, 10),
          technician_name: 'Teknisi Biomedis Terverifikasi',
          result_status: 'PASS',
        },
      }),
    onSuccess: () => {
      toast.success('Kalibrasi PASS tercatat dan jadwal berikutnya diperbarui.');
      void qc.invalidateQueries({ queryKey: ['hospital-advanced', orgId, branchId, 'equipments'] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal mencatat kalibrasi.')),
  });

  const addImagingMutation = useMutation({
    mutationFn: () =>
      apiRequest('/hospital-advanced/imaging-studies', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          pet_id: imgPetId,
          modality,
          body_part: bodyPart.trim(),
          pacs_viewer_url: pacsUrl.trim() || undefined,
        },
      }),
    onSuccess: () => {
      toast.success('Studi radiologi DICOM/PACS berhasil dicatat.');
      setBodyPart('');
      setPacsUrl('');
      void qc.invalidateQueries({ queryKey: ['hospital-advanced', orgId, branchId, 'imaging'] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal menambah studi radiologi.')),
  });

  const ingestHl7Mutation = useMutation({
    mutationFn: () =>
      apiRequest<LabDeviceMsgItem>('/hospital-advanced/lab-device/ingest', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          device_name: deviceName.trim(),
          protocol,
          raw_payload: rawPayload.trim(),
        },
      }),
    onSuccess: (res) => {
      toast.success(
        `Berhasil memparsing ${res.data.parsed_results.length} parameter dari alat lab.`,
      );
      void qc.invalidateQueries({ queryKey: ['hospital-advanced', orgId, branchId, 'hl7'] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal memparsing pesan HL7/ASTM.')),
  });

  const petOptions = (petsQuery.data ?? []).map((p) => ({ value: p.id, label: p.name }));

  return (
    <div className="space-y-5">
      <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
        {HOSPITAL_ADVANCED_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cn(
              'shrink-0 whitespace-nowrap rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors',
              tab === t.id
                ? 'border-forest-700 bg-forest-700 text-white'
                : 'border-line bg-white text-ink-soft hover:text-ink',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'blood' && (
        <Panel
          title="Bank Darah Veteriner"
          description="Inventaris kantong darah donor & transfusi."
        >
          {canManage && (
            <div className="mb-5 grid gap-3 rounded-xl border border-line bg-paper/35 p-4 sm:grid-cols-5">
              <Field label="Kode Kantong" htmlFor="bb-code">
                <Input
                  id="bb-code"
                  value={unitCode}
                  onChange={(e) => setUnitCode(e.target.value)}
                  placeholder="Mis. BB-DOG-001"
                />
              </Field>
              <Field label="Spesies" htmlFor="bb-sp">
                <Input
                  id="bb-sp"
                  value={speciesCode}
                  onChange={(e) => setSpeciesCode(e.target.value)}
                  placeholder="DOG / CAT"
                />
              </Field>
              <Field label="Golongan Darah" htmlFor="bb-type">
                <Input
                  id="bb-type"
                  value={bloodType}
                  onChange={(e) => setBloodType(e.target.value)}
                  placeholder="DEA 1.1+ / Tipe A / B"
                />
              </Field>
              <Field label="Volume (mL)" htmlFor="bb-vol">
                <Input
                  id="bb-vol"
                  type="number"
                  value={volumeMl}
                  onChange={(e) => setVolumeMl(e.target.value)}
                  placeholder="250"
                />
              </Field>
              <div className="flex items-end">
                <Button
                  type="button"
                  size="sm"
                  loading={addBloodMutation.isPending}
                  disabled={!unitCode.trim()}
                  iconLeft={<Droplets className="h-3.5 w-3.5" />}
                  onClick={() => addBloodMutation.mutate()}
                >
                  Simpan Unit
                </Button>
              </div>
            </div>
          )}

          {(bloodQuery.data ?? []).length === 0 ? (
            <EmptyState
              icon={<Droplets className="h-5 w-5" aria-hidden="true" />}
              title="Belum ada stok kantong darah"
              description="Daftarkan kantong darah donor untuk kesiapan transfusi darurat ICU & bedah."
            />
          ) : (
            <div className="space-y-2">
              {(bloodQuery.data ?? []).map((u) => (
                <div
                  key={u.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-white px-4 py-3 text-sm"
                >
                  <div>
                    <p className="font-mono text-xs font-semibold text-ink">
                      {u.unit_code} · {u.species_code} ({u.blood_type})
                    </p>
                    <p className="text-xs text-ink-soft">
                      {u.component_type} · {u.volume_ml} mL · Exp {formatDateTime(u.expires_at)}
                    </p>
                  </div>
                  <Badge tone={u.status === 'AVAILABLE' ? 'ok' : 'neutral'}>{u.status}</Badge>
                </div>
              ))}
            </div>
          )}
        </Panel>
      )}

      {tab === 'icu' && (
        <Panel title="Log Pemantauan ICU & Ventilator">
          {(icuQuery.data ?? []).length === 0 ? (
            <EmptyState
              icon={<Activity className="h-5 w-5" aria-hidden="true" />}
              title="Belum ada log ICU / ventilator"
              description="Parameter FiO2, PEEP, SpO2, EtCO2, dan MAP pasien rawat intensif tercatat di sini."
            />
          ) : (
            <div className="space-y-2">
              {(icuQuery.data ?? []).map((log) => (
                <div key={log.id} className="rounded-xl border border-line bg-white p-4 text-xs">
                  <p className="font-semibold text-ink">
                    Mode: {log.ventilation_mode} · {formatDateTime(log.recorded_at)}
                  </p>
                  <p className="mt-1 font-mono text-ink-soft">
                    FiO2: {log.fio2_percent ?? '—'}% · PEEP: {log.peep_cmh2o ?? '—'} · SpO2:{' '}
                    {log.spo2_percent ?? '—'}% · EtCO2: {log.etco2_mmhg ?? '—'}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Panel>
      )}

      {tab === 'equipment' && (
        <Panel title="Aset & Kalibrasi Alat Medis">
          {canManage && (
            <div className="mb-5 grid gap-3 rounded-xl border border-line bg-paper/35 p-4 sm:grid-cols-4">
              <Field label="Kode Aset" htmlFor="eq-code">
                <Input
                  id="eq-code"
                  value={assetCode}
                  onChange={(e) => setAssetCode(e.target.value)}
                  placeholder="Mis. EQ-VENT-01"
                />
              </Field>
              <Field label="Nama Alat Medis" htmlFor="eq-name">
                <Input
                  id="eq-name"
                  value={eqName}
                  onChange={(e) => setEqName(e.target.value)}
                  placeholder="Mis. Mindray Vet Monitor"
                />
              </Field>
              <Field label="Kategori" htmlFor="eq-cat">
                <Input
                  id="eq-cat"
                  value={eqCategory}
                  onChange={(e) => setEqCategory(e.target.value)}
                  placeholder="Ventilator / X-Ray / Analyzer"
                />
              </Field>
              <div className="flex items-end">
                <Button
                  type="button"
                  size="sm"
                  loading={addEqMutation.isPending}
                  disabled={!assetCode.trim() || !eqName.trim()}
                  iconLeft={<Wrench className="h-3.5 w-3.5" />}
                  onClick={() => addEqMutation.mutate()}
                >
                  Tambah Alat
                </Button>
              </div>
            </div>
          )}

          <div className="space-y-2">
            {(eqQuery.data ?? []).map((eq) => (
              <div
                key={eq.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-white px-4 py-3 text-sm"
              >
                <div>
                  <p className="font-semibold text-ink">
                    <span className="font-mono text-forest-800">{eq.asset_code}</span> · {eq.name}
                  </p>
                  <p className="text-xs text-ink-soft">
                    {formatEnumLabel(eq.category)} · Kalibrasi berikutnya:{' '}
                    {eq.next_calibration_due_at ?? 'Belum dijadwalkan'}
                  </p>
                </div>
                {canManage && (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => calibrateMutation.mutate(eq.id)}
                  >
                    Catat Kalibrasi PASS
                  </Button>
                )}
              </div>
            ))}
          </div>
        </Panel>
      )}

      {tab === 'imaging' && (
        <Panel title="Radiologi DICOM / PACS">
          {canManage && (
            <div className="mb-5 grid gap-3 rounded-xl border border-line bg-paper/35 p-4 sm:grid-cols-4">
              <Field label="Pasien" htmlFor="img-pet">
                <Select
                  id="img-pet"
                  value={imgPetId}
                  options={petOptions}
                  placeholder="Pilih pasien…"
                  onChange={(e) => setImgPetId(e.target.value)}
                />
              </Field>
              <Field label="Modalitas" htmlFor="img-mod">
                <Select
                  id="img-mod"
                  value={modality}
                  options={IMAGING_MODALITY_OPTIONS}
                  placeholder="Pilih modalitas…"
                  onChange={(e) => setModality(e.target.value)}
                />
              </Field>
              <Field label="Area Tubuh" htmlFor="img-body">
                <Input
                  id="img-body"
                  value={bodyPart}
                  onChange={(e) => setBodyPart(e.target.value)}
                  placeholder="Mis. Thorax Lateral"
                />
              </Field>
              <Field label="URL PACS Viewer (opsional)" htmlFor="img-url">
                <Input
                  id="img-url"
                  value={pacsUrl}
                  onChange={(e) => setPacsUrl(e.target.value)}
                  placeholder="https://pacs.klinik.id/study/…"
                />
              </Field>
              <div className="sm:col-span-4">
                <Button
                  type="button"
                  size="sm"
                  loading={addImagingMutation.isPending}
                  disabled={!imgPetId || !bodyPart.trim()}
                  iconLeft={<Radio className="h-3.5 w-3.5" />}
                  onClick={() => addImagingMutation.mutate()}
                >
                  Simpan Studi DICOM
                </Button>
              </div>
            </div>
          )}

          <div className="space-y-2">
            {(imagingQuery.data ?? []).map((st) => (
              <div key={st.id} className="rounded-xl border border-line bg-white p-4 text-xs">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-ink">
                    {st.modality} · {st.body_part}
                  </p>
                  <Badge tone="forest">{st.study_instance_uid.slice(-10)}</Badge>
                </div>
                <p className="mt-1 text-ink-soft">
                  {st.impression ?? 'Menunggu laporan radiolog'} · {formatDateTime(st.performed_at)}
                </p>
              </div>
            ))}
          </div>
        </Panel>
      )}

      {tab === 'hl7' && (
        <Panel
          title="Ingesti Pesan Perangkat Laboratorium (HL7 / ASTM)"
          description="Tempelkan payload mentah HL7 (segmen OBX) atau ASTM (frame R|) untuk parsing otomatis."
        >
          {canManage && (
            <div className="mb-5 space-y-3 rounded-xl border border-line bg-paper/35 p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Nama Perangkat Analyzer" htmlFor="hl7-dev">
                  <Input
                    id="hl7-dev"
                    value={deviceName}
                    onChange={(e) => setDeviceName(e.target.value)}
                    placeholder="Mis. IDEXX Catalyst One / Mindray BC-2800Vet"
                  />
                </Field>
                <Field label="Protokol" htmlFor="hl7-proto">
                  <Select
                    id="hl7-proto"
                    value={protocol}
                    options={LAB_PROTOCOL_OPTIONS}
                    placeholder="Pilih protokol…"
                    onChange={(e) => setProtocol(e.target.value)}
                  />
                </Field>
              </div>
              <Field label="Payload Mentah HL7 / ASTM" htmlFor="hl7-raw">
                <Textarea
                  id="hl7-raw"
                  rows={4}
                  value={rawPayload}
                  onChange={(e) => setRawPayload(e.target.value)}
                  placeholder="OBX|1|NM|WBC^White Blood Cell||11.4|10^9/L|5.5-19.5|N"
                />
              </Field>
              <Button
                type="button"
                size="sm"
                loading={ingestHl7Mutation.isPending}
                disabled={!deviceName.trim() || !rawPayload.trim()}
                onClick={() => ingestHl7Mutation.mutate()}
              >
                Parse & Simpan Pesan Perangkat
              </Button>
            </div>
          )}

          <div className="space-y-2">
            {(hl7Query.data ?? []).map((msg) => (
              <div key={msg.id} className="rounded-xl border border-line bg-white p-4 text-xs">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-ink">
                    {msg.device_name} ({msg.protocol})
                  </p>
                  <Badge tone="ok">{msg.parsed_results.length} parameter terbaca</Badge>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {msg.parsed_results.map((r, i) => (
                    <span
                      key={`${msg.id}-${i}`}
                      className="rounded-md border border-line bg-paper/50 px-2 py-0.5 font-mono"
                    >
                      {r.parameter_code}: {r.result_value} {r.unit ?? ''} ({r.flag})
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Panel>
      )}
    </div>
  );
}
