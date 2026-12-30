'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Plus, Receipt, Search, Stethoscope } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import {
  ENCOUNTER_CREATE_INITIAL,
  ENCOUNTER_STATUS_LABELS,
  ENCOUNTER_STATUS_TONES,
} from '@/components/clinical/clinical.constants';
import {
  createEncounterSchema,
  type CreateEncounterValues,
} from '@/components/clinical/clinical.schemas';
import type {
  EncounterDetailPayload,
  EncounterSummaryItem,
} from '@/components/clinical/clinical.types';
import { applyApiError } from '@/components/clinical/clinical.utils';
import { DataTable } from '@/components/data-table';
import { QuickBillDrawer } from '@/components/finance/quick-bill-drawer';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Alert } from '@/components/ui/feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { TapInfoPopover } from '@/components/ui/tap-info-popover';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { usePetCombobox } from '@/hooks/use-entity-comboboxes';
import { useIsMobile } from '@/hooks/use-is-mobile';
import { useMobileAccumulatedRows } from '@/hooks/use-mobile-accumulated-rows';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';

function getEncounterInvoiceBadgeTone(
  status: string | null | undefined,
): 'forest' | 'ochre' | 'neutral' {
  if (status === 'PAID') return 'forest';
  if (status === 'ISSUED' || status === 'PARTIALLY_PAID') return 'ochre';
  return 'neutral';
}

