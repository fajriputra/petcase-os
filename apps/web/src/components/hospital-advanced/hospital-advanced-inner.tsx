'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Activity, Droplets, Radio, Wrench } from 'lucide-react';
import { useState } from 'react';
import { InfiniteScrollSentinel } from '@/components/shared/infinite-scroll-sentinel';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { useServerInfiniteList } from '@/hooks/use-server-infinite-list';
import { useServerPagination } from '@/hooks/use-server-pagination';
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
  HospitalAdvancedInnerProps,
  IcuLogItem,
  ImagingStudyItem,
  LabDeviceMsgItem,
  MedicalEquipmentItem,
} from './hospital-advanced.types';

export function HospitalAdvancedInner({ orgId, branchId, canManage }: HospitalAdvancedInnerProps) {
  const qc = useQueryClient();
  const [tab, setTab] = useState<HospitalAdvancedTabId>('blood');

  const bloodPag = useServerPagination(10);
  const eqPag = useServerPagination(10);
  const imgPag = useServerPagination(10);
  const hl7Pag = useServerPagination(10);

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
        (await apiRequest<unknown>('/pets?page=1&page_size=100', { organizationId: orgId })).data,
      ),
  });

  const bloodQuery = useQuery({
    queryKey: ['hospital-advanced', orgId, branchId, 'blood', bloodPag.page, bloodPag.pageSize],
    enabled: Boolean(branchId) && tab === 'blood',
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const res = await apiRequest<BloodUnitItem[]>(
        `/hospital-advanced/blood-bank?page=${bloodPag.page}&page_size=${bloodPag.pageSize}`,
        { organizationId: orgId, branchId },
      );
      return { items: res.data ?? [], meta: res.meta };
    },
  });

  const icuFeed = useServerInfiniteList<IcuLogItem>({
    queryKey: ['hospital-advanced', orgId, branchId, 'icu'],
    enabled: Boolean(branchId) && tab === 'icu',
    pageSize: 15,
    fetchPage: async (page, pageSize) => {
      const res = await apiRequest<IcuLogItem[]>(
        `/hospital-advanced/icu-logs?page=${page}&page_size=${pageSize}`,
        { organizationId: orgId, branchId },
      );
      return { items: res.data ?? [], meta: res.meta };
    },
  });

  const eqQuery = useQuery({
    queryKey: ['hospital-advanced', orgId, branchId, 'equipments', eqPag.page, eqPag.pageSize],
    enabled: Boolean(branchId) && tab === 'equipment',
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const res = await apiRequest<MedicalEquipmentItem[]>(
        `/hospital-advanced/equipments?page=${eqPag.page}&page_size=${eqPag.pageSize}`,
        { organizationId: orgId, branchId },
      );
      return { items: res.data ?? [], meta: res.meta };
    },
  });

  const imagingQuery = useQuery({
    queryKey: ['hospital-advanced', orgId, branchId, 'imaging', imgPag.page, imgPag.pageSize],
    enabled: Boolean(branchId) && tab === 'imaging',
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const res = await apiRequest<ImagingStudyItem[]>(
        `/hospital-advanced/imaging-studies?page=${imgPag.page}&page_size=${imgPag.pageSize}`,
        { organizationId: orgId, branchId },
      );
      return { items: res.data ?? [], meta: res.meta };
    },
  });

  const hl7Query = useQuery({
    queryKey: ['hospital-advanced', orgId, branchId, 'hl7', hl7Pag.page, hl7Pag.pageSize],
    enabled: Boolean(branchId) && tab === 'hl7',
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const res = await apiRequest<LabDeviceMsgItem[]>(
        `/hospital-advanced/lab-device/messages?page=${hl7Pag.page}&page_size=${hl7Pag.pageSize}`,
        { organizationId: orgId, branchId },
      );
      return { items: res.data ?? [], meta: res.meta };
    },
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
  const bloodItems = bloodQuery.data?.items ?? [];
  const bloodMeta = bloodPag.resolveMeta(bloodQuery.data?.meta, bloodItems.length);
  const eqItems = eqQuery.data?.items ?? [];
  const eqMeta = eqPag.resolveMeta(eqQuery.data?.meta, eqItems.length);
  const imagingItems = imagingQuery.data?.items ?? [];
  const imagingMeta = imgPag.resolveMeta(imagingQuery.data?.meta, imagingItems.length);
  const hl7Items = hl7Query.data?.items ?? [];
  const hl7Meta = hl7Pag.resolveMeta(hl7Query.data?.meta, hl7Items.length);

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

          {bloodItems.length === 0 ? (
            <EmptyState
              icon={<Droplets className="h-5 w-5" aria-hidden="true" />}
              title="Belum ada stok kantong darah"
              description="Daftarkan kantong darah donor untuk kesiapan transfusi darurat ICU & bedah."
            />
          ) : (
            <div className="space-y-3">
              <div className="space-y-2">
                {bloodItems.map((u) => (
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
                    <Badge tone={u.status === 'AVAILABLE' ? 'ok' : 'neutral'}>
                      {formatEnumLabel(u.status)}
                    </Badge>
                  </div>
                ))}
              </div>
              <TablePagination
                currentPage={bloodMeta.currentPage}
                pageSize={bloodMeta.pageSize}
                totalItems={bloodMeta.totalItems}
                totalPages={bloodMeta.totalPages}
                onPageChange={bloodPag.setPage}
                onPageSizeChange={bloodPag.setPageSize}
              />
            </div>
          )}
        </Panel>
      )}

      {tab === 'icu' && (
        <Panel title={`Log Pemantauan ICU & Ventilator (${icuFeed.totalItems})`}>
          {icuFeed.items.length === 0 ? (
            <EmptyState
              icon={<Activity className="h-5 w-5" aria-hidden="true" />}
              title="Belum ada log ICU / ventilator"
              description="Parameter FiO2, PEEP, SpO2, EtCO2, dan MAP pasien rawat intensif tercatat di sini."
            />
          ) : (
            <div className="max-h-[32rem] space-y-2 overflow-y-auto pr-1">
              {icuFeed.items.map((log) => (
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

          <div className="space-y-3">
            <div className="space-y-2">
              {eqItems.map((eq) => (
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
            {eqItems.length > 0 && (
              <TablePagination
                currentPage={eqMeta.currentPage}
                pageSize={eqMeta.pageSize}
                totalItems={eqMeta.totalItems}
                totalPages={eqMeta.totalPages}
                onPageChange={eqPag.setPage}
                onPageSizeChange={eqPag.setPageSize}
              />
            )}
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

          <div className="space-y-3">
            <div className="space-y-2">
              {imagingItems.map((st) => (
                <div key={st.id} className="rounded-xl border border-line bg-white p-4 text-xs">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold text-ink">
                      {formatEnumLabel(st.modality)} · {st.body_part}
                    </p>
                    <Badge tone="forest">{st.study_instance_uid.slice(-10)}</Badge>
                  </div>
                  <p className="mt-1 text-ink-soft">
                    {st.impression ?? 'Menunggu laporan radiolog'} ·{' '}
                    {formatDateTime(st.performed_at)}
                  </p>
                </div>
              ))}
            </div>
            {imagingItems.length > 0 && (
              <TablePagination
                currentPage={imagingMeta.currentPage}
                pageSize={imagingMeta.pageSize}
                totalItems={imagingMeta.totalItems}
                totalPages={imagingMeta.totalPages}
                onPageChange={imgPag.setPage}
                onPageSizeChange={imgPag.setPageSize}
              />
            )}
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
                Parse &amp; Simpan HL7
              </Button>
            </div>
          )}

          <div className="space-y-3">
            <div className="space-y-2">
              {hl7Items.map((msg) => (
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
                        {r.parameter_code}: {r.result_value} {r.unit ?? ''} (
                        {formatEnumLabel(r.flag)})
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            {hl7Items.length > 0 && (
              <TablePagination
                currentPage={hl7Meta.currentPage}
                pageSize={hl7Meta.pageSize}
                totalItems={hl7Meta.totalItems}
                totalPages={hl7Meta.totalPages}
                onPageChange={hl7Pag.setPage}
                onPageSizeChange={hl7Pag.setPageSize}
              />
            )}
          </div>
        </Panel>
      )}
    </div>
  );
}
