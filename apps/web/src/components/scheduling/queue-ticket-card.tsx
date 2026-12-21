'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import { QUEUE_STATUS_LABELS } from './scheduling.constants';
import type { QueueTicketItem } from './scheduling.types';

interface QueueTicketCardProps {
  orgId: string;
  branchId: string | undefined;
  ticket: QueueTicketItem;
  canManage: boolean;
}

export function QueueTicketCard({ orgId, branchId, ticket, canManage }: QueueTicketCardProps) {
  const queryClient = useQueryClient();

  const transition = useMutation({
    mutationFn: (action: 'call' | 'start' | 'complete' | 'skip') =>
      apiRequest<QueueTicketItem>(`/queues/${ticket.id}/${action}`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {},
      }),
    onSuccess: () => {
      toast.success(`Status tiket ${ticket.ticket_number} diperbarui.`);
      void queryClient.invalidateQueries({ queryKey: ['queues', orgId, branchId] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal memperbarui status antrean.')),
  });

  const st = ticket.status;
  return (
    <div className="rounded-xl border border-line bg-white p-4 shadow-xs">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-lg font-bold text-forest-800">
              {ticket.ticket_number}
            </span>
            {ticket.priority > 0 && <Badge tone="clay">Prioritas {ticket.priority}</Badge>}
          </div>
          <p className="mt-1 text-sm font-medium text-ink">{ticket.pet_name}</p>
          <p className="text-xs text-ink-muted">{ticket.owner_name ?? 'Pemilik belum tercatat'}</p>
        </div>
        <Badge tone={st === 'IN_SERVICE' || st === 'CALLED' ? 'forest' : 'neutral'}>
          {QUEUE_STATUS_LABELS[st] ?? st}
        </Badge>
      </div>

      <div className="mt-3 flex items-center justify-between text-[11px] text-ink-muted">
        <span>{ticket.service_type}</span>
        <span>Masuk {formatDateTime(ticket.created_at)}</span>
      </div>

      {canManage &&
        (st === 'WAITING' || st === 'CALLED' || st === 'IN_SERVICE' || st === 'SKIPPED') && (
          <div className="mt-3 flex flex-wrap gap-1.5 border-t border-line pt-3">
            {(st === 'WAITING' || st === 'SKIPPED') && (
              <Button
                size="sm"
                variant="secondary"
                disabled={transition.isPending}
                onClick={() => transition.mutate('call')}
              >
                Panggil
              </Button>
            )}
            {(st === 'WAITING' || st === 'CALLED') && (
              <Button
                size="sm"
                disabled={transition.isPending}
                onClick={() => transition.mutate('start')}
              >
                Mulai layanan
              </Button>
            )}
            {(st === 'CALLED' || st === 'IN_SERVICE') && (
              <Button
                size="sm"
                disabled={transition.isPending}
                onClick={() => transition.mutate('complete')}
              >
                Selesai
              </Button>
            )}
            {(st === 'WAITING' || st === 'CALLED') && (
              <Button
                size="sm"
                variant="ghost"
                disabled={transition.isPending}
                onClick={() => transition.mutate('skip')}
              >
                Lewati
              </Button>
            )}
          </div>
        )}
    </div>
  );
}
