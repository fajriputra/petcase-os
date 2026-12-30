'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Activity, ClipboardList, Pencil, Plus, Stethoscope, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import type { ObservationTypeRow } from '@/components/catalogs/catalogs.types';
import { InfiniteScrollSentinel } from '@/components/shared/infinite-scroll-sentinel';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CheckboxField } from '@/components/ui/checkbox-field';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { Alert, EmptyState } from '@/components/ui/feedback';
import { CodeInput, DecimalUnitInput, Field, Input, Select } from '@/components/ui/field';
import { Panel } from '@/components/ui/panel';
import { useServerInfiniteList } from '@/hooks/use-server-infinite-list';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { formatDateTime, formatEnumLabel } from '@/lib/format';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import {
  DIAGNOSIS_CERTAINTY_LABELS,
  DIAGNOSIS_CERTAINTY_OPTIONS,
  ENCOUNTER_DIAGNOSIS_INITIAL,
  ENCOUNTER_OBSERVATION_EDIT_INITIAL,
  ENCOUNTER_OBSERVATION_INITIAL,
  ENCOUNTER_PROCEDURE_INITIAL,
} from './clinical.constants';
import {
  addEncounterDiagnosisSchema,
  addEncounterProcedureSchema,
  addObservationSchema,
  updateObservationSchema,
  type AddEncounterDiagnosisValues,
  type AddEncounterProcedureValues,
  type AddObservationValues,
  type UpdateObservationValues,
} from './clinical.schemas';
import type {
  DiagnosisCatalogOption,
  EncounterDetailPayload,
  EncounterDiagnosisItem,
  ObservationItem,
  ProcedureCatalogOption,
  ProcedureExecutionItem,
} from './clinical.types';
import {
  applyApiError,
  formatObservationDisplayValue,
  formatObservationNumericValue,
} from './clinical.utils';

interface EncounterClinicalItemsPanelProps {
  orgId: string;
  orgSlug?: string;
  branchId: string | undefined;
  encounter: EncounterDetailPayload;
  canDraft: boolean;
}

type DeleteTarget =
  | { kind: 'obs'; id: string; title: string; subtitle: string }
  | { kind: 'diag'; id: string; title: string; subtitle: string }
  | { kind: 'proc'; id: string; title: string; subtitle: string };

