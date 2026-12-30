'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Droplets, Lock, Pencil, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { Alert, EmptyState, ErrorState } from '@/components/ui/feedback';
import { CodeInput, DecimalUnitInput, Field, Input, Select, Textarea } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { formatDateTime, formatEnumLabel } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import { BLOOD_COMPONENT_OPTIONS } from './hospital-advanced.constants';
import type { BloodUnitItem } from './hospital-advanced.types';

interface SpeciesOptionRow {
  id: string;
  code: string;
  name: string;
}

function defaultExpiryDate(): string {
  return new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
}

export function BloodBankPanel({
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

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingUnit, setEditingUnit] = useState<BloodUnitItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BloodUnitItem | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Form state
  const [unitCode, setUnitCode] = useState('');
  const [speciesCode, setSpeciesCode] = useState('');
  const [bloodType, setBloodType] = useState('');
  const [componentType, setComponentType] = useState('Whole Blood');
  const [volumeMl, setVolumeMl] = useState('');
  const [donorPetName, setDonorPetName] = useState('');
  const [expiresAt, setExpiresAt] = useState(defaultExpiryDate());
  const [notes, setNotes] = useState('');

  const speciesQuery = useQuery({
    queryKey: ['catalogs', 'species', orgId],
    enabled: drawerOpen,
    queryFn: async () =>
      extractList<SpeciesOptionRow>(
        (await apiRequest<SpeciesOptionRow[]>('/catalogs/species', { organizationId: orgId })).data,
      ),
  });

  const speciesOptions = useMemo(() => {
    const base = (speciesQuery.data ?? []).map((s) => ({
      value: s.code,
      label: `${s.name} (${s.code})`,
    }));
    if (speciesCode && !base.some((o) => o.value === speciesCode)) {
      return [{ value: speciesCode, label: speciesCode }, ...base];
    }
    return base;
  }, [speciesQuery.data, speciesCode]);

  const bloodQuery = useQuery({
    queryKey: ['hospital-advanced', orgId, branchId, 'blood', pag.page, pag.pageSize],
    enabled: Boolean(branchId),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const res = await apiRequest<BloodUnitItem[]>(
        `/hospital-advanced/blood-bank?page=${pag.page}&page_size=${pag.pageSize}`,
        { organizationId: orgId, branchId },
      );
      return { items: res.data ?? [], meta: res.meta };
    },
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      setFormError(null);
      const vol = Number(volumeMl);
      const trimmedUnitCode = unitCode.trim();
      if (editingUnit && !trimmedUnitCode) {
        throw new Error('Kode kantong darah wajib diisi.');
      }
      if (!speciesCode.trim() || !bloodType.trim() || !componentType.trim()) {
        throw new Error('Spesies, golongan darah, dan komponen wajib diisi.');
      }
      if (!volumeMl.trim() || !Number.isFinite(vol) || vol < 10 || vol > 2000) {
        throw new Error('Volume kantong darah harus antara 10 hingga 2000 mL.');
      }
      if (!expiresAt) {
        throw new Error('Tanggal kedaluwarsa wajib diisi.');
      }
      const isoExpiry = `${expiresAt}T23:59:59+07:00`;
      const payload = {
        unit_code: trimmedUnitCode || undefined,
        species_code: speciesCode.trim(),
        blood_type: bloodType.trim(),
        component_type: componentType.trim(),
        volume_ml: Math.round(vol),
        donor_pet_name: donorPetName.trim() || (editingUnit ? null : undefined),
        expires_at: isoExpiry,
        notes: notes.trim() || (editingUnit ? null : undefined),
      };

      if (editingUnit) {
        return apiRequest<BloodUnitItem>(`/hospital-advanced/blood-bank/${editingUnit.id}`, {
          method: 'PATCH',
          organizationId: orgId,
          branchId,
          body: payload,
        });
      }
      return apiRequest<BloodUnitItem>('/hospital-advanced/blood-bank', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: payload,
      });
    },
    onSuccess: (res) => {
      const code = res.data?.unit_code;
      toast.success(
        editingUnit
          ? 'Data unit kantong darah berhasil diperbarui.'
          : code
            ? `Unit kantong darah berhasil didaftarkan (${code}).`
            : 'Unit kantong darah berhasil didaftarkan.',
      );
      setFormError(null);
      setDrawerOpen(false);
      setEditingUnit(null);
      void qc.invalidateQueries({ queryKey: ['hospital-advanced', orgId, branchId, 'blood'] });
    },
    onError: (e) => {
      const msg = describeApiError(e, 'Gagal menyimpan unit kantong darah.');
      setFormError(msg);
      toast.error(msg);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/hospital-advanced/blood-bank/${id}`, {
        method: 'DELETE',
        organizationId: orgId,
        branchId,
      }),
    onSuccess: () => {
      toast.success('Unit kantong darah berhasil dihapus.');
      setDeleteTarget(null);
      void qc.invalidateQueries({ queryKey: ['hospital-advanced', orgId, branchId, 'blood'] });
    },
    onError: (e) => {
      toast.error(describeApiError(e, 'Gagal menghapus unit kantong darah.'));
      setDeleteTarget(null);
    },
  });

  const openCreate = () => {
    setEditingUnit(null);
    setFormError(null);
    setUnitCode('');
    setSpeciesCode('');
    setBloodType('');
    setComponentType('Whole Blood');
    setVolumeMl('');
    setDonorPetName('');
    setExpiresAt(defaultExpiryDate());
    setNotes('');
    setDrawerOpen(true);
  };

  const openEdit = (u: BloodUnitItem) => {
    setEditingUnit(u);
    setFormError(null);
    setUnitCode(u.unit_code);
    setSpeciesCode(u.species_code);
    setBloodType(u.blood_type);
    setComponentType(u.component_type);
    setVolumeMl(String(u.volume_ml));
    setDonorPetName(u.donor_pet_name ?? '');
    setExpiresAt(u.expires_at ? u.expires_at.slice(0, 10) : defaultExpiryDate());
    setNotes(u.notes ?? '');
    setDrawerOpen(true);
  };

  const items = bloodQuery.data?.items ?? [];
  const meta = pag.resolveMeta(bloodQuery.data?.meta, items.length);

  return (
    <>
      <Panel
        title={`Bank Darah Veteriner (${meta.totalItems})`}
        description="Inventaris kantong darah donor & kesiapan transfusi darurat ICU dan bedah."
        actions={
          canManage ? (
            <Button type="button" size="sm" onClick={openCreate} disabled={!branchId}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Tambah Kantong Darah
            </Button>
          ) : undefined
        }
      >
        {bloodQuery.isError ? (
          <ErrorState error={bloodQuery.error} onRetry={() => void bloodQuery.refetch()} />
        ) : items.length === 0 && !bloodQuery.isLoading ? (
          <EmptyState
            icon={<Droplets className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada stok kantong darah"
            description="Daftarkan kantong darah donor untuk kesiapan transfusi darurat ICU & bedah."
            action={
              canManage ? (
                <Button type="button" size="sm" onClick={openCreate} disabled={!branchId}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Tambah Kantong Darah
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="space-y-3">
            <div className="space-y-2.5">
              {items.map((u) => {
                const isEditable = u.status === 'AVAILABLE';
                return (
                  <div
                    key={u.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-white px-4 py-3 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-ink">
                          {u.unit_code}
                        </span>
                        <Badge tone="forest">{u.species_code}</Badge>
                        <span className="font-medium text-ink">{u.blood_type}</span>
                        <Badge tone={u.status === 'AVAILABLE' ? 'ok' : 'neutral'}>
                          {formatEnumLabel(u.status)}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-ink-soft">
                        {u.component_type} · {u.volume_ml} mL
                        {u.donor_pet_name ? ` · Donor: ${u.donor_pet_name}` : ''} · Exp{' '}
                        {formatDateTime(u.expires_at)}
                      </p>
                      {u.notes && <p className="mt-0.5 text-xs text-ink-mute">{u.notes}</p>}
                    </div>

                    {canManage &&
                      (isEditable ? (
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => openEdit(u)}
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            Ubah
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="text-danger-600 hover:bg-danger-50 hover:text-danger-700"
                            onClick={() => setDeleteTarget(u)}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Hapus
                          </Button>
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-md bg-paper-deep/70 px-2.5 py-1 text-xs font-medium text-ink-mute">
                          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                          Terkunci rekam medis
                        </span>
                      ))}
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

      <Drawer
        open={drawerOpen}
        onClose={() => {
          if (!saveMutation.isPending) {
            setDrawerOpen(false);
            setEditingUnit(null);
            setFormError(null);
          }
        }}
        title={
          editingUnit
            ? `Ubah Kantong Darah — ${editingUnit.unit_code}`
            : 'Tambah Unit Kantong Darah'
        }
        description="Catat detail kantong darah donor sesuai standar spesies dan golongan darah veteriner."
        size="lg"
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={saveMutation.isPending}
              onClick={() => {
                setDrawerOpen(false);
                setEditingUnit(null);
                setFormError(null);
              }}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="blood-unit-drawer-form"
              loading={saveMutation.isPending}
              disabled={
                (Boolean(editingUnit) && !unitCode.trim()) ||
                !speciesCode.trim() ||
                !bloodType.trim() ||
                !volumeMl.trim() ||
                !expiresAt
              }
            >
              <Droplets className="h-4 w-4" aria-hidden="true" />
              {editingUnit ? 'Simpan Perubahan' : 'Simpan Kantong Darah'}
            </Button>
          </>
        }
      >
        <form
          id="blood-unit-drawer-form"
          noValidate
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
        >
          {formError && <Alert tone="danger">{formError}</Alert>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label={editingUnit ? 'Kode Kantong' : 'Kode Kantong (Opsional)'}
              htmlFor="bb-code"
              required={Boolean(editingUnit)}
              hint={
                editingUnit
                  ? undefined
                  : 'Kosongkan agar dibuat otomatis berdasarkan spesies & tanggal (mis. BB-DOG-20261228-001), atau ketik kode barcode kantong fisik.'
              }
            >
              <CodeInput
                id="bb-code"
                mode="upper"
                value={unitCode}
                onValueChange={setUnitCode}
                placeholder={
                  editingUnit ? 'Mis. BB-DOG-20261228-001' : 'Otomatis jika dikosongkan'
                }
              />
            </Field>
            <Field label="Spesies" htmlFor="bb-species" required>
              <Select
                id="bb-species"
                placeholder="Pilih spesies dari katalog…"
                searchPlaceholder="Cari nama atau kode spesies…"
                loading={speciesQuery.isLoading}
                value={speciesCode}
                options={speciesOptions}
                onChange={(e) => setSpeciesCode(e.target.value)}
              />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Golongan Darah" htmlFor="bb-type" required>
              <Input
                id="bb-type"
                value={bloodType}
                onChange={(e) => setBloodType(e.target.value)}
                placeholder="Mis. DEA 1.1+ / Tipe A / Tipe B"
              />
            </Field>
            <Field label="Komponen Darah" htmlFor="bb-comp" required>
              <Select
                id="bb-comp"
                placeholder="Pilih komponen darah…"
                value={componentType}
                options={BLOOD_COMPONENT_OPTIONS}
                onChange={(e) => setComponentType(e.target.value)}
              />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Volume (mL)" htmlFor="bb-vol" required>
              <DecimalUnitInput
                id="bb-vol"
                unit="mL"
                maxDecimals={0}
                value={volumeMl}
                onValueChange={setVolumeMl}
                placeholder="250"
              />
            </Field>
            <Field label="Tanggal Kedaluwarsa" htmlFor="bb-exp" required>
              <Input
                id="bb-exp"
                type="date"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
              />
            </Field>
          </div>

          <Field label="Nama Hewan Donor (opsional)" htmlFor="bb-donor">
            <Input
              id="bb-donor"
              value={donorPetName}
              onChange={(e) => setDonorPetName(e.target.value)}
              placeholder="Mis. Rex (Golden Retriever)"
            />
          </Field>

          <Field label="Catatan (opsional)" htmlFor="bb-notes">
            <Textarea
              id="bb-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Suhu penyimpanan, antikoagulan CPDA-1, atau hasil skrining infeksi donor…"
            />
          </Field>
        </form>
      </Drawer>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Hapus kantong darah ${deleteTarget?.unit_code ?? ''}?`}
        description="Kantong darah berstatus Tersedia ini akan dihapus dari inventaris bank darah cabang."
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
