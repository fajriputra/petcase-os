'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { BedDouble, Plus } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest } from '@/lib/api-client';
import { ACUITY_META, ADMISSION_STATUS_META } from './hospital.constants';
import type { AdmissionListItem, HospitalWardItem } from './hospital.types';

export function WardBoardPanel({
  orgSlug,
  orgId,
  branchId,
  canManageFacility,
  canManageAdmission,
}: {
  orgSlug: string;
  orgId: string;
  branchId: string | undefined;
  canManageFacility: boolean;
  canManageAdmission: boolean;
}) {
  const [statusFilter, setStatusFilter] = useState('');
  const pagination = useServerPagination(10, statusFilter);

  const wardsQuery = useQuery({
    queryKey: ['hospital-wards', orgId, branchId],
    enabled: Boolean(branchId),
    queryFn: async () =>
      (await apiRequest<HospitalWardItem[]>('/wards', { organizationId: orgId, branchId })).data,
  });

  const admissionsQuery = useQuery({
    queryKey: [
      'hospital-admissions',
      orgId,
      branchId,
      statusFilter,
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
      if (statusFilter) qs.set('status', statusFilter);
      return apiRequest<AdmissionListItem[]>(`/admissions?${qs.toString()}`, {
        organizationId: orgId,
        branchId,
      });
    },
  });

  const admissions = admissionsQuery.data?.data ?? [];
  const meta = pagination.resolveMeta(admissionsQuery.data?.meta, admissions.length);

  return (
    <div className="space-y-6">
      <Panel
        title="Papan Bangsal & Ketersediaan Tempat Tidur"
        description="Pantau ketersediaan tempat tidur rawat inap pada cabang aktif."
        actions={
          <>
            {canManageFacility && (
              <Link
                href={`/org/${orgSlug}/hospital/wards/new`}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line-strong bg-white px-3 text-xs font-medium text-ink transition-colors hover:bg-paper-deep"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Bangsal Baru
              </Link>
            )}
            {canManageAdmission && (
              <Link
                href={`/org/${orgSlug}/hospital/admissions/new`}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-3 text-xs font-medium text-paper shadow-xs transition-colors hover:bg-forest-800"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Rawat Inap Baru
              </Link>
            )}
          </>
        }
      >
        {!wardsQuery.isLoading && (wardsQuery.data ?? []).length === 0 ? (
          <EmptyState
            compact
            icon={<BedDouble className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada bangsal rawat inap"
            description="Tambahkan bangsal dan tempat tidur untuk mulai menerima pasien rawat inap."
          />
        ) : (
          <div className="space-y-4">
            {(wardsQuery.data ?? []).map((ward) => (
              <div key={ward.id} className="rounded-xl border border-line bg-paper/40 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-ink-soft">
                      {ward.code}
                    </span>
                    <h3 className="font-semibold text-ink">{ward.name}</h3>
                    {ward.is_isolation && <Badge tone="warn">Isolasi</Badge>}
                  </div>
                  <span className="text-xs text-ink-soft">{ward.rooms.length} ruang</span>
                </div>
                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  {ward.rooms.flatMap((room) =>
                    room.beds.map((bed) => (
                      <div
                        key={bed.id}
                        className="rounded-lg border border-line bg-white p-3 text-xs shadow-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="flex items-center gap-1.5 font-mono font-semibold text-ink">
                            <BedDouble className="h-3.5 w-3.5 text-forest-700" />
                            {bed.code}
                          </span>
                          <Badge tone={bed.is_occupied ? 'ochre' : 'ok'}>
                            {bed.is_occupied ? 'Terisi' : 'Kosong'}
                          </Badge>
                        </div>
                        <p className="mt-1 text-ink-soft">{room.name}</p>
                        {bed.active_pet_name && (
                          <p className="mt-1.5 font-medium text-ink">
                            Pasien: {bed.active_pet_name}
                          </p>
                        )}
                      </div>
                    )),
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>

      <Panel
        title={`Daftar Pasien Rawat Inap (${meta.totalItems})`}
        actions={
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-44"
            aria-label="Filter status rawat inap"
          >
            <option value="">Semua status</option>
            {Object.entries(ADMISSION_STATUS_META).map(([key, cfg]) => (
              <option key={key} value={key}>
                {cfg.label}
              </option>
            ))}
          </Select>
        }
      >
        {!admissionsQuery.isLoading && admissions.length === 0 ? (
          <EmptyState
            compact
            icon={<BedDouble className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada pasien rawat inap"
            description="Pasien yang sedang menjalani perawatan rawat inap akan muncul di sini."
          />
        ) : (
          <div className="space-y-3">
            <div className="space-y-2.5">
              {admissions.map((adm) => {
                const st = ADMISSION_STATUS_META[adm.status] ?? {
                  label: adm.status,
                  tone: 'neutral' as const,
                };
                const ac = ACUITY_META[adm.acuity_level] ?? {
                  label: adm.acuity_level,
                  tone: 'neutral' as const,
                };
                return (
                  <div
                    key={adm.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line p-3.5"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/org/${orgSlug}/hospital/admissions/${adm.id}`}
                          className="font-semibold text-forest-700 hover:underline"
                        >
                          {adm.pet_name ?? adm.pet_id}
                        </Link>
                        <Badge tone={st.tone}>{st.label}</Badge>
                        <Badge tone={ac.tone}>Kondisi: {ac.label}</Badge>
                      </div>
                      <p className="mt-0.5 text-xs text-ink-soft">
                        Masuk: {new Date(adm.admitted_at).toLocaleString('id-ID')}
                        {adm.active_bed_code
                          ? ` · Tempat Tidur ${adm.active_bed_code} (${adm.active_ward_name ?? ''})`
                          : ' · Belum ditempatkan'}
                      </p>
                    </div>
                    <Link href={`/org/${orgSlug}/hospital/admissions/${adm.id}`}>
                      <Button size="sm" variant="secondary">
                        Buka Rekam Rawat
                      </Button>
                    </Link>
                  </div>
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
    </div>
  );
}
