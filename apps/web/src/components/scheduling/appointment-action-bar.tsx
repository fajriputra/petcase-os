'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CalendarPlus } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ApiClientError, apiRequest, describeApiError } from '@/lib/api-client';
import { buildGoogleCalendarUrl } from '@/lib/calendar-links';
import { toast } from '@/stores/toast.store';
import type { AppointmentItem } from './scheduling.types';

interface AppointmentActionBarProps {
  orgId: string;
  branchId: string | undefined;
  appointment: AppointmentItem;
  canManage: boolean;
}

export function AppointmentActionBar({
  orgId,
  branchId,
  appointment,
  canManage,
}: AppointmentActionBarProps) {
  const queryClient = useQueryClient();
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);

  const runAction = useMutation({
    mutationFn: ({ path, body }: { path: string; body: Record<string, unknown> }) =>
      apiRequest<AppointmentItem>(`/appointments/${appointment.id}/${path}`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body,
      }),
    onSuccess: (_res, vars) => {
      const labelMap: Record<string, string> = {
        confirm: 'Janji temu dikonfirmasi.',
        'check-in': 'Pasien berhasil check-in & tiket antrean diterbitkan.',
        complete: 'Janji temu diselesaikan.',
        cancel: 'Janji temu dibatalkan dan slot sumber daya dilepaskan.',
        'no-show': 'Janji temu ditandai tidak hadir.',
      };
      toast.success(labelMap[vars.path] ?? 'Status janji temu diperbarui.');
      void queryClient.invalidateQueries({ queryKey: ['appointments', orgId, branchId] });
      void queryClient.invalidateQueries({ queryKey: ['queues', orgId, branchId] });
    },
    onError: (err) => {
      if (err instanceof ApiClientError && err.subCode === 'STALE_VERSION') {
        toast.error('Data jadwal sudah berubah di tab/pengguna lain. Memuat ulang daftar...');
        void queryClient.invalidateQueries({ queryKey: ['appointments', orgId, branchId] });
        return;
      }
      toast.error(describeApiError(err, 'Gagal memperbarui status janji temu.'));
    },
  });

  const st = appointment.status;
  const busy = runAction.isPending;
  const serviceSummary =
    appointment.services.map((s) => s.service_name).join(', ') ||
    appointment.reason ||
    'Janji Temu Klinik';
  const showCalendarQuickAdd = st === 'PENDING' || st === 'CONFIRMED';

  if (!canManage && !showCalendarQuickAdd) return null;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {showCalendarQuickAdd && (
        <a
          href={buildGoogleCalendarUrl({
            title: `${serviceSummary}: ${appointment.pet_name}`,
            startsAt: appointment.starts_at,
            endsAt: appointment.ends_at,
            details: `Pasien: ${appointment.pet_name}${appointment.owner_name ? ` (Pemilik: ${appointment.owner_name})` : ''} · Layanan: ${serviceSummary}`,
          })}
          target="_blank"
          rel="noreferrer"
          title="Tambahkan jadwal ini ke Google Calendar"
          className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-lg border border-line bg-white px-2 text-xs font-medium text-forest-800 hover:bg-forest-50"
        >
          <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Kalender</span>
        </a>
      )}
      {canManage && st === 'PENDING' && (
        <Button
          size="sm"
          variant="secondary"
          disabled={busy}
          onClick={() =>
            runAction.mutate({ path: 'confirm', body: { version: appointment.version } })
          }
        >
          Konfirmasi
        </Button>
      )}
      {canManage && (st === 'PENDING' || st === 'CONFIRMED') && (
        <Button
          size="sm"
          disabled={busy}
          onClick={() =>
            runAction.mutate({
              path: 'check-in',
              body: {
                version: appointment.version,
                create_queue_ticket: true,
                service_type: 'CLINICAL',
              },
            })
          }
        >
          Check-in + Antrean
        </Button>
      )}
      {canManage && (st === 'CHECKED_IN' || st === 'IN_PROGRESS') && (
        <Button
          size="sm"
          disabled={busy}
          onClick={() =>
            runAction.mutate({ path: 'complete', body: { version: appointment.version } })
          }
        >
          Selesaikan
        </Button>
      )}
      {canManage && (st === 'PENDING' || st === 'CONFIRMED') && (
        <Button
          size="sm"
          variant="ghost"
          disabled={busy}
          onClick={() => setConfirmCancelOpen(true)}
        >
          Batalkan
        </Button>
      )}
      <ConfirmDialog
        open={confirmCancelOpen}
        tone="danger"
        title="Batalkan janji temu ini?"
        description={
          <>
            Janji temu <strong>{serviceSummary}</strong> untuk pasien{' '}
            <strong>{appointment.pet_name}</strong> akan dibatalkan dan slot sumber daya akan
            dilepaskan.
          </>
        }
        confirmLabel="Ya, batalkan janji temu"
        loading={runAction.isPending}
        onCancel={() => {
          if (!runAction.isPending) setConfirmCancelOpen(false);
        }}
        onConfirm={() =>
          runAction.mutate(
            {
              path: 'cancel',
              body: {
                version: appointment.version,
                cancel_reason: 'Dibatalkan oleh staf resepsionis',
              },
            },
            {
              onSettled: () => setConfirmCancelOpen(false),
            },
          )
        }
      />
    </div>
  );
}
