'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { z } from 'zod';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CheckboxField } from '@/components/ui/checkbox-field';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { EmptyState, ErrorState } from '@/components/ui/feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import {
  DOSAGE_FORM_LABELS,
  INTERACTION_SEVERITY_LABELS,
  INTERACTION_SEVERITY_OPTIONS,
} from './pharmacy.constants';
import type {
  DrugInteractionItem,
  DrugProfileItem,
  PharmacyInteractionsPanelProps,
} from './pharmacy.types';

const VALID_SEVERITIES = ['MILD', 'MODERATE', 'SEVERE', 'CRITICAL'] as const;

const drugInteractionSchema = z
  .object({
    drug_profile_a_id: z.string().min(1, 'Pilih obat pertama.'),
    drug_profile_b_id: z.string().min(1, 'Pilih obat kedua.'),
    severity: z.enum(VALID_SEVERITIES),
    clinical_guidance: z
      .string()
      .trim()
      .min(4, 'Panduan klinis minimal 4 karakter.')
      .max(1000, 'Panduan klinis maksimal 1000 karakter.'),
    requires_override: z.boolean(),
  })
  .refine(
    (v) => !v.drug_profile_a_id || !v.drug_profile_b_id || v.drug_profile_a_id !== v.drug_profile_b_id,
    {
      message: 'Obat A dan Obat B tidak boleh sama.',
      path: ['drug_profile_b_id'],
    },
  );

type DrugInteractionFormValues = z.infer<typeof drugInteractionSchema>;

const INTERACTION_INITIAL: DrugInteractionFormValues = {
  drug_profile_a_id: '',
  drug_profile_b_id: '',
  severity: 'SEVERE',
  clinical_guidance: '',
  requires_override: true,
};

function severityBadgeTone(severity: string): 'clay' | 'ochre' | 'neutral' {
  if (severity === 'CRITICAL' || severity === 'SEVERE') return 'clay';
  if (severity === 'MODERATE') return 'ochre';
  return 'neutral';
}

