'use client';

import { useQuery } from '@tanstack/react-query';
import { ListOrdered, Plus } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { QueueTicketCard } from '@/components/scheduling/queue-ticket-card';
import { QUEUE_SERVICE_OPTIONS } from '@/components/scheduling/scheduling.constants';
import type { QueueTicketItem } from '@/components/scheduling/scheduling.types';
import { EmptyState } from '@/components/ui/empty-state';
import { Input, Select } from '@/components/ui/field';
import { apiRequest } from '@/lib/api-client';

export function QueuesPageContent({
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
  const [queueDate, setQueueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [serviceType, setServiceType] = useState('');
  const canManage = can('scheduling.appointment.manage');

  const query = useQuery({
    queryKey: ['queues', orgId, branchId, queueDate, serviceType],
    enabled: Boolean(branchId),
    queryFn: async () => {
      const qs = new URLSearchParams({ queue_date: queueDate });
      if (serviceType) qs.set('service_type', serviceType);
      return (
        await apiRequest<{ items: QueueTicketItem[] }>(`/queues?${qs.toString()}`, {
          organizationId: orgId,
          branchId,
        })
      ).data.items;
    },
  });

  const tickets = query.data ?? [];
  const waiting = tickets.filter((t) => t.status === 'WAITING' || t.status === 'SKIPPED');
  const active = tickets.filter((t) => t.status === 'CALLED' || t.status === 'IN_SERVICE');
  const finished = tickets.filter((t) => t.status === 'COMPLETED' || t.status === 'CANCELLED');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <Input
            type="date"
            value={queueDate}
            onChange={(e) => setQueueDate(e.target.value)}
            className="w-full sm:w-44"
            aria-label="Tanggal antrean"
          />
          <Select
            placeholder="Semua loket layanan"
            value={serviceType}
            onChange={(e) => setServiceType(e.target.value)}
            className="w-full sm:w-48"
            aria-label="Filter jenis layanan antrean"
          >
            <option value="">Semua loket layanan</option>
            {QUEUE_SERVICE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </div>

        {canManage && branchId && (
          <Link
            href={`/org/${orgSlug}/queues/new`}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-forest-700 px-4 text-sm font-medium text-paper shadow-xs transition-colors hover:bg-forest-800"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Tiket walk-in
          </Link>
        )}
      </div>

      {query.isLoading ? (
        <p className="text-sm text-ink-soft">Memuat papan antrean cabang...</p>
      ) : tickets.length === 0 ? (
        <EmptyState
          icon={<ListOrdered className="h-5 w-5" aria-hidden="true" />}
          title="Belum ada antrean pada tanggal ini"
          description="Terbitkan tiket walk-in baru atau lakukan check-in dari halaman Janji Temu."
          action={
            canManage && branchId ? (
              <Link
                href={`/org/${orgSlug}/queues/new`}
                className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-3.5 text-sm font-medium text-paper hover:bg-forest-800"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Tiket walk-in
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-5 lg:grid-cols-3">
          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-mute">
              Menunggu ({waiting.length})
            </h3>
            {waiting.map((t) => (
              <QueueTicketCard
                key={t.id}
                orgId={orgId}
                branchId={branchId}
                ticket={t}
                canManage={canManage}
              />
            ))}
          </section>

          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-forest-700">
              Dipanggil / Dilayani ({active.length})
            </h3>
            {active.map((t) => (
              <QueueTicketCard
                key={t.id}
                orgId={orgId}
                branchId={branchId}
                ticket={t}
                canManage={canManage}
              />
            ))}
          </section>

          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-mute">
              Selesai / Dibatalkan ({finished.length})
            </h3>
            {finished.map((t) => (
              <QueueTicketCard
                key={t.id}
                orgId={orgId}
                branchId={branchId}
                ticket={t}
                canManage={canManage}
              />
            ))}
          </section>
        </div>
      )}
    </div>
  );
}
