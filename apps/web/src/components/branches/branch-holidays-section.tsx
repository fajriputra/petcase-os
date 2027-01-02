'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarOff, Plus, Trash2 } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import type { BranchHolidayRow } from '@/components/branches/branches.types';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { CheckboxField, TextField } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { formatHmToAmPm } from '@/lib/format';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';

interface BranchHolidaysSectionProps {
  organizationId: string;
  branchId: string;
  canManage: boolean;
}

function formatHolidayDateId(dateStr: string): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return dateStr;
  const dt = new Date(Date.UTC(parts[0]!, parts[1]! - 1, parts[2]!));
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

export function BranchHolidaysSection({
  organizationId,
  branchId,
  canManage,
}: BranchHolidaysSectionProps) {
  const queryClient = useQueryClient();
  const [holidayDate, setHolidayDate] = useState('');
  const [name, setName] = useState('');
  const [isClosed, setIsClosed] = useState(true);
  const [openTime, setOpenTime] = useState('09:00');
  const [closeTime, setCloseTime] = useState('15:00');
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<BranchHolidayRow | null>(null);

  const queryKey = tenantQueryKey(organizationId, branchId, 'branch-holidays');

  const holidaysQuery = useQuery({
    queryKey,
    queryFn: async () => {
      const res = await apiRequest<BranchHolidayRow[]>(`/branches/${branchId}/holidays`, {
        organizationId,
        branchId,
      });
      return extractList<BranchHolidayRow>(res.data);
    },
    retry: false,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiRequest<BranchHolidayRow>(`/branches/${branchId}/holidays`, {
        method: 'POST',
        organizationId,
        branchId,
        body: {
          holiday_date: holidayDate,
          name: name.trim(),
          is_closed: isClosed,
          open_time: isClosed ? null : openTime.slice(0, 5),
          close_time: isClosed ? null : closeTime.slice(0, 5),
        },
      }),
    onSuccess: () => {
      toast.success('Hari libur / jam khusus cabang berhasil disimpan.');
      setHolidayDate('');
      setName('');
      setIsClosed(true);
      setFormError(null);
      void queryClient.invalidateQueries({ queryKey });
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal menyimpan hari libur cabang.'));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (holidayId: string) =>
      apiRequest(`/branches/${branchId}/holidays/${holidayId}`, {
        method: 'DELETE',
        organizationId,
        branchId,
      }),
    onSuccess: () => {
      setPendingDelete(null);
      toast.success('Hari libur cabang berhasil dihapus.');
      void queryClient.invalidateQueries({ queryKey });
    },
    onError: (err) => {
      setPendingDelete(null);
      toast.error(describeApiError(err, 'Gagal menghapus hari libur cabang.'));
    },
  });

  function handleAddHoliday(e: FormEvent) {
    e.preventDefault();
    if (!canManage) return;
    if (!holidayDate) {
      setFormError('Pilih tanggal hari libur terlebih dahulu.');
      return;
    }
    if (name.trim().length < 2) {
      setFormError('Nama hari libur minimal 2 karakter.');
      return;
    }
    if (!isClosed) {
      if (!openTime || !closeTime || openTime >= closeTime) {
        setFormError('Jam tutup khusus harus lebih besar daripada jam buka.');
        return;
      }
    }
    setFormError(null);
    createMutation.mutate();
  }

  const holidays = holidaysQuery.data ?? [];

  return (
    <Panel
      title="Hari Libur & Jam Khusus Cabang"
      description="Tentukan tanggal tutup nasional, cuti bersama, atau jam operasional khusus pada cabang ini."
      actions={<CalendarOff className="h-4 w-4 text-forest-700" aria-hidden="true" />}
    >
      <div className="space-y-4">
        {canManage && (
          <form
            noValidate
            onSubmit={handleAddHoliday}
            className="space-y-3.5 rounded-xl border border-line bg-paper/40 p-4"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <TextField
                type="date"
                name="branchHolidayDate"
                label="Tanggal"
                value={holidayDate}
                onChange={(e) => {
                  setHolidayDate(e.target.value);
                  if (formError) setFormError(null);
                }}
              />
              <TextField
                name="branchHolidayName"
                label="Keterangan hari libur"
                placeholder="Mis. Hari Raya Idul Fitri"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (formError) setFormError(null);
                }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <CheckboxField
                name="branchHolidayClosedAllDay"
                label="Tutup seharian"
                checked={isClosed}
                onChange={(e) => {
                  setIsClosed(e.target.checked);
                  if (formError) setFormError(null);
                }}
              />

              {!isClosed && (
                <div className="flex items-center gap-2">
                  <input
                    type="time"
                    aria-label="Jam buka khusus"
                    value={openTime}
                    onChange={(e) => setOpenTime(e.target.value)}
                    className="h-9 rounded-md border border-line-strong bg-white px-2.5 font-mono text-sm text-ink focus:border-forest-600 focus:outline-none focus:ring-2 focus:ring-forest-600/20"
                  />
                  <span className="text-xs text-ink-mute">s/d</span>
                  <input
                    type="time"
                    aria-label="Jam tutup khusus"
                    value={closeTime}
                    onChange={(e) => setCloseTime(e.target.value)}
                    className="h-9 rounded-md border border-line-strong bg-white px-2.5 font-mono text-sm text-ink focus:border-forest-600 focus:outline-none focus:ring-2 focus:ring-forest-600/20"
                  />
                </div>
              )}
            </div>

            {formError && (
              <p role="alert" className="text-xs font-medium text-danger-600">
                {formError}
              </p>
            )}

            <div className="flex justify-end">
              <Button
                type="submit"
                size="sm"
                iconLeft={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                loading={createMutation.isPending}
                loadingText="Menyimpan…"
              >
                Tambah Hari Libur
              </Button>
            </div>
          </form>
        )}

        {holidaysQuery.isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-11 w-full" />
          </div>
        ) : holidaysQuery.isError ? (
          <ErrorState error={holidaysQuery.error} onRetry={() => void holidaysQuery.refetch()} />
        ) : holidays.length === 0 ? (
          <EmptyState
            compact
            icon={<CalendarOff className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada jadwal hari libur"
            description="Tambahkan tanggal libur nasional atau jam buka khusus agar booking pelanggan otomatis menyesuaikan."
          />
        ) : (
          <div className="divide-y divide-line rounded-xl border border-line bg-white">
            {holidays.map((h) => (
              <div
                key={h.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="font-medium text-ink">{h.name}</p>
                  <p className="font-mono text-xs text-ink-mute">
                    {formatHolidayDateId(h.holiday_date)}
                  </p>
                </div>
                <div className="flex items-center gap-2.5">
                  {h.is_closed ? (
                    <Badge tone="danger">Tutup Seharian</Badge>
                  ) : (
                    <Badge tone="warn">
                      Jam Khusus {formatHmToAmPm((h.open_time ?? '09:00').slice(0, 5))} –{' '}
                      {formatHmToAmPm((h.close_time ?? '15:00').slice(0, 5))}
                    </Badge>
                  )}
                  {canManage && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      aria-label={`Hapus hari libur ${h.name}`}
                      iconLeft={<Trash2 className="h-3.5 w-3.5 text-danger-600" aria-hidden="true" />}
                      onClick={() => setPendingDelete(h)}
                    >
                      Hapus
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        tone="danger"
        title="Hapus hari libur cabang?"
        description={
          <>
            Jadwal khusus <strong>{pendingDelete?.name}</strong> (
            {pendingDelete ? formatHolidayDateId(pendingDelete.holiday_date) : ''}) akan dihapus
            dan cabang kembali mengikuti jam operasional mingguan standar.
          </>
        }
        confirmLabel="Ya, hapus"
        loading={deleteMutation.isPending}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) deleteMutation.mutate(pendingDelete.id);
        }}
      />
    </Panel>
  );
}
