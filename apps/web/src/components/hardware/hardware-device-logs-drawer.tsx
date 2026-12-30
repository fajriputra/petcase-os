'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { History } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { TablePagination } from '@/components/ui/pagination';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import {
  HARDWARE_CATEGORY_META,
  HARDWARE_EVENT_STATUS_META,
  HARDWARE_EVENT_TYPE_LABELS,
} from './hardware.constants';
import type { BranchHardwareDevice, HardwareDeviceEventItem } from './hardware.types';

interface HardwareDeviceLogsDrawerProps {
  device: BranchHardwareDevice | null;
  orgId: string;
  branchId: string;
  onClose: () => void;
}

export function HardwareDeviceLogsDrawer({
  device,
  orgId,
  branchId,
  onClose,
}: HardwareDeviceLogsDrawerProps) {
  const pagination = useServerPagination(15, device?.id);

  const logsQuery = useQuery({
    queryKey: [
      'hardware-device-events',
      orgId,
      branchId,
      device?.id,
      pagination.page,
      pagination.pageSize,
    ],
    enabled: Boolean(device),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      const res = await apiRequest<HardwareDeviceEventItem[]>(
        `/hardware/devices/${device!.id}/events?${qs.toString()}`,
        { organizationId: orgId, branchId },
      );
      return {
        items: Array.isArray(res.data) ? res.data : [],
        pagination: res.meta,
      };
    },
  });

  const items = logsQuery.data?.items ?? [];
  const meta = pagination.resolveMeta(logsQuery.data?.pagination, items.length);

  return (
    <Drawer
      open={Boolean(device)}
      size="md"
      title={device ? `Riwayat Log · ${device.name}` : 'Riwayat Log Perangkat'}
      description={
        device
          ? `${HARDWARE_CATEGORY_META[device.category].label} · Kode ${device.code}`
          : undefined
      }
      onClose={onClose}
      footer={
        <Button variant="secondary" onClick={onClose}>
          Tutup
        </Button>
      }
    >
      {logsQuery.isError ? (
        <ErrorState error={logsQuery.error} onRetry={() => void logsQuery.refetch()} />
      ) : logsQuery.isLoading && items.length === 0 ? (
        <div className="space-y-3">
          <Skeleton className="h-16 w-full rounded-xl" />
          <Skeleton className="h-16 w-full rounded-xl" />
          <Skeleton className="h-16 w-full rounded-xl" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          compact
          icon={<History className="h-5 w-5" />}
          title="Belum ada riwayat aktivitas"
          description="Aktivitas uji koneksi, perintah cetak, pembacaan timbangan, serta kiriman HL7/DICOM akan tercatat di sini."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-line bg-white">
          <div className="divide-y divide-line">
            {items.map((ev) => {
              const statusMeta = HARDWARE_EVENT_STATUS_META[ev.status] ?? {
                label: ev.status,
                tone: 'neutral' as const,
              };
              const eventLabel = HARDWARE_EVENT_TYPE_LABELS[ev.event_type] ?? ev.event_type;
              return (
                <div key={ev.id} className="space-y-1.5 px-4 py-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-ink">{eventLabel}</span>
                      <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
                    </div>
                    <span className="text-xs text-ink-mute">{formatDateTime(ev.created_at)}</span>
                  </div>
                  {ev.payload_summary && (
                    <p className="text-xs leading-relaxed text-ink-soft">{ev.payload_summary}</p>
                  )}
                </div>
              );
            })}
          </div>
          <TablePagination
            {...meta}
            pageSizeOptions={[15, 30, 50]}
            onPageChange={pagination.setPage}
            onPageSizeChange={pagination.setPageSize}
          />
        </div>
      )}
    </Drawer>
  );
}
