'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Pill, Plus, Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { z } from 'zod';
import type { ProductItem } from '@/components/inventory/inventory.types';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CheckboxField } from '@/components/ui/checkbox-field';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { EmptyState, ErrorState } from '@/components/ui/feedback';
import { Field, Input, Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { ApiClientError, apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { DOSAGE_FORM_LABELS, DOSAGE_FORM_OPTIONS } from './pharmacy.constants';
import type { DrugProfileItem, PharmacyProfilesPanelProps } from './pharmacy.types';

const VALID_DOSAGE_FORMS = ['TABLET', 'CAPSULE', 'LIQUID', 'INJECTION', 'OINTMENT'] as const;

const drugProfileSchema = z.object({
  product_id: z.string().min(1, 'Pilih produk obat terlebih dahulu.'),
  generic_name: z.string().trim().min(2, 'Nama generik minimal 2 karakter.').max(160),
  dosage_form: z.enum(VALID_DOSAGE_FORMS),
  strength_description: z.string().trim().max(100),
  active_ingredient: z.string().trim().max(200),
  controlled_schedule_code: z.string().trim().max(40),
  storage_requirements: z.string().trim().max(300),
  is_prescription_required: z.boolean(),
  is_controlled_substance: z.boolean(),
});

type DrugProfileFormValues = z.infer<typeof drugProfileSchema>;

const PROFILE_INITIAL: DrugProfileFormValues = {
  product_id: '',
  generic_name: '',
  dosage_form: 'TABLET',
  strength_description: '',
  active_ingredient: '',
  controlled_schedule_code: '',
  storage_requirements: '',
  is_prescription_required: true,
  is_controlled_substance: false,
};

export function PharmacyProfilesPanel({ orgId }: PharmacyProfilesPanelProps) {
  const qc = useQueryClient();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingProfile, setEditingProfile] = useState<DrugProfileItem | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DrugProfileItem | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const pagination = useServerPagination(10, debouncedSearch.trim());

  const form = useZodForm(drugProfileSchema, PROFILE_INITIAL);

  const profilesQuery = useQuery({
    queryKey: [
      'pharmacy',
      orgId,
      'drug-profiles',
      debouncedSearch.trim(),
      pagination.page,
      pagination.pageSize,
    ],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      return apiRequest<{ items: DrugProfileItem[] }>(
        `/pharmacy/drug-profiles?${qs.toString()}`,
        { organizationId: orgId },
      );
    },
  });

  // Lookup profil obat (hingga 100) untuk menyaring produk yang sudah berprofil saat mode Tambah
  const allProfilesQuery = useQuery({
    queryKey: ['pharmacy', orgId, 'drug-profiles', 'lookup'],
    enabled: drawerOpen && !editingProfile,
    queryFn: async () =>
      extractList<DrugProfileItem>(
        (
          await apiRequest<unknown>('/pharmacy/drug-profiles?page=1&page_size=100', {
            organizationId: orgId,
          })
        ).data,
      ),
  });

  const productsQuery = useQuery({
    queryKey: ['products', orgId, 'pharmacy-lookup'],
    enabled: drawerOpen && !editingProfile,
    queryFn: async () =>
      extractList<ProductItem>(
        (
          await apiRequest<unknown>('/products?page=1&page_size=100', {
            organizationId: orgId,
          })
        ).data,
      ),
  });

  const items = extractList<DrugProfileItem>(profilesQuery.data?.data);
  const meta = pagination.resolveMeta(profilesQuery.data?.meta, items.length);

  const profiledProductIds = useMemo(
    () => new Set((allProfilesQuery.data ?? items).map((p) => p.product_id)),
    [allProfilesQuery.data, items],
  );

  const allProducts = productsQuery.data ?? [];
  const availableProductsForCreate = useMemo(
    () => allProducts.filter((p) => !profiledProductIds.has(p.id)),
    [allProducts, profiledProductIds],
  );
  const alreadyProfiledCount = allProducts.length - availableProductsForCreate.length;

  function openCreateDrawer() {
    setEditingProfile(null);
    setApiError(null);
    form.reset(PROFILE_INITIAL);
    setDrawerOpen(true);
  }

  function openEditDrawer(profile: DrugProfileItem) {
    setEditingProfile(profile);
    setApiError(null);
    const validForm = VALID_DOSAGE_FORMS.includes(
      profile.dosage_form as DrugProfileFormValues['dosage_form'],
    )
      ? (profile.dosage_form as DrugProfileFormValues['dosage_form'])
      : 'TABLET';

    form.reset({
      product_id: profile.product_id,
      generic_name: profile.generic_name,
      dosage_form: validForm,
      strength_description: profile.strength_description ?? '',
      active_ingredient: profile.active_ingredient ?? '',
      controlled_schedule_code: profile.controlled_schedule_code ?? '',
      storage_requirements: profile.storage_requirements ?? '',
      is_prescription_required: profile.is_prescription_required,
      is_controlled_substance: profile.is_controlled_substance,
    });
    setDrawerOpen(true);
  }

  function closeDrawer() {
    setEditingProfile(null);
    setApiError(null);
    form.reset(PROFILE_INITIAL);
    setDrawerOpen(false);
  }

  const saveMut = useMutation({
    mutationFn: async (v: DrugProfileFormValues) => {
      if (editingProfile) {
        return apiRequest(`/pharmacy/drug-profiles/${editingProfile.id}`, {
          method: 'PATCH',
          organizationId: orgId,
          body: {
            generic_name: v.generic_name.trim(),
            dosage_form: v.dosage_form,
            strength_description: v.strength_description.trim() || null,
            active_ingredient: v.active_ingredient.trim() || null,
            controlled_schedule_code: v.is_controlled_substance
              ? v.controlled_schedule_code.trim() || null
              : null,
            storage_requirements: v.storage_requirements.trim() || null,
            is_prescription_required: v.is_prescription_required,
            is_controlled_substance: v.is_controlled_substance,
          },
        });
      }
      return apiRequest('/pharmacy/drug-profiles', {
        method: 'POST',
        organizationId: orgId,
        body: {
          product_id: v.product_id,
          generic_name: v.generic_name.trim(),
          dosage_form: v.dosage_form,
          strength_description: v.strength_description.trim() || undefined,
          active_ingredient: v.active_ingredient.trim() || undefined,
          controlled_schedule_code:
            v.is_controlled_substance && v.controlled_schedule_code.trim()
              ? v.controlled_schedule_code.trim()
              : undefined,
          storage_requirements: v.storage_requirements.trim() || undefined,
          is_prescription_required: v.is_prescription_required,
          is_controlled_substance: v.is_controlled_substance,
        },
      });
    },
    onSuccess: () => {
      toast.success(
        editingProfile
          ? 'Perubahan profil obat berhasil disimpan.'
          : 'Profil obat baru berhasil ditambahkan.',
      );
      closeDrawer();
      void qc.invalidateQueries({ queryKey: ['pharmacy', orgId, 'drug-profiles'] });
    },
    onError: (e) => {
      const msg = describeApiError(e, 'Gagal menyimpan profil obat.');
      setApiError(msg);
      toast.error(msg);
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/pharmacy/drug-profiles/${id}`, {
        method: 'DELETE',
        organizationId: orgId,
      }),
    onSuccess: () => {
      toast.success('Profil obat berhasil dihapus.');
      setDeleteTarget(null);
      setDeleteError(null);
      void qc.invalidateQueries({ queryKey: ['pharmacy', orgId, 'drug-profiles'] });
    },
    onError: (e) => {
      const fallback =
        e instanceof ApiClientError && e.status === 409
          ? 'Profil obat tidak dapat dihapus karena masih digunakan pada aturan interaksi obat. Hapus aturan interaksi terkait terlebih dahulu.'
          : 'Gagal menghapus profil obat.';
      const msg =
        e instanceof ApiClientError && e.status === 409 && e.message
          ? e.message
          : describeApiError(e, fallback);
      setDeleteError(msg);
      toast.error(msg);
    },
  });

  return (
    <>
      <Panel
        title={`Profil Obat & Narkotika (${meta.totalItems})`}
        description="Tautkan produk inventaris ke nama generik, bentuk sediaan standar, dan penanda obat terkontrol/psikotropika."
        actions={
          <Button
            type="button"
            size="sm"
            iconLeft={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={openCreateDrawer}
          >
            Tambah Profil Obat
          </Button>
        }
      >
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="relative w-full sm:max-w-sm">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama generik, produk, atau SKU…"
              className="pl-9"
              aria-label="Cari profil obat"
            />
          </div>
        </div>

        {profilesQuery.isError ? (
          <ErrorState error={profilesQuery.error} onRetry={() => void profilesQuery.refetch()} />
        ) : profilesQuery.isLoading && items.length === 0 ? (
          <p className="text-sm text-ink-soft">Memuat daftar profil obat…</p>
        ) : items.length === 0 ? (
          <EmptyState
            compact
            icon={<Pill className="h-5 w-5" aria-hidden="true" />}
            title={
              debouncedSearch.trim() ? 'Profil obat tidak ditemukan' : 'Belum ada profil obat'
            }
            description={
              debouncedSearch.trim()
                ? 'Coba ubah kata kunci pencarian Anda.'
                : 'Klik "Tambah Profil Obat" untuk mendaftarkan profil generik dan mengaktifkan pemeriksaan interaksi.'
            }
            action={
              !debouncedSearch.trim() ? (
                <Button
                  type="button"
                  size="sm"
                  iconLeft={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={openCreateDrawer}
                >
                  Tambah Profil Obat
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="space-y-3">
            <ul className="divide-y divide-line rounded-xl border border-line bg-white text-sm">
              {items.map((p) => (
                <li
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-ink">{p.generic_name}</p>
                      <Badge tone="neutral">
                        {DOSAGE_FORM_LABELS[p.dosage_form] ?? p.dosage_form}
                      </Badge>
                      {p.is_controlled_substance && (
                        <Badge tone="clay">
                          Terkontrol
                          {p.controlled_schedule_code ? ` · ${p.controlled_schedule_code}` : ''}
                        </Badge>
                      )}
                      {p.is_prescription_required && <Badge tone="forest">Resep</Badge>}
                    </div>
                    <p className="mt-0.5 text-xs text-ink-mute">
                      {p.product_name}
                      {p.product_sku ? ` (${p.product_sku})` : ''}
                      {p.strength_description ? ` · ${p.strength_description}` : ''}
                      {p.active_ingredient ? ` · Zat aktif: ${p.active_ingredient}` : ''}
                    </p>
                    {p.storage_requirements && (
                      <p className="mt-0.5 text-[11px] text-ink-mute">
                        Penyimpanan: {p.storage_requirements}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      iconLeft={<Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
                      onClick={() => openEditDrawer(p)}
                    >
                      Ubah
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="text-danger-600 hover:bg-danger-50 hover:text-danger-700"
                      iconLeft={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                      onClick={() => {
                        setDeleteError(null);
                        setDeleteTarget(p);
                      }}
                    >
                      Hapus
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
            <div className="overflow-hidden rounded-xl border border-line bg-white">
              <TablePagination
                {...meta}
                pageSizeOptions={[10, 25, 50]}
                onPageChange={pagination.setPage}
                onPageSizeChange={pagination.setPageSize}
              />
            </div>
          </div>
        )}
      </Panel>

      <Drawer
        open={drawerOpen}
        onClose={() => {
          if (!saveMut.isPending) closeDrawer();
        }}
        title={editingProfile ? 'Ubah Profil Obat' : 'Tambah Profil Obat'}
        description={
          editingProfile
            ? `Perbarui data generik, bentuk sediaan, kekuatan dosis, atau penanda obat terkontrol untuk ${editingProfile.product_name}.`
            : 'Setiap produk inventaris memiliki 1 profil obat unik.'
        }
        size="lg"
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={saveMut.isPending}
              onClick={closeDrawer}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="drug-profile-drawer-form"
              loading={saveMut.isPending}
              disabled={
                saveMut.isPending || (!editingProfile && availableProductsForCreate.length === 0)
              }
              iconLeft={
                editingProfile ? (
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                )
              }
            >
              {editingProfile ? 'Simpan Perubahan' : 'Simpan Profil Obat'}
            </Button>
          </>
        }
      >
        <form
          id="drug-profile-drawer-form"
          noValidate
          onSubmit={form.handleSubmit((v) => {
            setApiError(null);
            saveMut.mutate(v);
          })}
          className="space-y-4"
        >
          {apiError && <Alert tone="danger">{apiError}</Alert>}

          {editingProfile ? (
            <Field label="Produk Inventaris" htmlFor="dp-prod-readonly">
              <Input
                id="dp-prod-readonly"
                value={
                  editingProfile.product_sku
                    ? `${editingProfile.product_name} (${editingProfile.product_sku})`
                    : editingProfile.product_name
                }
                disabled
              />
            </Field>
          ) : (
            <Field
              label="Produk Inventaris (Belum Punya Profil)"
              htmlFor="product_id"
              required
              error={form.errors.product_id}
              hint={
                alreadyProfiledCount > 0
                  ? `${alreadyProfiledCount} produk sudah memiliki profil obat — klik tombol "Ubah" di daftar untuk mengeditnya.`
                  : undefined
              }
            >
              <Select
                id="product_id"
                value={form.values.product_id}
                invalid={Boolean(form.errors.product_id)}
                disabled={productsQuery.isLoading || allProfilesQuery.isLoading}
                options={availableProductsForCreate.map((p) => ({
                  value: p.id,
                  label: `${p.name} (${p.sku})`,
                }))}
                placeholder={
                  productsQuery.isLoading || allProfilesQuery.isLoading
                    ? 'Memuat daftar produk…'
                    : availableProductsForCreate.length === 0
                      ? 'Semua produk sudah memiliki profil obat'
                      : 'Pilih produk obat…'
                }
                onChange={(e) => form.setValue('product_id', e.target.value)}
              />
            </Field>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Nama Generik"
              htmlFor="generic_name"
              required
              error={form.errors.generic_name}
            >
              <Input
                id="generic_name"
                value={form.values.generic_name}
                invalid={Boolean(form.errors.generic_name)}
                placeholder="Contoh: Amoxicillin / Meloxicam"
                onChange={(e) => form.setValue('generic_name', e.target.value)}
                onBlur={() => form.blur('generic_name')}
              />
            </Field>

            <Field
              label="Bentuk Sediaan"
              htmlFor="dosage_form"
              required
              error={form.errors.dosage_form}
            >
              <Select
                id="dosage_form"
                value={form.values.dosage_form}
                invalid={Boolean(form.errors.dosage_form)}
                options={DOSAGE_FORM_OPTIONS}
                placeholder="Pilih bentuk sediaan…"
                onChange={(e) =>
                  form.setValue(
                    'dosage_form',
                    e.target.value as DrugProfileFormValues['dosage_form'],
                  )
                }
              />
            </Field>

            <Field
              label="Kekuatan Dosis (Opsional)"
              htmlFor="strength_description"
              error={form.errors.strength_description}
            >
              <Input
                id="strength_description"
                value={form.values.strength_description}
                placeholder="Contoh: 50 mg / 10 mg/mL"
                onChange={(e) => form.setValue('strength_description', e.target.value)}
              />
            </Field>

            <Field
              label="Zat Aktif (Opsional)"
              htmlFor="active_ingredient"
              error={form.errors.active_ingredient}
            >
              <Input
                id="active_ingredient"
                value={form.values.active_ingredient}
                placeholder="Contoh: Amoxicillin Trihydrate"
                onChange={(e) => form.setValue('active_ingredient', e.target.value)}
              />
            </Field>
          </div>

          <Field
            label="Syarat Penyimpanan (Opsional)"
            htmlFor="storage_requirements"
            error={form.errors.storage_requirements}
          >
            <Input
              id="storage_requirements"
              value={form.values.storage_requirements}
              placeholder="Contoh: Simpan pada suhu 2–8°C, terlindung dari cahaya"
              onChange={(e) => form.setValue('storage_requirements', e.target.value)}
            />
          </Field>

          <div className="space-y-2.5 pt-1">
            <CheckboxField
              name="is_prescription_required"
              label="Memerlukan Resep Dokter Hewan"
              checked={form.values.is_prescription_required}
              onChange={(e) => form.setValue('is_prescription_required', e.target.checked)}
            />
            <CheckboxField
              name="is_controlled_substance"
              label="Obat Terkontrol / Psikotropika (wajib tercatat otomatis di buku besar mutasi obat terkontrol)"
              checked={form.values.is_controlled_substance}
              onChange={(e) => form.setValue('is_controlled_substance', e.target.checked)}
            />
          </div>

          {form.values.is_controlled_substance && (
            <Field
              label="Kode Golongan Obat Terkontrol (Opsional)"
              htmlFor="controlled_schedule_code"
              error={form.errors.controlled_schedule_code}
            >
              <Input
                id="controlled_schedule_code"
                value={form.values.controlled_schedule_code}
                placeholder="Contoh: PSIKOTROPIKA-IV / OOT"
                onChange={(e) => form.setValue('controlled_schedule_code', e.target.value)}
              />
            </Field>
          )}
        </form>
      </Drawer>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        tone="danger"
        title="Hapus profil obat ini?"
        description={
          <div className="space-y-3">
            <p>
              Profil obat{' '}
              <strong className="text-ink">
                {deleteTarget?.generic_name} ({deleteTarget?.product_name})
              </strong>{' '}
              akan dihapus dari katalog farmasi. Produk inventaris induk tidak ikut terhapus.
            </p>
            {deleteError && <Alert tone="danger">{deleteError}</Alert>}
          </div>
        }
        confirmLabel="Ya, hapus profil"
        loading={deleteMut.isPending}
        onCancel={() => {
          setDeleteTarget(null);
          setDeleteError(null);
        }}
        onConfirm={() => {
          if (deleteTarget) {
            setDeleteError(null);
            deleteMut.mutate(deleteTarget.id);
          }
        }}
      />
    </>
  );
}