export function EncounterClinicalItemsPanel({
  orgId,
  orgSlug,
  branchId,
  encounter,
  canDraft,
}: EncounterClinicalItemsPanelProps) {
  const params = useParams<{ orgSlug?: string }>();
  const resolvedOrgSlug = orgSlug ?? params.orgSlug;
  const queryClient = useQueryClient();

  const [addingObs, setAddingObs] = useState(false);
  const [selectedObsTypeId, setSelectedObsTypeId] = useState('');
  const [editingObs, setEditingObs] = useState<ObservationItem | null>(null);
  const [obsDrawerError, setObsDrawerError] = useState<string | null>(null);

  const [addingDiag, setAddingDiag] = useState(false);
  const [editingDiag, setEditingDiag] = useState<EncounterDiagnosisItem | null>(null);
  const [diagDrawerError, setDiagDrawerError] = useState<string | null>(null);

  const [addingProc, setAddingProc] = useState(false);
  const [editingProc, setEditingProc] = useState<ProcedureExecutionItem | null>(null);
  const [procDrawerError, setProcDrawerError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [diagSearch, setDiagSearch] = useState('');
  const [procSearch, setProcSearch] = useState('');

  const obsAddForm = useZodForm(addObservationSchema, ENCOUNTER_OBSERVATION_INITIAL);
  const obsEditForm = useZodForm(updateObservationSchema, ENCOUNTER_OBSERVATION_EDIT_INITIAL);
  const diagForm = useZodForm(addEncounterDiagnosisSchema, ENCOUNTER_DIAGNOSIS_INITIAL);
  const procForm = useZodForm(addEncounterProcedureSchema, ENCOUNTER_PROCEDURE_INITIAL);

  const isLocked =
    encounter.status === 'FINALIZED' ||
    encounter.status === 'AMENDED' ||
    encounter.status === 'VOIDED';
  const isSameBranch = Boolean(branchId) && encounter.branch_id === branchId;
  const canEdit = !isLocked && canDraft && isSameBranch;

  // Infinite scroll server feeds untuk Observasi, Diagnosis, dan Prosedur
  const obsFeed = useServerInfiniteList<ObservationItem>({
    queryKey: ['encounters', orgId, encounter.id, 'observations'],
    pageSize: 10,
    fetchPage: async (page, pageSize) => {
      const res = await apiRequest<{ items: ObservationItem[] }>(
        `/encounters/${encounter.id}/observations?page=${page}&page_size=${pageSize}`,
        { organizationId: orgId, branchId },
      );
      return { items: res.data.items ?? [], meta: res.meta };
    },
  });

  const diagFeed = useServerInfiniteList<EncounterDiagnosisItem>({
    queryKey: ['encounters', orgId, encounter.id, 'diagnoses'],
    pageSize: 10,
    fetchPage: async (page, pageSize) => {
      const res = await apiRequest<{ items: EncounterDiagnosisItem[] }>(
        `/encounters/${encounter.id}/diagnoses?page=${page}&page_size=${pageSize}`,
        { organizationId: orgId, branchId },
      );
      return { items: res.data.items ?? [], meta: res.meta };
    },
  });

  const procFeed = useServerInfiniteList<ProcedureExecutionItem>({
    queryKey: ['encounters', orgId, encounter.id, 'procedures'],
    pageSize: 10,
    fetchPage: async (page, pageSize) => {
      const res = await apiRequest<{ items: ProcedureExecutionItem[] }>(
        `/encounters/${encounter.id}/procedures?page=${page}&page_size=${pageSize}`,
        { organizationId: orgId, branchId },
      );
      return { items: res.data.items ?? [], meta: res.meta };
    },
  });

  const diagDrawerOpen = (addingDiag || Boolean(editingDiag)) && canEdit;
  const procDrawerOpen = (addingProc || Boolean(editingProc)) && canEdit;

  const obsTypesQuery = useQuery({
    queryKey: ['catalogs', 'observation-types', orgId],
    enabled: addingObs && canEdit,
    staleTime: 60_000,
    retry: false,
    queryFn: async () => {
      const res = await apiRequest<unknown>('/catalogs/observation-types?page=1&page_size=100', {
        organizationId: orgId,
      });
      return extractList<ObservationTypeRow>(res.data);
    },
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

  // Katalog Diagnosis (server search)
  const diagCatalogQuery = useQuery({
    queryKey: ['catalogs', 'diagnoses', orgId, diagSearch],
    enabled: diagDrawerOpen,
    queryFn: async () => {
      const qs = new URLSearchParams({ page: '1', page_size: '30' });
      if (diagSearch.trim()) qs.set('q', diagSearch.trim());
      const res = await apiRequest<unknown>(`/catalogs/diagnoses?${qs.toString()}`, {
        organizationId: orgId,
      });
      return extractList<DiagnosisCatalogOption>(res.data);
    },
  });

  const diagCatalogOptions = useMemo(() => {
    const base = (diagCatalogQuery.data ?? []).map((item) => ({
      value: item.id,
      label: `${item.code} — ${item.display_name}`,
    }));
    if (editingDiag && !base.some((o) => o.value === editingDiag.diagnosis_id)) {
      return [
        {
          value: editingDiag.diagnosis_id,
          label: `${editingDiag.code} — ${editingDiag.display_name}`,
        },
        ...base,
      ];
    }
    return base;
  }, [diagCatalogQuery.data, editingDiag]);

  // Katalog Prosedur (server search opsional)
  const procCatalogQuery = useQuery({
    queryKey: ['catalogs', 'procedures', orgId, procSearch],
    enabled: procDrawerOpen,
    queryFn: async () => {
      const qs = new URLSearchParams({ page: '1', page_size: '30' });
      if (procSearch.trim()) qs.set('q', procSearch.trim());
      const res = await apiRequest<unknown>(`/catalogs/procedures?${qs.toString()}`, {
        organizationId: orgId,
      });
      return extractList<ProcedureCatalogOption>(res.data);
    },
  });

  const procCatalogItems = useMemo(
    () => (procCatalogQuery.data ?? []).filter((p) => p.is_active !== false),
    [procCatalogQuery.data],
  );

  const procCatalogOptions = useMemo(() => {
    const base = procCatalogItems.map((item) => ({
      value: item.id,
      label: `${item.code} — ${item.name}`,
    }));
    if (
      editingProc?.procedure_id &&
      !base.some((o) => o.value === editingProc.procedure_id)
    ) {
      return [
        {
          value: editingProc.procedure_id,
          label: editingProc.code ? `${editingProc.code} — ${editingProc.name}` : editingProc.name,
        },
        ...base,
      ];
    }
    return base;
  }, [procCatalogItems, editingProc]);

  const invalidateEncounter = () => {
    void queryClient.invalidateQueries({ queryKey: ['encounters', orgId, encounter.id] });
  };

  // --- Mutations: Observations ---
  const addObsMutation = useMutation({
    mutationFn: (values: AddObservationValues) =>
      apiRequest(`/encounters/${encounter.id}/observations`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          code: values.code.trim(),
          display_name: values.display_name.trim(),
          value: values.value?.trim() || undefined,
          value_text: values.value_text?.trim() || undefined,
          unit: values.unit?.trim() || undefined,
        },
      }),
    onMutate: () => setObsDrawerError(null),
    onSuccess: () => {
      toast.success('Observasi tanda vital ditambahkan.');
      obsAddForm.reset(ENCOUNTER_OBSERVATION_INITIAL);
      setSelectedObsTypeId('');
      setObsDrawerError(null);
      setAddingObs(false);
      invalidateEncounter();
    },
    onError: (err) => {
      const msg = applyApiError(
        err,
        obsAddForm.setFieldError,
        ['code', 'display_name', 'value', 'value_text', 'unit'],
        'Gagal mencatat observasi.',
      );
      setObsDrawerError(msg);
      toast.error(msg);
    },
  });

  const updateObsMutation = useMutation({
    mutationFn: ({ obsId, values }: { obsId: string; values: UpdateObservationValues }) =>
      apiRequest(`/encounters/${encounter.id}/observations/${obsId}`, {
        method: 'PATCH',
        organizationId: orgId,
        branchId,
        body: {
          display_name: values.display_name.trim(),
          value: values.value?.trim() ? values.value.trim() : null,
          value_text: values.value_text?.trim() ? values.value_text.trim() : null,
          unit: values.unit?.trim() ? values.unit.trim() : null,
        },
      }),
    onMutate: () => setObsDrawerError(null),
    onSuccess: () => {
      toast.success('Observasi tanda vital berhasil diperbarui.');
      setObsDrawerError(null);
      setEditingObs(null);
      invalidateEncounter();
    },
    onError: (err) => {
      const msg = applyApiError(
        err,
        obsEditForm.setFieldError,
        ['display_name', 'value', 'value_text', 'unit'],
        'Gagal memperbarui observasi.',
      );
      setObsDrawerError(msg);
      toast.error(msg);
    },
  });

  // --- Mutations: Diagnoses ---
  const saveDiagMutation = useMutation({
    mutationFn: (values: AddEncounterDiagnosisValues) => {
      if (editingDiag) {
        return apiRequest(`/encounters/${encounter.id}/diagnoses/${editingDiag.id}`, {
          method: 'PATCH',
          organizationId: orgId,
          branchId,
          body: {
            diagnosis_id: values.diagnosis_id,
            certainty: values.certainty,
            is_primary: values.is_primary,
            notes: values.notes?.trim() ? values.notes.trim() : null,
          },
        });
      }
      return apiRequest(`/encounters/${encounter.id}/diagnoses`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          diagnosis_id: values.diagnosis_id,
          certainty: values.certainty,
          is_primary: values.is_primary,
          notes: values.notes?.trim() || undefined,
        },
      });
    },
    onMutate: () => setDiagDrawerError(null),
    onSuccess: () => {
      toast.success(
        editingDiag
          ? 'Diagnosis berhasil diperbarui.'
          : 'Diagnosis berhasil ditambahkan ke rekam medis.',
      );
      diagForm.reset(ENCOUNTER_DIAGNOSIS_INITIAL);
      setDiagDrawerError(null);
      setAddingDiag(false);
      setEditingDiag(null);
      invalidateEncounter();
    },
    onError: (err) => {
      const msg = applyApiError(
        err,
        diagForm.setFieldError,
        ['diagnosis_id', 'certainty', 'is_primary', 'notes'],
        editingDiag ? 'Gagal memperbarui diagnosis.' : 'Gagal menambahkan diagnosis.',
      );
      setDiagDrawerError(msg);
      toast.error(msg);
    },
  });

  // --- Mutations: Procedures ---
  const saveProcMutation = useMutation({
    mutationFn: (values: AddEncounterProcedureValues) => {
      if (editingProc) {
        return apiRequest(`/encounters/${encounter.id}/procedures/${editingProc.id}`, {
          method: 'PATCH',
          organizationId: orgId,
          branchId,
          body: {
            procedure_id: values.procedure_id || null,
            code: values.code?.trim() ? values.code.trim() : null,
            name: values.name.trim(),
            notes: values.notes?.trim() ? values.notes.trim() : null,
          },
        });
      }
      return apiRequest(`/encounters/${encounter.id}/procedures`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          procedure_id: values.procedure_id || undefined,
          code: values.code?.trim() || undefined,
          name: values.name.trim(),
          notes: values.notes?.trim() || undefined,
        },
      });
    },
    onMutate: () => setProcDrawerError(null),
    onSuccess: () => {
      toast.success(
        editingProc
          ? 'Prosedur & tindakan berhasil diperbarui.'
          : 'Prosedur & tindakan berhasil dicatat.',
      );
      procForm.reset(ENCOUNTER_PROCEDURE_INITIAL);
      setProcDrawerError(null);
      setAddingProc(false);
      setEditingProc(null);
      invalidateEncounter();
    },
    onError: (err) => {
      const msg = applyApiError(
        err,
        procForm.setFieldError,
        ['procedure_id', 'code', 'name', 'notes'],
        editingProc ? 'Gagal memperbarui prosedur.' : 'Gagal mencatat prosedur.',
      );
      setProcDrawerError(msg);
      toast.error(msg);
    },
  });

  // --- Mutation: Delete Sub-Item ---
  const deleteMutation = useMutation({
    mutationFn: (target: DeleteTarget) => {
      const segment =
        target.kind === 'obs'
          ? 'observations'
          : target.kind === 'diag'
            ? 'diagnoses'
            : 'procedures';
      return apiRequest(`/encounters/${encounter.id}/${segment}/${target.id}`, {
        method: 'DELETE',
        organizationId: orgId,
        branchId,
      });
    },
    onSuccess: (_res, target) => {
      const label =
        target.kind === 'obs'
          ? 'Observasi tanda vital'
          : target.kind === 'diag'
            ? 'Diagnosis'
            : 'Prosedur';
      toast.success(`${label} berhasil dihapus.`);
      setDeleteTarget(null);
      invalidateEncounter();
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal menghapus item klinis.'));
    },
  });

  // --- Drawer Openers ---
  const openAddObsDrawer = () => {
    obsAddForm.reset(ENCOUNTER_OBSERVATION_INITIAL);
    setSelectedObsTypeId('');
    setObsDrawerError(null);
    setEditingObs(null);
    setAddingObs(true);
  };

  const openEditObsDrawer = (item: ObservationItem) => {
    obsEditForm.reset({
      display_name: item.display_name,
      value: formatObservationNumericValue(item.value),
      value_text: item.value_text ?? '',
      unit: item.unit ?? '',
    });
    setObsDrawerError(null);
    setAddingObs(false);
    setEditingObs(item);
  };

  const openAddDiagDrawer = () => {
    diagForm.reset(ENCOUNTER_DIAGNOSIS_INITIAL);
    setDiagSearch('');
    setDiagDrawerError(null);
    setEditingDiag(null);
    setAddingDiag(true);
  };

  const openEditDiagDrawer = (item: EncounterDiagnosisItem) => {
    const validCertainties = ['DIFFERENTIAL', 'WORKING', 'CONFIRMED', 'RULED_OUT'] as const;
    const certainty = validCertainties.includes(
      item.certainty as AddEncounterDiagnosisValues['certainty'],
    )
      ? (item.certainty as AddEncounterDiagnosisValues['certainty'])
      : 'WORKING';
    diagForm.reset({
      diagnosis_id: item.diagnosis_id,
      certainty,
      is_primary: item.is_primary,
      notes: item.notes ?? '',
    });
    setDiagSearch('');
    setDiagDrawerError(null);
    setAddingDiag(false);
    setEditingDiag(item);
  };

  const openAddProcDrawer = () => {
    procForm.reset(ENCOUNTER_PROCEDURE_INITIAL);
    setProcSearch('');
    setProcDrawerError(null);
    setEditingProc(null);
    setAddingProc(true);
  };

  const openEditProcDrawer = (item: ProcedureExecutionItem) => {
    procForm.reset({
      procedure_id: item.procedure_id ?? '',
      code: item.code ?? '',
      name: item.name,
      notes: item.notes ?? '',
    });
    setProcSearch('');
    setProcDrawerError(null);
    setAddingProc(false);
    setEditingProc(item);
  };

  return (
    <div className="space-y-6">
      {/* 1. Observasi & Tanda Vital */}
      <div>
        <Panel
          title={`Observasi & tanda vital (${obsFeed.totalItems})`}
          description="Catat suhu rektal, frekuensi nadi, respirasi, atau tanda vital lainnya."
          actions={
            canEdit ? (
              <Button type="button" size="sm" variant="secondary" onClick={openAddObsDrawer}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Tambah observasi
              </Button>
            ) : undefined
          }
        >
          {obsFeed.isLoading ? (
            <p className="text-sm text-ink-soft">Memuat observasi tanda vital…</p>
          ) : obsFeed.items.length === 0 ? (
            <EmptyState
              compact
              icon={<Activity className="h-5 w-5" aria-hidden="true" />}
              title="Belum ada tanda vital"
              description="Tambahkan pengukuran suhu, nadi, napas, atau tanda klinis lainnya."
            />
          ) : (
            <div className="max-h-[360px] space-y-2 overflow-y-auto pr-1">
              {obsFeed.items.map((o) => {
                const displayVal = formatObservationDisplayValue(o.value, o.value_text);
                return (
                  <div
                    key={o.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-white px-3.5 py-2.5 text-sm"
                  >
                    <div className="min-w-0">
                      <span className="font-medium text-ink">{o.display_name}</span>
                      <span className="ml-2 font-mono text-xs text-ink-mute">{o.code}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="text-right">
                        <span className="font-mono font-semibold text-forest-800">
                          {displayVal}
                          {o.unit ? ` ${o.unit}` : ''}
                        </span>
                        <div className="text-[11px] text-ink-mute">
                          {formatDateTime(o.observed_at)}
                        </div>
                      </div>
                      {canEdit && (
                        <div className="flex items-center gap-1 border-l border-line pl-2.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-8 px-2 text-xs"
                            onClick={() => openEditObsDrawer(o)}
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            Ubah
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-8 px-2 text-xs text-danger-600 hover:bg-danger-50 hover:text-danger-700"
                            onClick={() =>
                              setDeleteTarget({
                                kind: 'obs',
                                id: o.id,
                                title: 'Hapus observasi tanda vital?',
                                subtitle: `Observasi "${o.display_name} (${o.code})" akan dihapus dari kunjungan klinis ini.`,
                              })
                            }
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Hapus
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
              <InfiniteScrollSentinel
                hasNextPage={obsFeed.hasNextPage}
                isFetchingNextPage={obsFeed.isFetchingNextPage}
                onLoadMore={obsFeed.fetchNextPage}
                totalLoaded={obsFeed.items.length}
                totalItems={obsFeed.totalItems}
                endLabel="Seluruh observasi ditampilkan"
              />
            </div>
          )}
        </Panel>
      </div>

      {/* 2. Diagnosis */}
      <Panel
        title={`Diagnosis (${diagFeed.totalItems})`}
        description="Pilih diagnosis dari katalog klinis beserta tingkat kepastiannya."
        actions={
          canEdit ? (
            <Button type="button" size="sm" variant="secondary" onClick={openAddDiagDrawer}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Tambah diagnosis
            </Button>
          ) : undefined
        }
      >
        {diagFeed.isLoading ? (
          <p className="text-sm text-ink-soft">Memuat daftar diagnosis…</p>
        ) : diagFeed.items.length === 0 ? (
          <EmptyState
            compact
            icon={<Stethoscope className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada diagnosis"
            description="Tambahkan diagnosis kerja, dugaan, atau terkonfirmasi dari katalog."
          />
        ) : (
          <div className="max-h-[360px] space-y-2 overflow-y-auto pr-1">
            {diagFeed.items.map((d) => (
              <div
                key={d.id}
                className="rounded-lg border border-line bg-white px-3.5 py-2.5 text-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-ink">
                    <strong className="font-mono text-xs text-forest-800">{d.code}</strong> ·{' '}
                    {d.display_name}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {d.is_primary && <Badge tone="forest">Utama</Badge>}
                      <Badge
                        tone={
                          d.certainty === 'CONFIRMED'
                            ? 'ok'
                            : d.certainty === 'RULED_OUT'
                              ? 'neutral'
                              : 'warn'
                        }
                      >
                        {DIAGNOSIS_CERTAINTY_LABELS[d.certainty] ?? formatEnumLabel(d.certainty)}
                      </Badge>
                    </div>
                    {canEdit && (
                      <div className="flex items-center gap-1 border-l border-line pl-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-8 px-2 text-xs"
                          onClick={() => openEditDiagDrawer(d)}
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          Ubah
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-8 px-2 text-xs text-danger-600 hover:bg-danger-50 hover:text-danger-700"
                          onClick={() =>
                            setDeleteTarget({
                              kind: 'diag',
                              id: d.id,
                              title: 'Hapus diagnosis dari kunjungan?',
                              subtitle: `Diagnosis "${d.code} · ${d.display_name}" akan dihapus dari catatan kunjungan ini.`,
                            })
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Hapus
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
                {d.notes && <p className="mt-1 text-xs text-ink-soft">{d.notes}</p>}
              </div>
            ))}
            <InfiniteScrollSentinel
              hasNextPage={diagFeed.hasNextPage}
              isFetchingNextPage={diagFeed.isFetchingNextPage}
              onLoadMore={diagFeed.fetchNextPage}
              totalLoaded={diagFeed.items.length}
              totalItems={diagFeed.totalItems}
              endLabel="Seluruh diagnosis ditampilkan"
            />
          </div>
        )}
      </Panel>

      {/* 3. Prosedur & Tindakan */}
      <Panel
        title={`Prosedur & tindakan (${procFeed.totalItems})`}
        description="Catat tindakan klinis dari katalog prosedur atau masukkan manual."
        actions={
          canEdit ? (
            <Button type="button" size="sm" variant="secondary" onClick={openAddProcDrawer}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Tambah prosedur
            </Button>
          ) : undefined
        }
      >
        {procFeed.isLoading ? (
          <p className="text-sm text-ink-soft">Memuat daftar prosedur…</p>
        ) : procFeed.items.length === 0 ? (
          <EmptyState
            compact
            icon={<ClipboardList className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada prosedur"
            description="Catat prosedur medis atau tindakan perawatan yang telah dilakukan."
          />
        ) : (
          <div className="max-h-[360px] space-y-2 overflow-y-auto pr-1">
            {procFeed.items.map((p) => (
              <div
                key={p.id}
                className="rounded-lg border border-line bg-white px-3.5 py-2.5 text-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-medium text-ink">
                    {p.code && (
                      <span className="mr-1.5 font-mono text-xs text-forest-800">{p.code}</span>
                    )}
                    {p.name}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {p.performed_at && (
                      <span className="text-[11px] text-ink-mute">
                        {formatDateTime(p.performed_at)}
                      </span>
                    )}
                    {canEdit && (
                      <div className="flex items-center gap-1 border-l border-line pl-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-8 px-2 text-xs"
                          onClick={() => openEditProcDrawer(p)}
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          Ubah
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-8 px-2 text-xs text-danger-600 hover:bg-danger-50 hover:text-danger-700"
                          onClick={() =>
                            setDeleteTarget({
                              kind: 'proc',
                              id: p.id,
                              title: 'Hapus prosedur dari kunjungan?',
                              subtitle: `Prosedur "${p.name}" akan dihapus dari catatan kunjungan ini.`,
                            })
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Hapus
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
                {p.notes && <p className="mt-1 text-xs text-ink-soft">{p.notes}</p>}
              </div>
            ))}
            <InfiniteScrollSentinel
              hasNextPage={procFeed.hasNextPage}
              isFetchingNextPage={procFeed.isFetchingNextPage}
              onLoadMore={procFeed.fetchNextPage}
              totalLoaded={procFeed.items.length}
              totalItems={procFeed.totalItems}
              endLabel="Seluruh prosedur ditampilkan"
            />
          </div>
        )}
      </Panel>

      {/* Drawer Tambah Observasi */}
      <Drawer
        open={addingObs && canEdit}
        onClose={() => {
          if (!addObsMutation.isPending) {
            setObsDrawerError(null);
            setAddingObs(false);
          }
        }}
        title="Tambah Observasi & Tanda Vital"
        description="Catat hasil pengukuran tanda vital atau parameter pemeriksaan fisik pasien."
        size="md"
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={addObsMutation.isPending}
              onClick={() => {
                setObsDrawerError(null);
                setAddingObs(false);
              }}
            >
              Batal
            </Button>
            <Button type="submit" form="encounter-obs-add-form" loading={addObsMutation.isPending}>
              Simpan Observasi
            </Button>
          </>
        }
      >
        <form
          id="encounter-obs-add-form"
          noValidate
          onSubmit={obsAddForm.handleSubmit((v) => addObsMutation.mutate(v))}
          className="space-y-4"
        >
          {obsDrawerError && <Alert tone="danger">{obsDrawerError}</Alert>}
          <Field
            label="Tipe observasi standar (Opsional)"
            htmlFor="obs-type-picker"
            hint="Pilih dari katalog untuk mengisi kode, nama parameter, dan satuan secara otomatis."
          >
            <Select
              id="obs-type-picker"
              placeholder="Pilih parameter tanda vital dari katalog…"
              value={selectedObsTypeId}
              options={obsTypeOptions}
              loading={obsTypesQuery.isLoading}
              onChange={(e) => {
                const nextId = e.target.value;
                setSelectedObsTypeId(nextId);
                const found = activeObsTypes.find((t) => t.id === nextId);
                if (found) {
                  obsAddForm.setValue('code', found.code);
                  obsAddForm.setValue('display_name', found.display_name);
                  obsAddForm.setValue('unit', found.default_unit ?? '');
                }
              }}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Kode parameter"
              htmlFor="obs-code"
              required
              error={obsAddForm.errors.code}
            >
              <CodeInput
                id="obs-code"
                mode="upper"
                placeholder="Contoh: TEMP_C"
                invalid={Boolean(obsAddForm.errors.code)}
                value={obsAddForm.values.code}
                onValueChange={(v) => obsAddForm.setValue('code', v)}
              />
            </Field>
            <Field
              label="Nama parameter"
              htmlFor="obs-name"
              required
              error={obsAddForm.errors.display_name}
            >
              <Input
                id="obs-name"
                placeholder="Contoh: Suhu Rektal"
                invalid={Boolean(obsAddForm.errors.display_name)}
                value={obsAddForm.values.display_name}
                onChange={(e) => obsAddForm.setValue('display_name', e.target.value)}
              />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nilai numerik" htmlFor="obs-val" error={obsAddForm.errors.value}>
              <DecimalUnitInput
                id="obs-val"
                allowNegative
                maxDecimals={4}
                unit={obsAddForm.values.unit?.trim() || undefined}
                placeholder="38.5"
                invalid={Boolean(obsAddForm.errors.value)}
                value={obsAddForm.values.value ?? ''}
                onValueChange={(v) => obsAddForm.setValue('value', v)}
              />
            </Field>
            <Field label="Satuan" htmlFor="obs-unit" error={obsAddForm.errors.unit}>
              <Input
                id="obs-unit"
                placeholder="C / bpm / kg"
                value={obsAddForm.values.unit ?? ''}
                onChange={(e) => obsAddForm.setValue('unit', e.target.value)}
              />
            </Field>
          </div>
          <Field
            label="Nilai teks / keterangan (opsional)"
            htmlFor="obs-val-text"
            error={obsAddForm.errors.value_text}
          >
            <Input
              id="obs-val-text"
              placeholder="Contoh: Normal / Mukosa merah muda"
              value={obsAddForm.values.value_text ?? ''}
              onChange={(e) => obsAddForm.setValue('value_text', e.target.value)}
            />
          </Field>
        </form>
      </Drawer>

      {/* Drawer Ubah Observasi */}
      <Drawer
        open={Boolean(editingObs) && canEdit}
        onClose={() => {
          if (!updateObsMutation.isPending) {
            setObsDrawerError(null);
            setEditingObs(null);
          }
        }}
        title="Ubah Observasi & Tanda Vital"
        description={
          editingObs
            ? `Memperbarui parameter ${editingObs.code} pada kunjungan klinis ini.`
            : undefined
        }
        size="md"
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={updateObsMutation.isPending}
              onClick={() => {
                setObsDrawerError(null);
                setEditingObs(null);
              }}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="encounter-obs-edit-form"
              loading={updateObsMutation.isPending}
            >
              Simpan Perubahan
            </Button>
          </>
        }
      >
        <form
          id="encounter-obs-edit-form"
          noValidate
          onSubmit={obsEditForm.handleSubmit((v) => {
            if (editingObs) {
              updateObsMutation.mutate({ obsId: editingObs.id, values: v });
            }
          })}
          className="space-y-4"
        >
          {obsDrawerError && <Alert tone="danger">{obsDrawerError}</Alert>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Kode parameter" htmlFor="obs-edit-code">
              <Input id="obs-edit-code" value={editingObs?.code ?? ''} disabled />
            </Field>
            <Field
              label="Nama parameter"
              htmlFor="obs-edit-name"
              required
              error={obsEditForm.errors.display_name}
            >
              <Input
                id="obs-edit-name"
                placeholder="Contoh: Suhu Rektal"
                invalid={Boolean(obsEditForm.errors.display_name)}
                value={obsEditForm.values.display_name}
                onChange={(e) => obsEditForm.setValue('display_name', e.target.value)}
              />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nilai numerik" htmlFor="obs-edit-val" error={obsEditForm.errors.value}>
              <DecimalUnitInput
                id="obs-edit-val"
                allowNegative
                maxDecimals={4}
                unit={obsEditForm.values.unit?.trim() || undefined}
                placeholder="38.5"
                invalid={Boolean(obsEditForm.errors.value)}
                value={obsEditForm.values.value ?? ''}
                onValueChange={(v) => obsEditForm.setValue('value', v)}
              />
            </Field>
            <Field label="Satuan" htmlFor="obs-edit-unit" error={obsEditForm.errors.unit}>
              <Input
                id="obs-edit-unit"
                placeholder="C / bpm / kg"
                value={obsEditForm.values.unit ?? ''}
                onChange={(e) => obsEditForm.setValue('unit', e.target.value)}
              />
            </Field>
          </div>
          <Field
            label="Nilai teks / keterangan (opsional)"
            htmlFor="obs-edit-val-text"
            error={obsEditForm.errors.value_text}
          >
            <Input
              id="obs-edit-val-text"
              placeholder="Contoh: Normal / Mukosa merah muda"
              value={obsEditForm.values.value_text ?? ''}
              onChange={(e) => obsEditForm.setValue('value_text', e.target.value)}
            />
          </Field>
        </form>
      </Drawer>

      {/* Drawer Tambah / Ubah Diagnosis */}
      <Drawer
        open={diagDrawerOpen}
        onClose={() => {
          if (!saveDiagMutation.isPending) {
            setDiagDrawerError(null);
            setAddingDiag(false);
            setEditingDiag(null);
          }
        }}
        title={editingDiag ? 'Ubah Diagnosis Klinis' : 'Tambah Diagnosis Klinis'}
        description={
          editingDiag
            ? 'Perbarui katalog diagnosis, tingkat kepastian, status utama, atau catatan klinis.'
            : 'Pilih diagnosis terstandar dari katalog master dan tentukan tingkat kepastiannya.'
        }
        size="md"
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={saveDiagMutation.isPending}
              onClick={() => {
                setDiagDrawerError(null);
                setAddingDiag(false);
                setEditingDiag(null);
              }}
            >
              Batal
            </Button>
            <Button type="submit" form="encounter-diag-form" loading={saveDiagMutation.isPending}>
              {editingDiag ? 'Simpan Perubahan' : 'Simpan Diagnosis'}
            </Button>
          </>
        }
      >
        <form
          id="encounter-diag-form"
          noValidate
          onSubmit={diagForm.handleSubmit((v) => saveDiagMutation.mutate(v))}
          className="space-y-4"
        >
          {diagDrawerError && <Alert tone="danger">{diagDrawerError}</Alert>}
          <div>
            <Field
              label="Katalog Diagnosis"
              htmlFor="diagnosis_id"
              required
              error={diagForm.errors.diagnosis_id}
            >
              <Select
                id="diagnosis_id"
                placeholder="Pilih diagnosis dari katalog…"
                searchPlaceholder="Ketik kode atau nama diagnosis…"
                invalid={Boolean(diagForm.errors.diagnosis_id)}
                value={diagForm.values.diagnosis_id}
                options={diagCatalogOptions}
                loading={diagCatalogQuery.isLoading}
                onSearchChange={setDiagSearch}
                onChange={(e) => diagForm.setValue('diagnosis_id', e.target.value)}
              />
            </Field>
            {resolvedOrgSlug && (
              <p className="mt-1.5 text-xs text-ink-soft">
                Belum menemukan diagnosis? Tambahkan di{' '}
                <Link
                  href={`/org/${resolvedOrgSlug}/settings/catalogs/diagnoses`}
                  className="font-medium text-forest-700 underline underline-offset-2 hover:text-forest-800"
                >
                  Katalog Master → Katalog Diagnosis
                </Link>
              </p>
            )}
          </div>

          <Field label="Tingkat kepastian" htmlFor="certainty" error={diagForm.errors.certainty}>
            <Select
              id="certainty"
              value={diagForm.values.certainty}
              options={DIAGNOSIS_CERTAINTY_OPTIONS}
              onChange={(e) =>
                diagForm.setValue(
                  'certainty',
                  e.target.value as AddEncounterDiagnosisValues['certainty'],
                )
              }
            />
          </Field>

          <Field label="Catatan (opsional)" htmlFor="diag-notes" error={diagForm.errors.notes}>
            <Input
              id="diag-notes"
              placeholder="Keterangan klinis tambahan…"
              value={diagForm.values.notes ?? ''}
              onChange={(e) => diagForm.setValue('notes', e.target.value)}
            />
          </Field>

          <div className="rounded-lg border border-line bg-paper/40 px-3.5 py-2.5">
            <CheckboxField
              name="is_primary"
              label="Jadikan diagnosis utama"
              checked={diagForm.values.is_primary}
              onChange={(e) => diagForm.setValue('is_primary', e.target.checked)}
            />
          </div>
        </form>
      </Drawer>

      {/* Drawer Tambah / Ubah Prosedur */}
      <Drawer
        open={procDrawerOpen}
        onClose={() => {
          if (!saveProcMutation.isPending) {
            setProcDrawerError(null);
            setAddingProc(false);
            setEditingProc(null);
          }
        }}
        title={editingProc ? 'Ubah Prosedur & Tindakan' : 'Tambah Prosedur & Tindakan'}
        description={
          editingProc
            ? 'Perbarui detail prosedur atau catatan pelaksanaan tindakan klinis.'
            : 'Pilih tindakan dari Katalog Prosedur atau tulis nama tindakan secara manual.'
        }
        size="md"
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={saveProcMutation.isPending}
              onClick={() => {
                setProcDrawerError(null);
                setAddingProc(false);
                setEditingProc(null);
              }}
            >
              Batal
            </Button>
            <Button type="submit" form="encounter-proc-form" loading={saveProcMutation.isPending}>
              {editingProc ? 'Simpan Perubahan' : 'Simpan Prosedur'}
            </Button>
          </>
        }
      >
        <form
          id="encounter-proc-form"
          noValidate
          onSubmit={procForm.handleSubmit((v) => saveProcMutation.mutate(v))}
          className="space-y-4"
        >
          {procDrawerError && <Alert tone="danger">{procDrawerError}</Alert>}
          <div>
            <Field label="Katalog Prosedur (opsional)" htmlFor="procedure_id">
              <Select
                id="procedure_id"
                placeholder="Cari katalog prosedur…"
                searchPlaceholder="Ketik kode atau nama prosedur…"
                value={procForm.values.procedure_id ?? ''}
                options={procCatalogOptions}
                loading={procCatalogQuery.isLoading}
                onSearchChange={setProcSearch}
                onChange={(e) => {
                  const selectedId = e.target.value;
                  procForm.setValue('procedure_id', selectedId);
                  const found = procCatalogItems.find((p) => p.id === selectedId);
                  if (found) {
                    procForm.setValue('code', found.code);
                    procForm.setValue('name', found.name);
                  }
                }}
              />
            </Field>
            {resolvedOrgSlug && (
              <p className="mt-1.5 text-xs text-ink-soft">
                Belum menemukan prosedur? Tambahkan di{' '}
                <Link
                  href={`/org/${resolvedOrgSlug}/settings/catalogs/procedures`}
                  className="font-medium text-forest-700 underline underline-offset-2 hover:text-forest-800"
                >
                  Katalog Master → Katalog Prosedur
                </Link>
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Kode (opsional)" htmlFor="proc-code" error={procForm.errors.code}>
              <CodeInput
                id="proc-code"
                mode="upper"
                placeholder="Mis. PROC-IV"
                value={procForm.values.code ?? ''}
                onValueChange={(v) => procForm.setValue('code', v)}
              />
            </Field>
            <div className="sm:col-span-2">
              <Field
                label="Nama prosedur / tindakan"
                htmlFor="name"
                required
                error={procForm.errors.name}
              >
                <Input
                  id="name"
                  placeholder="Contoh: Terapi cairan IV / Pembersihan luka"
                  invalid={Boolean(procForm.errors.name)}
                  value={procForm.values.name}
                  onChange={(e) => procForm.setValue('name', e.target.value)}
                  onBlur={() => procForm.blur('name')}
                />
              </Field>
            </div>
          </div>

          <Field
            label="Catatan tindakan (opsional)"
            htmlFor="proc-notes"
            error={procForm.errors.notes}
          >
            <Input
              id="proc-notes"
              placeholder="Lokasi tindakan, bahan habis pakai, atau respons pasien…"
              value={procForm.values.notes ?? ''}
              onChange={(e) => procForm.setValue('notes', e.target.value)}
            />
          </Field>
        </form>
      </Drawer>

      {/* Dialog Konfirmasi Hapus Item Klinis */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        tone="danger"
        title={deleteTarget?.title ?? 'Hapus item klinis?'}
        description={deleteTarget?.subtitle ?? 'Tindakan ini tidak dapat dibatalkan.'}
        confirmLabel="Ya, hapus"
        loading={deleteMutation.isPending}
        onCancel={() => {
          if (!deleteMutation.isPending) setDeleteTarget(null);
        }}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget);
        }}
      />
    </div>
  );
}
