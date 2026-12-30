'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckSquare,
  Clock,
  PawPrint,
  Pencil,
  Plus,
  Search,
  Trash2,
  User,
} from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Input, Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { formatDateTime, formatEnumLabel } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import {
  INCIDENT_STATUS_FILTER_OPTIONS,
  INCIDENT_STATUS_META,
  INCIDENT_TYPE_OPTIONS,
  SEVERITY_META,
  SEVERITY_OPTIONS,
} from './governance.constants';
import type { ClinicalIncidentItem } from './governance.types';
import { IncidentDetailCapaDrawer } from './incident-detail-capa-drawer';
import { IncidentFormDrawer } from './incident-form-drawer';

const TYPE_FILTER_OPTIONS = [{ value: '', label: 'Semua kategori' }, ...INCIDENT_TYPE_OPTIONS];
const SEVERITY_FILTER_OPTIONS = [{ value: '', label: 'Semua dampak' }, ...SEVERITY_OPTIONS];

export function ClinicalIncidentsPanel({
  orgId,
  branchId,
  canManage,
}: {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  canManage: boolean;
}) {
  const qc = useQueryClient();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingIncident, setEditingIncident] = useState<ClinicalIncidentItem | null>(null);
  const [detailIncidentId, setDetailIncidentId] = useState<string | null>(null);
  const [deletingIncident, setDeletingIncident] = useState<ClinicalIncidentItem | null>(null);

  const debouncedSearch = useDebouncedValue(search, 350);
  const filterKey = `${debouncedSearch.trim()}|${statusFilter}|${severityFilter}|${typeFilter}`;
  const pagination = useServerPagination(10, filterKey);

  const incidentsQuery = useQuery({
    queryKey: [
      'clinical-incidents',
      orgId,
      branchId,
      debouncedSearch.trim(),
      statusFilter,
      severityFilter,
      typeFilter,
      pagination.page,
      pagination.pageSize,
    ],
    enabled: Boolean(branchId),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      if (statusFilter) qs.set('status', statusFilter);
      if (severityFilter) qs.set('severity', severityFilter);
      if (typeFilter) qs.set('incident_type', typeFilter);
      const res = await apiRequest<ClinicalIncidentItem[]>(`/clinical-incidents?${qs.toString()}`, {
        organizationId: orgId,
        branchId,
      });
      return { items: extractList<ClinicalIncidentItem>(res.data), meta: res.meta };
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/clinical-incidents/${id}`, {
        method: 'DELETE',
        organizationId: orgId,
        branchId,
      }),
    onSuccess: async () => {
      toast.success('Laporan insiden berhasil dihapus.');
      setDeletingIncident(null);
      await qc.invalidateQueries({ queryKey: ['clinical-incidents', orgId, branchId] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal menghapus laporan insiden.')),
  });

  const items = incidentsQuery.data?.items ?? [];
  const meta = pagination.resolveMeta(incidentsQuery.data?.meta, items.length);
  const activeDetailIncident = items.find((i) => i.id === detailIncidentId) ?? null;

  return (
    <>
      <Panel
        title={`Pelaporan Insiden & Tindak Lanjut CAPA (${meta.totalItems})`}
        description="Catat kejadian operasional atau klinis, pantau investigasi, serta kelola tindakan perbaikan (CAPA) di cabang."
        actions={
          canManage ? (
            <Button
              type="button"
              size="sm"
              iconLeft={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => {
                setEditingIncident(null);
                setFormOpen(true);
              }}
            >
              Laporkan Insiden
            </Button>
          ) : undefined
        }
      >
        <div className="mb-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_170px_170px_200px]">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kronologi, pasien, pelapor…"
              className="h-9 pl-9"
            />
          </div>
          <Select
            aria-label="Filter tingkat dampak insiden"
            value={severityFilter}
            options={SEVERITY_FILTER_OPTIONS}
            onChange={(e) => setSeverityFilter(e.target.value)}
          />
          <Select
            aria-label="Filter status insiden"
            value={statusFilter}
            options={INCIDENT_STATUS_FILTER_OPTIONS}
            onChange={(e) => setStatusFilter(e.target.value)}
          />
          <Select
            aria-label="Filter kategori insiden"
            value={typeFilter}
            options={TYPE_FILTER_OPTIONS}
            onChange={(e) => setTypeFilter(e.target.value)}
          />
        </div>

        {incidentsQuery.isError ? (
          <ErrorState error={incidentsQuery.error} onRetry={() => void incidentsQuery.refetch()} />
        ) : incidentsQuery.isLoading && items.length === 0 ? (
          <Skeleton className="h-44 w-full" />
        ) : items.length === 0 ? (
          <EmptyState
            compact
            icon={<AlertTriangle className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada laporan insiden"
            description={
              search || statusFilter || severityFilter || typeFilter
                ? 'Tidak ada laporan insiden yang cocok dengan filter saat ini.'
                : 'Laporan kejadian dan tindak lanjut perbaikan cabang akan tercatat di sini.'
            }
          />
        ) : (
          <div className="space-y-3">
            <div className="space-y-2.5">
              {items.map((inc) => {
                const sev = SEVERITY_META[inc.severity] ?? {
                  label: formatEnumLabel(inc.severity),
                  tone: 'neutral' as const,
                };
                const st = INCIDENT_STATUS_META[inc.status] ?? {
                  label: formatEnumLabel(inc.status),
                  tone: 'neutral' as const,
                };
                const totalCapas = inc.corrective_actions.length;
                const doneCapas = inc.corrective_actions.filter((a) =>
                  Boolean(a.completed_at),
                ).length;
                const canDelete = canManage && inc.status === 'REPORTED' && doneCapas === 0;

                return (
                  <article
                    key={inc.id}
                    className="rounded-xl border border-line bg-white p-4 transition-colors hover:border-line-strong"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-ink">
                          {formatEnumLabel(inc.incident_type)}
                        </span>
                        <Badge tone={sev.tone}>{sev.label}</Badge>
                        <Badge tone={st.tone}>{st.label}</Badge>
                        {totalCapas > 0 && (
                          <Badge tone={doneCapas === totalCapas ? 'ok' : 'forest'}>
                            {doneCapas}/{totalCapas} CAPA selesai
                          </Badge>
                        )}
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs text-ink-mute">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        {formatDateTime(inc.occurred_at)}
                      </span>
                    </div>

                    <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-ink">
                      {inc.description}
                    </p>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-2.5">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-soft">
                        {inc.reported_by_name && (
                          <span className="inline-flex items-center gap-1">
                            <User className="h-3.5 w-3.5 text-ink-mute" aria-hidden="true" />
                            Pelapor: {inc.reported_by_name}
                          </span>
                        )}
                        {inc.pet_name && (
                          <span className="inline-flex items-center gap-1">
                            <PawPrint className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
                            Pasien: {inc.pet_name}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          iconLeft={<CheckSquare className="h-3.5 w-3.5" />}
                          onClick={() => setDetailIncidentId(inc.id)}
                        >
                          Detail & CAPA
                        </Button>
                        {canManage && inc.status !== 'CLOSED' && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            iconLeft={<Pencil className="h-3.5 w-3.5" />}
                            onClick={() => {
                              setEditingIncident(inc);
                              setFormOpen(true);
                            }}
                          >
                            Ubah
                          </Button>
                        )}
                        {canDelete && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            iconLeft={<Trash2 className="h-3.5 w-3.5 text-danger-600" />}
                            onClick={() => setDeletingIncident(inc)}
                          >
                            Hapus
                          </Button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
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

      <IncidentFormDrawer
        open={formOpen}
        editing={editingIncident}
        orgId={orgId}
        branchId={branchId}
        onClose={() => {
          setFormOpen(false);
          setEditingIncident(null);
        }}
      />

      <IncidentDetailCapaDrawer
        incident={activeDetailIncident}
        orgId={orgId}
        branchId={branchId}
        canManage={canManage}
        onClose={() => setDetailIncidentId(null)}
      />

      <ConfirmDialog
        open={Boolean(deletingIncident)}
        tone="danger"
        title="Hapus laporan insiden?"
        description={
          <>
            Laporan insiden{' '}
            <strong>{formatEnumLabel(deletingIncident?.incident_type)}</strong> berstatus Dilaporkan
            akan dihapus permanen beserta rencana CAPA yang belum selesai.
          </>
        }
        confirmLabel="Ya, Hapus Insiden"
        loading={deleteMutation.isPending}
        onCancel={() => setDeletingIncident(null)}
        onConfirm={() => {
          if (deletingIncident) deleteMutation.mutate(deletingIncident.id);
        }}
      />
    </>
  );
}