export function PharmacyInteractionsPanel({ orgId }: PharmacyInteractionsPanelProps) {
  const qc = useQueryClient();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<DrugInteractionItem | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DrugInteractionItem | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const pagination = useServerPagination(10, debouncedSearch.trim());

  const form = useZodForm(drugInteractionSchema, INTERACTION_INITIAL);

  const interactionsQuery = useQuery({
    queryKey: [
      'pharmacy',
      orgId,
      'drug-interactions',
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
      return apiRequest<{ items: DrugInteractionItem[] }>(
        `/pharmacy/drug-interactions?${qs.toString()}`,
        { organizationId: orgId },
      );
    },
  });

  const allProfilesQuery = useQuery({
    queryKey: ['pharmacy', orgId, 'drug-profiles', 'lookup'],
    enabled: drawerOpen && !editingRule,
    queryFn: async () =>
      extractList<DrugProfileItem>(
        (
          await apiRequest<unknown>('/pharmacy/drug-profiles?page=1&page_size=100', {
            organizationId: orgId,
          })
        ).data,
      ),
  });

  const items = extractList<DrugInteractionItem>(interactionsQuery.data?.data);
  const meta = pagination.resolveMeta(interactionsQuery.data?.meta, items.length);

  const profileOptions = useMemo(
    () =>
      (allProfilesQuery.data ?? []).map((p) => ({
        value: p.id,
        label: `${p.generic_name} — ${p.product_name} (${DOSAGE_FORM_LABELS[p.dosage_form] ?? p.dosage_form})`,
      })),
    [allProfilesQuery.data],
  );

  function openCreateDrawer() {
    setEditingRule(null);
    setApiError(null);
    form.reset(INTERACTION_INITIAL);
    setDrawerOpen(true);
  }

  function openEditDrawer(rule: DrugInteractionItem) {
    setEditingRule(rule);
    setApiError(null);
    const validSeverity = VALID_SEVERITIES.includes(
      rule.severity as DrugInteractionFormValues['severity'],
    )
      ? (rule.severity as DrugInteractionFormValues['severity'])
      : 'MODERATE';

    form.reset({
      drug_profile_a_id: rule.drug_profile_a_id ?? 'existing-a',
      drug_profile_b_id: rule.drug_profile_b_id ?? 'existing-b',
      severity: validSeverity,
      clinical_guidance: rule.clinical_guidance,
      requires_override: rule.requires_override,
    });
    setDrawerOpen(true);
  }

  function closeDrawer() {
    setEditingRule(null);
    setApiError(null);
    form.reset(INTERACTION_INITIAL);
    setDrawerOpen(false);
  }

  const saveMut = useMutation({
    mutationFn: async (v: DrugInteractionFormValues) => {
      if (editingRule) {
        return apiRequest(`/pharmacy/drug-interactions/${editingRule.id}`, {
          method: 'PATCH',
          organizationId: orgId,
          body: {
            severity: v.severity,
            clinical_guidance: v.clinical_guidance.trim(),
            requires_override: v.requires_override,
          },
        });
      }
      return apiRequest('/pharmacy/drug-interactions', {
        method: 'POST',
        organizationId: orgId,
        body: {
          drug_profile_a_id: v.drug_profile_a_id,
          drug_profile_b_id: v.drug_profile_b_id,
          severity: v.severity,
          clinical_guidance: v.clinical_guidance.trim(),
          requires_override: v.requires_override,
        },
      });
    },
    onSuccess: () => {
      toast.success(
        editingRule
          ? 'Perubahan aturan interaksi obat berhasil disimpan.'
          : 'Aturan interaksi obat berhasil ditambahkan.',
      );
      closeDrawer();
      void qc.invalidateQueries({ queryKey: ['pharmacy', orgId, 'drug-interactions'] });
    },
    onError: (e) => {
      const msg = describeApiError(e, 'Gagal menyimpan aturan interaksi obat.');
      setApiError(msg);
      toast.error(msg);
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/pharmacy/drug-interactions/${id}`, {
        method: 'DELETE',
        organizationId: orgId,
      }),
    onSuccess: () => {
      toast.success('Aturan interaksi obat berhasil dihapus.');
      setDeleteTarget(null);
      setDeleteError(null);
      void qc.invalidateQueries({ queryKey: ['pharmacy', orgId, 'drug-interactions'] });
    },
    onError: (e) => {
      const msg = describeApiError(e, 'Gagal menghapus aturan interaksi obat.');
      setDeleteError(msg);
      toast.error(msg);
    },
  });

  return (
    <>
      <Panel
        title={`Aturan Interaksi Obat (${meta.totalItems})`}
        description="Sistem memberi peringatan klinis otomatis saat dua obat berisiko diresepkan bersamaan."
        actions={
          <Button
            type="button"
            size="sm"
            iconLeft={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={openCreateDrawer}
          >
            Tambah Aturan Interaksi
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
              placeholder="Cari nama obat atau panduan interaksi…"
              className="pl-9"
              aria-label="Cari aturan interaksi obat"
            />
          </div>
        </div>

        {interactionsQuery.isError ? (
          <ErrorState
            error={interactionsQuery.error}
            onRetry={() => void interactionsQuery.refetch()}
          />
        ) : interactionsQuery.isLoading && items.length === 0 ? (
          <p className="text-sm text-ink-soft">Memuat daftar aturan interaksi obat…</p>
        ) : items.length === 0 ? (
          <EmptyState
            compact
            icon={<AlertTriangle className="h-5 w-5" aria-hidden="true" />}
            title={
              debouncedSearch.trim()
                ? 'Aturan interaksi tidak ditemukan'
                : 'Belum ada aturan interaksi obat'
            }
            description={
              debouncedSearch.trim()
                ? 'Coba ubah kata kunci pencarian Anda.'
                : 'Tambahkan pasangan obat yang tidak boleh diberikan bersamaan atau memerlukan pemantauan khusus.'
            }
            action={
              !debouncedSearch.trim() ? (
                <Button
                  type="button"
                  size="sm"
                  iconLeft={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={openCreateDrawer}
                >
                  Tambah Aturan Interaksi
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="space-y-3">
            <div className="space-y-2.5">
              {items.map((rule) => (
                <div key={rule.id} className="rounded-xl border border-line bg-white p-4 text-sm">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-ink">
                          {rule.drug_a_generic_name} × {rule.drug_b_generic_name}
                        </p>
                        <Badge tone={severityBadgeTone(rule.severity)}>
                          {INTERACTION_SEVERITY_LABELS[rule.severity] ?? rule.severity}
                        </Badge>
                        {rule.requires_override && <Badge tone="warn">Wajib Override</Badge>}
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-ink-soft">
                        {rule.clinical_guidance}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        iconLeft={<Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
                        onClick={() => openEditDrawer(rule)}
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
                          setDeleteTarget(rule);
                        }}
                      >
                        Hapus
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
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
        title={editingRule ? 'Ubah Aturan Interaksi Obat' : 'Tambah Aturan Interaksi Obat'}
        description={
          editingRule
            ? `Perbarui tingkat keparahan atau panduan klinis untuk pasangan ${editingRule.drug_a_generic_name} × ${editingRule.drug_b_generic_name}.`
            : 'Pilih dua profil obat yang memiliki interaksi klinis agar sistem memberi peringatan saat peresepan.'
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
              form="drug-interaction-drawer-form"
              loading={saveMut.isPending}
              disabled={saveMut.isPending}
              iconLeft={
                editingRule ? (
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                )
              }
            >
              {editingRule ? 'Simpan Perubahan' : 'Simpan Aturan Interaksi'}
            </Button>
          </>
        }
      >
        <form
          id="drug-interaction-drawer-form"
          noValidate
          onSubmit={form.handleSubmit((v) => {
            setApiError(null);
            saveMut.mutate(v);
          })}
          className="space-y-4"
        >
          {apiError && <Alert tone="danger">{apiError}</Alert>}

          {editingRule ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Obat A" htmlFor="interaction-drug-a-readonly">
                <Input
                  id="interaction-drug-a-readonly"
                  value={editingRule.drug_a_generic_name}
                  disabled
                />
              </Field>
              <Field label="Obat B" htmlFor="interaction-drug-b-readonly">
                <Input
                  id="interaction-drug-b-readonly"
                  value={editingRule.drug_b_generic_name}
                  disabled
                />
              </Field>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Obat A"
                htmlFor="drug_profile_a_id"
                required
                error={form.errors.drug_profile_a_id}
              >
                <Select
                  id="drug_profile_a_id"
                  value={form.values.drug_profile_a_id}
                  invalid={Boolean(form.errors.drug_profile_a_id)}
                  disabled={allProfilesQuery.isLoading}
                  options={profileOptions}
                  placeholder={
                    allProfilesQuery.isLoading ? 'Memuat profil obat…' : 'Pilih obat pertama…'
                  }
                  onChange={(e) => form.setValue('drug_profile_a_id', e.target.value)}
                />
              </Field>
              <Field
                label="Obat B"
                htmlFor="drug_profile_b_id"
                required
                error={form.errors.drug_profile_b_id}
              >
                <Select
                  id="drug_profile_b_id"
                  value={form.values.drug_profile_b_id}
                  invalid={Boolean(form.errors.drug_profile_b_id)}
                  disabled={allProfilesQuery.isLoading}
                  options={profileOptions}
                  placeholder={
                    allProfilesQuery.isLoading ? 'Memuat profil obat…' : 'Pilih obat kedua…'
                  }
                  onChange={(e) => form.setValue('drug_profile_b_id', e.target.value)}
                />
              </Field>
            </div>
          )}

          <Field
            label="Tingkat Keparahan"
            htmlFor="severity"
            required
            error={form.errors.severity}
            hint="Interaksi Berat (SEVERE) dan Kritis (CRITICAL) sangat disarankan memerlukan konfirmasi override klinis."
          >
            <Select
              id="severity"
              value={form.values.severity}
              invalid={Boolean(form.errors.severity)}
              options={INTERACTION_SEVERITY_OPTIONS}
              placeholder="Pilih tingkat keparahan…"
              onChange={(e) => {
                const next = e.target.value as DrugInteractionFormValues['severity'];
                form.setValue('severity', next);
                form.setValue('requires_override', next === 'SEVERE' || next === 'CRITICAL');
              }}
            />
          </Field>

          <Field
            label="Panduan Klinis"
            htmlFor="clinical_guidance"
            required
            error={form.errors.clinical_guidance}
          >
            <Textarea
              id="clinical_guidance"
              rows={3}
              value={form.values.clinical_guidance}
              invalid={Boolean(form.errors.clinical_guidance)}
              placeholder="Contoh: Risiko tukak lambung & perdarahan saluran cerna jika NSAID diberikan bersamaan dengan kortikosteroid."
              onChange={(e) => form.setValue('clinical_guidance', e.target.value)}
              onBlur={() => form.blur('clinical_guidance')}
            />
          </Field>

          <CheckboxField
            name="requires_override"
            label="Wajib konfirmasi override dokter hewan saat diresepkan bersamaan"
            checked={form.values.requires_override}
            onChange={(e) => form.setValue('requires_override', e.target.checked)}
          />
        </form>
      </Drawer>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        tone="danger"
        title="Hapus aturan interaksi obat?"
        description={
          <div className="space-y-3">
            <p>
              Aturan interaksi antara{' '}
              <strong className="text-ink">
                {deleteTarget?.drug_a_generic_name} × {deleteTarget?.drug_b_generic_name}
              </strong>{' '}
              akan dihapus dan tidak lagi memicu peringatan klinis otomatis.
            </p>
            {deleteError && <Alert tone="danger">{deleteError}</Alert>}
          </div>
        }
        confirmLabel="Ya, hapus aturan"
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
