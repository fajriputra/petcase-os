'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Pencil, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import type { EncounterSummaryItem } from '@/components/clinical/clinical.types';
import type { ProductItem } from '@/components/inventory/inventory.types';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { usePetCombobox } from '@/hooks/use-entity-comboboxes';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { formatDateTime, formatEnumLabel } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import {
  createEmptyPrescriptionItemRow,
  findDuplicatePrescriptionRowKeys,
  getPrescriptionSelectionIdentity,
  validatePrescriptionDraft,
} from './pharmacy.schemas';
import type {
  DraftPrescriptionItem,
  DraftPrescriptionItemError,
  PharmacyPrescriptionDrawerProps,
} from './pharmacy.types';

export function PharmacyPrescriptionDrawer({
  open,
  editingRx,
  orgId,
  orgSlug,
  branchId,
  onClose,
  onSaved,
}: PharmacyPrescriptionDrawerProps) {
  const queryClient = useQueryClient();
  const isEdit = Boolean(editingRx);

  const [petId, setPetId] = useState('');
  const [encounterId, setEncounterId] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [notes, setNotes] = useState('');
  const [draftItems, setDraftItems] = useState<DraftPrescriptionItem[]>(() => [
    createEmptyPrescriptionItemRow(),
  ]);
  const [formErrors, setFormErrors] = useState<{
    petId?: string;
    encounterId?: string;
    notes?: string;
    items: Record<string, DraftPrescriptionItemError>;
  }>({ items: {} });
  const [apiError, setApiError] = useState<string | null>(null);

  const petCombo = usePetCombobox(orgId, { enabled: open && !isEdit });

  useEffect(() => {
    if (!open) return;
    setApiError(null);
    setFormErrors({ items: {} });

    if (editingRx) {
      setPetId(editingRx.pet_id);
      setEncounterId(editingRx.encounter_id);
      setExpiresAt(editingRx.expires_at ? editingRx.expires_at.slice(0, 10) : '');
      setNotes(editingRx.notes ?? '');
      const mappedRows: DraftPrescriptionItem[] =
        editingRx.items.length > 0
          ? editingRx.items.map((it, idx) => ({
              key: it.id || `edit-${idx}`,
              productSelection: it.product_id
                ? `${it.product_id}::${it.product_variant_id ?? ''}`
                : '',
              quantity_prescribed: String(Number(it.quantity_prescribed)),
              instructions: it.instructions,
              dosage_notes: it.dosage_notes ?? '',
            }))
          : [createEmptyPrescriptionItemRow()];
      setDraftItems(mappedRows);
    } else {
      setPetId('');
      setEncounterId('');
      setExpiresAt('');
      setNotes('');
      setDraftItems([createEmptyPrescriptionItemRow()]);
    }
  }, [open, editingRx]);

  const productsQuery = useQuery({
    queryKey: ['products', orgId, 'rx-lookup'],
    enabled: open,
    queryFn: async () =>
      extractList<ProductItem>(
        (
          await apiRequest<unknown>('/products?page=1&page_size=100', {
            organizationId: orgId,
          })
        ).data,
      ),
  });

  const petEncountersQuery = useQuery({
    queryKey: ['pharmacy', orgId, branchId, 'pet-encounters', petId],
    enabled: open && !isEdit && Boolean(petId),
    queryFn: async () =>
      extractList<EncounterSummaryItem>(
        (
          await apiRequest<unknown>(`/pets/${petId}/encounters?page=1&page_size=25`, {
            organizationId: orgId,
            branchId,
          })
        ).data,
      ),
  });

  const eligibleEncounters = useMemo(
    () =>
      (petEncountersQuery.data ?? []).filter(
        (enc) => enc.status !== 'VOIDED' && (!branchId || enc.branch_id === branchId),
      ),
    [petEncountersQuery.data, branchId],
  );

  // Otomatis pilih kunjungan klinis terbaru milik pasien pada cabang aktif (mode Tambah)
  useEffect(() => {
    if (isEdit) return;
    if (!petId) {
      setEncounterId('');
      return;
    }
    if (eligibleEncounters.length === 0) {
      setEncounterId('');
      return;
    }
    if (!encounterId || !eligibleEncounters.some((e) => e.id === encounterId)) {
      setEncounterId(eligibleEncounters[0]!.id);
    }
  }, [isEdit, petId, eligibleEncounters, encounterId]);

  const encounterOptions = useMemo(
    () =>
      eligibleEncounters.map((enc) => ({
        value: enc.id,
        label: `${formatDateTime(enc.occurred_at)} · ${enc.chief_complaint || 'Kunjungan Klinis'} (${formatEnumLabel(enc.status)})`,
      })),
    [eligibleEncounters],
  );

  const baseProductOptions = useMemo(() => {
    const out: Array<{ value: string; label: string }> = [];
    const seen = new Set<string>();
    for (const p of productsQuery.data ?? []) {
      if (p.variants && p.variants.length > 0) {
        for (const v of p.variants) {
          const val = `${p.id}::${v.id}`;
          seen.add(val);
          out.push({
            value: val,
            label: `${v.sku} — ${p.name} (${v.name})`,
          });
        }
      } else {
        const val = `${p.id}::`;
        seen.add(val);
        out.push({
          value: val,
          label: `${p.sku} — ${p.name}`,
        });
      }
    }

    // Pastikan item resep yang sedang diedit tetap memiliki label saat katalog sedang dimuat
    if (editingRx) {
      for (const it of editingRx.items) {
        if (!it.product_id) continue;
        const val = `${it.product_id}::${it.product_variant_id ?? ''}`;
        if (!seen.has(val)) {
          seen.add(val);
          out.push({
            value: val,
            label: it.variant_name ? `${it.product_name} (${it.variant_name})` : it.product_name,
          });
        }
      }
    }
    return out;
  }, [productsQuery.data, editingRx]);

  const liveDuplicateKeys = useMemo(
    () => findDuplicatePrescriptionRowKeys(draftItems),
    [draftItems],
  );

  function getOptionsForRow(rowKey: string) {
    const otherIdentities = new Set<string>();
    for (const row of draftItems) {
      if (row.key === rowKey) continue;
      const identity = getPrescriptionSelectionIdentity(row.productSelection);
      if (identity) otherIdentities.add(identity);
    }

    return baseProductOptions.map((opt) => {
      const identity = getPrescriptionSelectionIdentity(opt.value);
      const isTaken = Boolean(identity && otherIdentities.has(identity));
      return {
        value: opt.value,
        label: isTaken ? `${opt.label} (Sudah dipilih)` : opt.label,
        disabled: isTaken,
      };
    });
  }

  function updateDraftItem(
    key: string,
    field: keyof Omit<DraftPrescriptionItem, 'key'>,
    value: string,
  ) {
    setDraftItems((prev) => prev.map((it) => (it.key === key ? { ...it, [field]: value } : it)));
    setFormErrors((prev) => {
      if (!prev.items[key]?.[field]) return prev;
      const nextItemErr = { ...prev.items[key] };
      delete nextItemErr[field];
      return {
        ...prev,
        items: { ...prev.items, [key]: nextItemErr },
      };
    });
  }

  function addDraftItemRow() {
    setDraftItems((prev) => [...prev, createEmptyPrescriptionItemRow()]);
  }

  function removeDraftItemRow(key: string) {
    setDraftItems((prev) => (prev.length > 1 ? prev.filter((it) => it.key !== key) : prev));
    setFormErrors((prev) => {
      const nextItems = { ...prev.items };
      delete nextItems[key];
      return { ...prev, items: nextItems };
    });
  }

  const saveMutation = useMutation({
    mutationFn: () => {
      const payloadItems = draftItems.map((row) => {
        const [product_id, variantPart] = row.productSelection.split('::');
        return {
          product_id: product_id ?? '',
          product_variant_id: variantPart || undefined,
          instructions: row.instructions.trim(),
          dosage_notes: row.dosage_notes.trim() || undefined,
          quantity_prescribed: row.quantity_prescribed.trim(),
        };
      });

      if (editingRx) {
        return apiRequest(`/prescriptions/${editingRx.id}`, {
          method: 'PATCH',
          organizationId: orgId,
          branchId,
          body: {
            version: editingRx.version,
            expires_at: expiresAt ? `${expiresAt}T23:59:59+07:00` : null,
            notes: notes.trim() || null,
            items: payloadItems,
          },
        });
      }

      return apiRequest('/prescriptions', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          pet_id: petId,
          encounter_id: encounterId,
          expires_at: expiresAt ? `${expiresAt}T23:59:59+07:00` : undefined,
          notes: notes.trim() || undefined,
          items: payloadItems,
        },
      });
    },
    onSuccess: () => {
      toast.success(
        editingRx ? 'Perubahan draf resep berhasil disimpan.' : 'Resep obat baru berhasil dibuat.',
      );
      void queryClient.invalidateQueries({ queryKey: ['pharmacy', orgId, 'prescriptions'] });
      onSaved(Boolean(editingRx));
    },
    onError: (err) => {
      const msg = describeApiError(
        err,
        editingRx ? 'Gagal menyimpan perubahan resep.' : 'Gagal membuat resep obat.',
      );
      setApiError(msg);
      toast.error(msg);
    },
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setApiError(null);

    const validation = validatePrescriptionDraft({
      isEdit,
      petId,
      encounterId,
      notes,
      draftItems,
    });
    setFormErrors(validation.errors);
    if (!validation.valid) return;
    saveMutation.mutate();
  }

  const rxNumber = editingRx
    ? (editingRx.prescription_number ?? `RX-${editingRx.id.slice(0, 8).toUpperCase()}`)
    : null;

  return (
    <Drawer
      open={open}
      onClose={() => {
        if (!saveMutation.isPending) onClose();
      }}
      title={editingRx ? `Ubah Draf Resep ${rxNumber}` : 'Buat Resep Obat Baru'}
      description={
        editingRx
          ? 'Perbarui daftar obat, aturan pakai, tanggal berlaku, atau catatan pada resep berstatus Draf.'
          : 'Pilih pasien, tautkan ke kunjungan klinis cabang aktif, dan tambahkan satu atau lebih baris obat beserta aturan pakainya.'
      }
      size="lg"
      footer={
        <>
          <Button
            type="button"
            variant="ghost"
            disabled={saveMutation.isPending}
            onClick={onClose}
          >
            Batal
          </Button>
          <Button
            type="submit"
            form="rx-upsert-drawer-form"
            loading={saveMutation.isPending}
            disabled={saveMutation.isPending || !branchId || liveDuplicateKeys.size > 0}
            iconLeft={
              editingRx ? (
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              )
            }
          >
            {editingRx ? 'Simpan Perubahan Resep' : 'Simpan Resep'}
          </Button>
        </>
      }
    >
      <form
        id="rx-upsert-drawer-form"
        noValidate
        onSubmit={handleSubmit}
        className="space-y-5"
      >
        {apiError && <Alert tone="danger">{apiError}</Alert>}

        {liveDuplicateKeys.size > 0 && (
          <Alert tone="danger">
            Obat/varian yang sama tidak boleh ditambahkan lebih dari sekali dalam satu resep.
            Gabungkan jumlahnya pada satu baris atau pilih obat yang berbeda.
          </Alert>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          {editingRx ? (
            <Field label="Pasien Hewan" htmlFor="rx-pet-readonly">
              <Input id="rx-pet-readonly" value={editingRx.pet_name} disabled />
            </Field>
          ) : (
            <Field label="Pasien Hewan" htmlFor="rx-pet" required error={formErrors.petId}>
              <Select
                id="rx-pet"
                value={petId}
                invalid={Boolean(formErrors.petId)}
                {...petCombo.selectProps}
                placeholder="Pilih pasien hewan…"
                onChange={(e) => {
                  setPetId(e.target.value);
                  setEncounterId('');
                  setFormErrors((prev) => ({
                    ...prev,
                    petId: undefined,
                    encounterId: undefined,
                  }));
                }}
              />
            </Field>
          )}

          <Field
            label="Berlaku Hingga (Opsional)"
            htmlFor="rx-expires"
            hint="Kosongkan bila tidak ada batas tanggal tebus resep."
          >
            <Input
              id="rx-expires"
              type="date"
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
            />
          </Field>
        </div>

        {!editingRx && (
          <>
            <Field
              label="Kunjungan Klinis (SOAP) Terkait"
              htmlFor="rx-encounter"
              required
              error={formErrors.encounterId}
              hint={
                petId
                  ? 'Kunjungan klinis terbaru pasien pada cabang aktif dipilih otomatis.'
                  : 'Pilih pasien terlebih dahulu untuk memuat kunjungan klinis.'
              }
            >
              <Select
                id="rx-encounter"
                value={encounterId}
                invalid={Boolean(formErrors.encounterId)}
                disabled={!petId || petEncountersQuery.isLoading || encounterOptions.length === 0}
                options={encounterOptions}
                placeholder={
                  !petId
                    ? 'Pilih pasien terlebih dahulu…'
                    : petEncountersQuery.isLoading
                      ? 'Memuat daftar kunjungan klinis…'
                      : encounterOptions.length === 0
                        ? 'Belum ada kunjungan klinis aktif di cabang ini'
                        : 'Pilih kunjungan klinis…'
                }
                onChange={(e) => {
                  setEncounterId(e.target.value);
                  setFormErrors((prev) => ({ ...prev, encounterId: undefined }));
                }}
              />
            </Field>

            {petId &&
              !petEncountersQuery.isLoading &&
              !petEncountersQuery.isFetching &&
              !petEncountersQuery.isError &&
              eligibleEncounters.length === 0 && (
                <Alert tone="warn">
                  <p className="font-semibold">
                    Pasien ini belum memiliki kunjungan klinis aktif pada cabang ini.
                  </p>
                  <p className="mt-1 text-xs leading-relaxed">
                    Resep veteriner wajib ditautkan ke catatan kunjungan klinis (SOAP) pada cabang
                    aktif. Buat kunjungan klinis terlebih dahulu sebelum menerbitkan resep.
                  </p>
                  <div className="mt-2">
                    <Link
                      href={`/org/${orgSlug}/clinical/encounters`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-forest-800 underline underline-offset-2 hover:text-forest-900"
                    >
                      Buka Kunjungan Klinis (SOAP)
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </Alert>
              )}

            {petId && petEncountersQuery.isError && (
              <Alert tone="danger">
                {describeApiError(
                  petEncountersQuery.error,
                  'Gagal memuat daftar kunjungan klinis pasien.',
                )}
              </Alert>
            )}
          </>
        )}

        {/* Daftar Baris Obat */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-ink">
                Daftar Obat Diresepkan ({draftItems.length})
              </p>
              <p className="text-xs text-ink-mute">
                Setiap obat/varian hanya boleh muncul sekali dalam satu resep.
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              iconLeft={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={addDraftItemRow}
            >
              Tambah Baris Obat
            </Button>
          </div>

          <div className="space-y-3">
            {draftItems.map((row, idx) => {
              const rowErr = formErrors.items[row.key] ?? {};
              const isDupRow = liveDuplicateKeys.has(row.key);
              const prodError =
                rowErr.productSelection ??
                (isDupRow
                  ? 'Obat/varian yang sama tidak boleh ditambahkan lebih dari sekali dalam satu resep.'
                  : undefined);
              const rowOptions = getOptionsForRow(row.key);

              return (
                <div
                  key={row.key}
                  className="space-y-3 rounded-xl border border-line bg-paper/45 p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-forest-800">
                      Obat #{idx + 1}
                    </span>
                    {draftItems.length > 1 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-xs text-danger-600 hover:bg-danger-50 hover:text-danger-700"
                        iconLeft={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                        onClick={() => removeDraftItemRow(row.key)}
                      >
                        Hapus Baris
                      </Button>
                    )}
                  </div>

                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="sm:col-span-2">
                      <Field
                        label="Obat / Varian"
                        htmlFor={`rx-item-prod-${row.key}`}
                        required
                        error={prodError}
                      >
                        <Select
                          id={`rx-item-prod-${row.key}`}
                          value={row.productSelection}
                          invalid={Boolean(prodError)}
                          disabled={productsQuery.isLoading}
                          options={rowOptions}
                          placeholder={
                            productsQuery.isLoading
                              ? 'Memuat daftar produk…'
                              : 'Pilih obat atau varian…'
                          }
                          onChange={(e) =>
                            updateDraftItem(row.key, 'productSelection', e.target.value)
                          }
                        />
                      </Field>
                    </div>
                    <Field
                      label="Jumlah"
                      htmlFor={`rx-item-qty-${row.key}`}
                      required
                      error={rowErr.quantity_prescribed}
                    >
                      <Input
                        id={`rx-item-qty-${row.key}`}
                        type="number"
                        min="0.1"
                        step="any"
                        value={row.quantity_prescribed}
                        invalid={Boolean(rowErr.quantity_prescribed)}
                        placeholder="10"
                        onChange={(e) =>
                          updateDraftItem(row.key, 'quantity_prescribed', e.target.value)
                        }
                      />
                    </Field>
                  </div>

                  <Field
                    label="Aturan Pakai (Signa)"
                    htmlFor={`rx-item-inst-${row.key}`}
                    required
                    error={rowErr.instructions}
                  >
                    <Input
                      id={`rx-item-inst-${row.key}`}
                      value={row.instructions}
                      invalid={Boolean(rowErr.instructions)}
                      placeholder="Contoh: 2x sehari 1 tablet sesudah makan selama 5 hari"
                      onChange={(e) => updateDraftItem(row.key, 'instructions', e.target.value)}
                    />
                  </Field>

                  <Field
                    label="Catatan Dosis (Opsional)"
                    htmlFor={`rx-item-dose-${row.key}`}
                    error={rowErr.dosage_notes}
                  >
                    <Input
                      id={`rx-item-dose-${row.key}`}
                      value={row.dosage_notes}
                      invalid={Boolean(rowErr.dosage_notes)}
                      placeholder="Contoh: 10 mg/kg BB — wajib dihabiskan"
                      onChange={(e) => updateDraftItem(row.key, 'dosage_notes', e.target.value)}
                    />
                  </Field>
                </div>
              );
            })}
          </div>
        </div>

        <Field label="Catatan Resep (Opsional)" htmlFor="rx-notes" error={formErrors.notes}>
          <Textarea
            id="rx-notes"
            rows={2}
            value={notes}
            invalid={Boolean(formErrors.notes)}
            placeholder="Catatan tambahan dokter untuk petugas farmasi atau pemilik hewan…"
            onChange={(e) => setNotes(e.target.value)}
          />
        </Field>
      </form>
    </Drawer>
  );
}
