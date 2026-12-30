'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileText,
  Megaphone,
  PawPrint,
  Phone,
  Play,
  RotateCcw,
  SkipForward,
  Stethoscope,
  XCircle,
  Zap,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Select } from '@/components/ui/field';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatEnumLabel } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import {
  QUEUE_SERVICE_LABELS,
  QUEUE_STATUS_LABELS,
  QUEUE_TRIAGE_LEVELS,
  type QueueTriageLevel,
} from './scheduling.constants';
import type { QueueTicketItem } from './scheduling.types';
import { formatQueueWaitTime, getTriageLevel } from './scheduling.utils';

function TriageIcon({
  levelKey,
  className,
}: {
  levelKey: QueueTriageLevel['key'];
  className?: string;
}) {
  switch (levelKey) {
    case 'CRITICAL':
      return <AlertTriangle className={className} aria-hidden="true" />;
    case 'URGENT':
      return <Zap className={className} aria-hidden="true" />;
    case 'REGULAR':
      return <Stethoscope className={className} aria-hidden="true" />;
    default:
      return <Clock className={className} aria-hidden="true" />;
  }
}

interface QueueTicketCardProps {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  ticket: QueueTicketItem;
  canManage: boolean;
  nowMs: number;
}

export function QueueTicketCard({
  orgId,
  orgSlug,
  branchId,
  ticket,
  canManage,
  nowMs,
}: QueueTicketCardProps) {
  const queryClient = useQueryClient();
  const [confirmCancel, setConfirmCancel] = useState(false);

  const transition = useMutation({
    mutationFn: (action: 'call' | 'recall' | 'start' | 'complete' | 'skip' | 'cancel') =>
      apiRequest<QueueTicketItem>(`/queues/${ticket.id}/${action}`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {},
      }),
    onSuccess: (_res, action) => {
      const actionLabels: Record<typeof action, string> = {
        call: `Tiket ${ticket.ticket_number} dipanggil.`,
        recall: `Panggilan ulang tiket ${ticket.ticket_number} dikirim.`,
        start: `Layanan tiket ${ticket.ticket_number} dimulai.`,
        complete: `Tiket ${ticket.ticket_number} ditandai selesai.`,
        skip: `Tiket ${ticket.ticket_number} dilewati sementara.`,
        cancel: `Tiket ${ticket.ticket_number} telah dibatalkan.`,
      };
      toast.success(actionLabels[action]);
      setConfirmCancel(false);
      void queryClient.invalidateQueries({ queryKey: ['queues', orgId, branchId] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal memperbarui status antrean.')),
  });

  const priorityMutation = useMutation({
    mutationFn: (priority: number) =>
      apiRequest<QueueTicketItem>(`/queues/${ticket.id}`, {
        method: 'PATCH',
        organizationId: orgId,
        branchId,
        body: { priority },
      }),
    onSuccess: (res) => {
      const nextTriage = getTriageLevel(res.data.priority);
      toast.success(`Prioritas ${ticket.ticket_number} diubah ke ${nextTriage.label}.`);
      void queryClient.invalidateQueries({ queryKey: ['queues', orgId, branchId] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal mengubah prioritas tiket.')),
  });

  const st = ticket.status;
  const triage = getTriageLevel(ticket.priority);
  const serviceLabel =
    QUEUE_SERVICE_LABELS[ticket.service_type] ?? formatEnumLabel(ticket.service_type);
  const showWaitTimer = st === 'WAITING' || st === 'SKIPPED' || st === 'CALLED';
  const wait = formatQueueWaitTime(ticket.created_at, nowMs);
  const isFinal = st === 'COMPLETED' || st === 'CANCELLED';
  const entryTime = new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  }).format(new Date(ticket.created_at));

  const statusTone =
    st === 'CALLED'
      ? 'forest'
      : st === 'IN_SERVICE'
        ? 'ok'
        : st === 'SKIPPED'
          ? 'warn'
          : st === 'CANCELLED'
            ? 'danger'
            : 'neutral';

  const busy = transition.isPending || priorityMutation.isPending;

  return (
    <>
      <article
        className={cn(
          'relative overflow-hidden rounded-xl border bg-white pl-5 pr-4 py-4 shadow-xs transition-all',
          st === 'CALLED'
            ? 'border-forest-400 ring-1 ring-forest-600/20'
            : st === 'IN_SERVICE'
              ? 'border-ok-600/35 bg-ok-50/20'
              : isFinal
                ? 'border-line bg-paper/50 opacity-85'
                : 'border-line hover:border-line-strong',
        )}
      >
        {/* Left Triage Color Stripe */}
        <span
          className={cn('absolute inset-y-0 left-0 w-1.5', triage.stripeClass)}
          aria-hidden="true"
        />

        {/* Header Row */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-xl font-bold tracking-tight text-forest-900">
                {ticket.ticket_number}
              </span>
              <Badge tone={triage.badgeTone} className="gap-1">
                <TriageIcon levelKey={triage.key} className="h-3 w-3" />
                {triage.shortLabel}
              </Badge>
            </div>

            <div className="mt-1.5 flex items-center gap-1.5">
              <Link
                href={`/org/${orgSlug}/patients/${ticket.pet_id}`}
                className="truncate text-sm font-semibold text-ink hover:text-forest-700 hover:underline"
              >
                {ticket.pet_name}
              </Link>
            </div>

            <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-ink-soft">
              <span>{ticket.owner_name ?? 'Pemilik belum tercatat'}</span>
              {ticket.owner_phone && (
                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-ink-mute">
                  <Phone className="h-3 w-3" aria-hidden="true" />
                  {ticket.owner_phone}
                </span>
              )}
            </div>
          </div>

          <Badge tone={statusTone} className="shrink-0 gap-1.5">
            {(st === 'CALLED' || st === 'IN_SERVICE') && (
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  st === 'CALLED' ? 'animate-ping bg-forest-700' : 'bg-ok-600',
                )}
              />
            )}
            {QUEUE_STATUS_LABELS[st] ?? formatEnumLabel(st)}
          </Badge>
        </div>

        {/* Service + Live Wait Timer */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center rounded-md border border-line bg-paper-deep/60 px-2 py-0.5 font-medium text-ink-soft">
              {serviceLabel}
            </span>
            <span className="text-ink-mute">Masuk {entryTime} WIB</span>
          </div>

          {showWaitTimer && (
            <span
              className={cn(
                'inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold tabular-nums',
                wait.severity === 'danger'
                  ? 'bg-danger-50 text-danger-600 ring-1 ring-danger-500/30'
                  : wait.severity === 'warn'
                    ? 'bg-warn-50 text-warn-600 ring-1 ring-warn-600/30'
                    : 'bg-paper-deep text-ink-soft',
              )}
            >
              <Clock className="h-3 w-3" aria-hidden="true" />
              {wait.label}
            </span>
          )}
        </div>

        {/* Quick Shortcuts: Pet 360 & New SOAP Encounter */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/org/${orgSlug}/patients/${ticket.pet_id}`}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-ink-soft transition-colors hover:bg-paper-deep hover:text-forest-800"
            >
              <PawPrint className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
              Profil Hewan
            </Link>
            <Link
              href={`/org/${orgSlug}/clinical/encounters/new?pet_id=${ticket.pet_id}`}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-forest-800 transition-colors hover:bg-forest-50"
            >
              <FileText className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
              Buka SOAP
            </Link>
          </div>

          {canManage && !isFinal && (
            <div className="w-40">
              <Select
                aria-label={`Ubah prioritas tiket ${ticket.ticket_number}`}
                value={String(triage.priority)}
                disabled={busy}
                className="h-7 text-[11px]"
                options={QUEUE_TRIAGE_LEVELS.map((lvl) => ({
                  value: String(lvl.priority),
                  label: `Triase: ${lvl.shortLabel}`,
                }))}
                onChange={(e) => {
                  const nextPrio = Number(e.target.value);
                  if (!Number.isNaN(nextPrio) && nextPrio !== ticket.priority) {
                    priorityMutation.mutate(nextPrio);
                  }
                }}
              />
            </div>
          )}
        </div>

        {/* Workflow Actions */}
        {canManage && !isFinal && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-line/70 pt-2.5">
            {st === 'WAITING' && (
              <Button
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() => transition.mutate('call')}
              >
                <Megaphone className="h-3.5 w-3.5" aria-hidden="true" />
                Panggil
              </Button>
            )}
            {(st === 'CALLED' || st === 'SKIPPED') && (
              <Button
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() => transition.mutate('recall')}
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Panggil Ulang
              </Button>
            )}
            {(st === 'WAITING' || st === 'CALLED') && (
              <Button size="sm" disabled={busy} onClick={() => transition.mutate('start')}>
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Mulai Layanan
              </Button>
            )}
            {(st === 'CALLED' || st === 'IN_SERVICE') && (
              <Button
                size="sm"
                variant={st === 'IN_SERVICE' ? 'primary' : 'secondary'}
                disabled={busy}
                onClick={() => transition.mutate('complete')}
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Selesai
              </Button>
            )}
            {(st === 'WAITING' || st === 'CALLED') && (
              <Button
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => transition.mutate('skip')}
              >
                <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                Lewati
              </Button>
            )}
            {(st === 'WAITING' || st === 'CALLED' || st === 'SKIPPED') && (
              <Button
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => setConfirmCancel(true)}
                className="text-danger-600 hover:bg-danger-50 hover:text-danger-600"
              >
                <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                Batalkan
              </Button>
            )}
          </div>
        )}
      </article>

      <ConfirmDialog
        open={confirmCancel}
        onCancel={() => setConfirmCancel(false)}
        onConfirm={() => transition.mutate('cancel')}
        loading={transition.isPending}
        tone="danger"
        title={`Batalkan tiket ${ticket.ticket_number}?`}
        description={`Tiket antrean ${ticket.ticket_number} untuk ${ticket.pet_name} akan ditandai dibatalkan dan dikeluarkan dari antrean aktif.`}
        confirmLabel="Ya, batalkan tiket"
      />
    </>
  );
}