export function EncountersPageContent({
  orgId,
  orgSlug,
  branchId,
  can,
}: {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  can: (p: string) => boolean;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const isMobile = useIsMobile();
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 350);
  const [status, setStatus] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [billingTarget, setBillingTarget] = useState<EncounterSummaryItem | null>(null);

  const canDraft = can('clinical.encounter.draft');
  const canIssueInvoice = can('finance.invoice.manage');
  const canReadInvoice = can('finance.invoice.read');
  const canViewInvoice = canIssueInvoice || canReadInvoice;
  const canRecordPayment = can('finance.payment.record');
  const filterKey = `${debouncedSearch.trim()}|${status}`;
  const pagination = useServerPagination(10, filterKey);

  const form = useZodForm(createEncounterSchema, ENCOUNTER_CREATE_INITIAL);
  const petCombo = usePetCombobox(orgId, { enabled: createOpen });

  const query = useQuery({
    queryKey: [
      'encounters',
      orgId,
      branchId,
      debouncedSearch.trim(),
      status,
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
      if (status) qs.set('status', status);
      const res = await apiRequest<{ items: EncounterSummaryItem[] }>(
        `/encounters?${qs.toString()}`,
        {
          organizationId: orgId,
          branchId,
        },
      );
      return { items: res.data.items, pagination: res.meta };
    },
  });

  const createMutation = useMutation({
    mutationFn: (values: CreateEncounterValues) =>
      apiRequest<EncounterDetailPayload>('/encounters', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          pet_id: values.pet_id,
          chief_complaint: values.chief_complaint?.trim() || undefined,
        },
      }),
    onMutate: () => setCreateError(null),
    onSuccess: (res) => {
      toast.success('Kunjungan klinis baru dibuka.');
      form.reset(ENCOUNTER_CREATE_INITIAL);
      setCreateError(null);
      setCreateOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['encounters', orgId] });
      router.push(`/org/${orgSlug}/clinical/encounters/${res.data.id}`);
    },
    onError: (err) => {
      const msg = applyApiError(
        err,
        form.setFieldError,
        ['pet_id', 'chief_complaint'],
        'Gagal membuka kunjungan klinis.',
      );
      setCreateError(msg);
      toast.error(msg);
    },
  });

  const openCreateDrawer = () => {
    form.reset(ENCOUNTER_CREATE_INITIAL);
    setCreateError(null);
    setCreateOpen(true);
  };

  const columns = useMemo<ColumnDef<EncounterSummaryItem>[]>(
    () => [
      {
        accessorKey: 'occurred_at',
        header: 'Waktu kunjungan',
        cell: ({ row }) => (
          <Link
            href={`/org/${orgSlug}/clinical/encounters/${row.original.id}`}
            className="font-medium text-ink hover:text-forest-700 hover:underline"
          >
            {formatDateTime(row.original.occurred_at)}
          </Link>
        ),
      },
      {
        accessorKey: 'pet_name',
        header: 'Pasien & pemilik',
        cell: ({ row }) => (
          <div className="text-xs">
            <div className="font-semibold text-ink">{row.original.pet_name}</div>
            <div className="text-ink-mute">
              {row.original.owner_name ?? '—'} · {row.original.species_name}
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'chief_complaint',
        header: 'Keluhan utama',
        cell: ({ row }) =>
          row.original.chief_complaint ? (
            <TapInfoPopover
              label="Keluhan Utama"
              text={row.original.chief_complaint}
              clampLines={1}
              copyable={false}
              className="text-xs text-ink-soft"
            />
          ) : (
            <span className="text-xs text-ink-soft">—</span>
          ),
      },
      {
        accessorKey: 'author_name',
        header: 'Dokter / Penulis',
        cell: ({ row }) => <span className="text-xs">{row.original.author_name ?? '—'}</span>,
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => {
          const enc = row.original;
          const hasInvoice = Boolean(enc.invoice_id && enc.invoice_number);
          return (
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone={ENCOUNTER_STATUS_TONES[enc.status] ?? 'neutral'}>
                {ENCOUNTER_STATUS_LABELS[enc.status] ?? enc.status}
              </Badge>
              {hasInvoice &&
                (canViewInvoice && Boolean(branchId) ? (
                  <button
                    type="button"
                    onClick={() => setBillingTarget(enc)}
                    className="inline-flex cursor-pointer rounded-full transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-600/40"
                    title="Lihat ringkasan faktur & cetak A4"
                  >
                    <Badge
                      tone={getEncounterInvoiceBadgeTone(enc.invoice_status)}
                      className="gap-1 font-mono text-[11px]"
                    >
                      <Receipt className="h-3 w-3" aria-hidden="true" />
                      Faktur #{enc.invoice_number}
                    </Badge>
                  </button>
                ) : (
                  <Badge
                    tone={getEncounterInvoiceBadgeTone(enc.invoice_status)}
                    className="gap-1 font-mono text-[11px]"
                  >
                    <Receipt className="h-3 w-3" aria-hidden="true" />
                    Faktur #{enc.invoice_number}
                  </Badge>
                ))}
            </div>
          );
        },
      },
      {
        id: 'actions',
        header: 'Aksi',
        enableSorting: false,
        cell: ({ row }) => {
          const enc = row.original;
          const hasInvoice = Boolean(enc.invoice_id && enc.invoice_number);
          const canCreateBillRow =
            canIssueInvoice && !hasInvoice && Boolean(branchId) && enc.status !== 'VOIDED';
          const canViewInvoiceRow = hasInvoice && canViewInvoice && Boolean(branchId);
          return (
            <div className="flex flex-wrap items-center justify-end gap-1.5">
              {(canCreateBillRow || canViewInvoiceRow) && (
                <Button
                  type="button"
                  size="sm"
                  variant={hasInvoice ? 'secondary' : 'primary'}
                  className="whitespace-nowrap"
                  onClick={() => setBillingTarget(enc)}
                >
                  <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
                  {hasInvoice ? 'Lihat Faktur' : 'Buat Tagihan / Faktur'}
                </Button>
              )}
              <Link href={`/org/${orgSlug}/clinical/encounters/${enc.id}`}>
                <Button type="button" size="sm" variant="secondary">
                  Detail
                </Button>
              </Link>
            </div>
          );
        },
      },
    ],
    [orgSlug, canIssueInvoice, canViewInvoice, branchId],
  );

  const rawItems = query.data?.items ?? [];
  const items = useMobileAccumulatedRows(rawItems, {
    page: pagination.page,
    filterKey,
    isMobile,
    isPlaceholderData: query.isPlaceholderData,
    getKey: (enc) => enc.id,
  });
  const meta = pagination.resolveMeta(query.data?.pagination, rawItems.length);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative w-full max-w-sm flex-1 sm:min-w-[220px]">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari pasien, pemilik, keluhan, atau dokter…"
              className="pl-9"
            />
          </div>
          <Select
            placeholder="Semua status rekam medis"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="w-full sm:w-56"
            aria-label="Filter status kunjungan klinis"
          >
            <option value="">Semua status rekam medis</option>
            {Object.entries(ENCOUNTER_STATUS_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </Select>
        </div>

        {canDraft && branchId && (
          <Button type="button" onClick={openCreateDrawer}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Kunjungan Baru
          </Button>
        )}
      </div>

      <Panel flush>
        <DataTable
          columns={columns}
          data={items}
          isLoading={query.isLoading && items.length === 0}
          disablePagination
          emptyIcon={<Stethoscope className="h-5 w-5" aria-hidden="true" />}
          emptyTitle="Belum ada kunjungan klinis"
          emptyDescription="Buka catatan pemeriksaan baru untuk mencatat keluhan, pemeriksaan fisik, diagnosis, dan rencana perawatan."
          emptyAction={
            canDraft && branchId ? (
              <Button type="button" size="sm" onClick={openCreateDrawer}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Kunjungan Baru
              </Button>
            ) : undefined
          }
        />
        {items.length > 0 && (
          <TablePagination
            {...meta}
            pageSizeOptions={[10, 25, 50]}
            onPageChange={pagination.setPage}
            onPageSizeChange={pagination.setPageSize}
            mobileInfinite={{
              enabled: true,
              loadedCount: items.length,
              isLoadingMore: query.isFetching && pagination.page > 1,
              onLoadMore: () => pagination.setPage(pagination.page + 1),
            }}
          />
        )}
      </Panel>

      <Drawer
        open={createOpen}
        onClose={() => {
          if (!createMutation.isPending) setCreateOpen(false);
        }}
        title="Mulai Kunjungan Klinis Baru"
        description="Catatan pemeriksaan dimulai sebagai draf SOAP dan dapat disunting sebelum difinalisasi."
        size="md"
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={createMutation.isPending}
              onClick={() => setCreateOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="encounter-create-drawer-form"
              loading={createMutation.isPending}
              disabled={!branchId}
            >
              Buka Catatan Pemeriksaan
            </Button>
          </>
        }
      >
        <form
          id="encounter-create-drawer-form"
          noValidate
          onSubmit={form.handleSubmit((v) => createMutation.mutate(v))}
          className="space-y-4"
        >
          {createError && <Alert tone="danger">{createError}</Alert>}
          <Field label="Pasien hewan" htmlFor="drawer-enc-pet" required error={form.errors.pet_id}>
            <Select
              id="drawer-enc-pet"
              placeholder="Pilih pasien hewan…"
              invalid={Boolean(form.errors.pet_id)}
              value={form.values.pet_id}
              {...petCombo.selectProps}
              onChange={(e) => form.setValue('pet_id', e.target.value)}
            />
          </Field>

          <Field
            label="Keluhan utama (opsional)"
            htmlFor="drawer-enc-complaint"
            error={form.errors.chief_complaint}
          >
            <Textarea
              id="drawer-enc-complaint"
              rows={3}
              placeholder="Contoh: Muntah 3 kali sejak pagi, nafsu makan menurun, lemas…"
              value={form.values.chief_complaint ?? ''}
              onChange={(e) => form.setValue('chief_complaint', e.target.value)}
            />
          </Field>
        </form>
      </Drawer>

      <QuickBillDrawer
        open={Boolean(billingTarget)}
        orgId={orgId}
        branchId={branchId}
        sourceType="ENCOUNTER"
        sourceId={billingTarget?.id}
        title={
          billingTarget
            ? billingTarget.invoice_id
              ? `Faktur Kunjungan — ${billingTarget.pet_name}`
              : `Buat Tagihan Kunjungan — ${billingTarget.pet_name}`
            : 'Buat Tagihan Kunjungan Klinis'
        }
        canIssueInvoice={canIssueInvoice}
        canRecordPayment={canRecordPayment}
        onClose={() => setBillingTarget(null)}
        onSuccess={async () => {
          await queryClient.invalidateQueries({ queryKey: ['encounters', orgId] });
        }}
      />
    </div>
  );
}
