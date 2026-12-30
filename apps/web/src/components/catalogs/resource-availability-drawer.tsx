'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, Clock, Plus, Sparkles, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Alert, ErrorState, Skeleton } from '@/components/ui/feedback';
import { CheckboxField, Input, Select } from '@/components/ui/field';
import { Badge } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';
import { RESOURCE_TYPE_LABELS, WEEKDAY_OPTIONS } from './catalogs.constants';
import type { ResourceAvailabilityRow, ResourceRow } from './catalogs.types';

interface WeeklySlotDraft {
  id: string;
  start_time: string;
  end_time: string;
  is_available: boolean;
}

interface OverrideSlotDraft {
  id: string;
  specific_date: string;
  start_time: string;
  end_time: string;
  is_available: boolean;
}

type WeeklyMap = Record<number, WeeklySlotDraft[]>;

function createEmptyWeeklyMap(): WeeklyMap {
  return { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
}

function makeTempId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function ResourceAvailabilityDrawer({
  orgId,
  branchId,
  resource,
  canManage,
  onClose,
}: {
  orgId: string;
  branchId: string | undefined;
  resource: ResourceRow | null;
  canManage: boolean;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [weekly, setWeekly] = useState<WeeklyMap>(createEmptyWeeklyMap);
  const [overrides, setOverrides] = useState<OverrideSlotDraft[]>([]);
  const [validationError, setValidationError] = useState<string | null>(null);

  const availQuery = useQuery({
    queryKey: tenantQueryKey(orgId, branchId ?? null, 'resource-availability', {
      resourceId: resource?.id ?? '',
    }),
    enabled: Boolean(resource && branchId),
    queryFn: async () => {
      const res = await apiRequest<ResourceAvailabilityRow[]>(
        `/resources/${resource!.id}/availability`,
        { organizationId: orgId, branchId },
      );
      return extractList<ResourceAvailabilityRow>(res.data);
    },
    retry: false,
  });

  useEffect(() => {
    if (!availQuery.data) return;
    const nextWeekly = createEmptyWeeklyMap();
    const nextOverrides: OverrideSlotDraft[] = [];
    for (const row of availQuery.data) {
      if (row.day_of_week !== null && row.day_of_week >= 0 && row.day_of_week <= 6) {
        nextWeekly[row.day_of_week]!.push({
          id: row.id,
          start_time: row.start_time.slice(0, 5),
          end_time: row.end_time.slice(0, 5),
          is_available: row.is_available,
        });
      } else if (row.specific_date) {
        nextOverrides.push({
          id: row.id,
          specific_date: row.specific_date.slice(0, 10),
          start_time: row.start_time.slice(0, 5),
          end_time: row.end_time.slice(0, 5),
          is_available: row.is_available,
        });
      }
    }
    setWeekly(nextWeekly);
    setOverrides(nextOverrides);
    setValidationError(null);
  }, [availQuery.data]);

  const saveMutation = useMutation({
    mutationFn: (
      slots: Array<{
        day_of_week?: number | null;
        specific_date?: string | null;
        start_time: string;
        end_time: string;
        is_available: boolean;
      }>,
    ) =>
      apiRequest(`/resources/${resource!.id}/availability`, {
        method: 'PUT',
        organizationId: orgId,
        branchId,
        body: { slots },
      }),
    onSuccess: () => {
      toast.success('Jadwal ketersediaan sumber daya berhasil disimpan.');
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, branchId ?? null, 'resource-availability'),
      });
      onClose();
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal menyimpan jadwal ketersediaan.'));
    },
  });

  function applyWeekdayPreset(includeSaturday: boolean) {
    const next = createEmptyWeeklyMap();
    const activeDays = includeSaturday ? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5];
    for (const d of activeDays) {
      next[d] = [
        {
          id: makeTempId(),
          start_time: '08:00',
          end_time: d === 6 ? '14:00' : '17:00',
          is_available: true,
        },
      ];
    }
    setWeekly(next);
    setValidationError(null);
  }

  function toggleDay(dayOfWeek: number, enabled: boolean) {
    setWeekly((prev) => ({
      ...prev,
      [dayOfWeek]: enabled
        ? [{ id: makeTempId(), start_time: '08:00', end_time: '17:00', is_available: true }]
        : [],
    }));
    setValidationError(null);
  }

  function addWeeklySlot(dayOfWeek: number) {
    setWeekly((prev) => {
      const list = prev[dayOfWeek] ?? [];
      const lastEnd = list[list.length - 1]?.end_time ?? '12:00';
      const nextStart = lastEnd < '13:00' ? '13:00' : lastEnd;
      const nextEnd = nextStart < '17:00' ? '17:00' : '20:00';
      return {
        ...prev,
        [dayOfWeek]: [
          ...list,
          { id: makeTempId(), start_time: nextStart, end_time: nextEnd, is_available: true },
        ],
      };
    });
    setValidationError(null);
  }

  function updateWeeklySlot(
    dayOfWeek: number,
    slotId: string,
    patch: Partial<Pick<WeeklySlotDraft, 'start_time' | 'end_time'>>,
  ) {
    setWeekly((prev) => ({
      ...prev,
      [dayOfWeek]: (prev[dayOfWeek] ?? []).map((s) => (s.id === slotId ? { ...s, ...patch } : s)),
    }));
    setValidationError(null);
  }

  function removeWeeklySlot(dayOfWeek: number, slotId: string) {
    setWeekly((prev) => ({
      ...prev,
      [dayOfWeek]: (prev[dayOfWeek] ?? []).filter((s) => s.id !== slotId),
    }));
    setValidationError(null);
  }

  function addOverride() {
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    setOverrides((prev) => [
      ...prev,
      {
        id: makeTempId(),
        specific_date: tomorrow,
        start_time: '08:00',
        end_time: '17:00',
        is_available: false,
      },
    ]);
    setValidationError(null);
  }

  function handleSave() {
    const slots: Array<{
      day_of_week?: number | null;
      specific_date?: string | null;
      start_time: string;
      end_time: string;
      is_available: boolean;
    }> = [];

    for (const dayMeta of WEEKDAY_OPTIONS) {
      const daySlots = weekly[dayMeta.dayOfWeek] ?? [];
      const sorted = [...daySlots].sort((a, b) => a.start_time.localeCompare(b.start_time));
      for (let i = 0; i < sorted.length; i += 1) {
        const s = sorted[i]!;
        if (!s.start_time || !s.end_time || s.start_time >= s.end_time) {
          setValidationError(
            `Rentang jam pada hari ${dayMeta.label} (${s.start_time}–${s.end_time}) tidak valid.`,
          );
          return;
        }
        if (i > 0 && sorted[i - 1]!.end_time > s.start_time) {
          setValidationError(
            `Terdapat jadwal yang bertumpuk pada hari ${dayMeta.label}. Pastikan jam tidak saling tumpang tindih.`,
          );
          return;
        }
        slots.push({
          day_of_week: dayMeta.dayOfWeek,
          specific_date: null,
          start_time: s.start_time,
          end_time: s.end_time,
          is_available: s.is_available,
        });
      }
    }

    const overridesByDate = new Map<string, OverrideSlotDraft[]>();
    for (const ov of overrides) {
      if (!ov.specific_date) {
        setValidationError('Pilih tanggal pada semua pengecualian jadwal khusus.');
        return;
      }
      if (!ov.start_time || !ov.end_time || ov.start_time >= ov.end_time) {
        setValidationError(`Rentang jam pada tanggal ${ov.specific_date} tidak valid.`);
        return;
      }
      const bucket = overridesByDate.get(ov.specific_date) ?? [];
      bucket.push(ov);
      overridesByDate.set(ov.specific_date, bucket);
    }

    for (const [dateStr, group] of overridesByDate.entries()) {
      const sorted = [...group].sort((a, b) => a.start_time.localeCompare(b.start_time));
      for (let i = 0; i < sorted.length; i += 1) {
        const s = sorted[i]!;
        if (i > 0 && sorted[i - 1]!.end_time > s.start_time) {
          setValidationError(`Jadwal pengecualian pada tanggal ${dateStr} saling bertumpuk.`);
          return;
        }
        slots.push({
          day_of_week: null,
          specific_date: s.specific_date,
          start_time: s.start_time,
          end_time: s.end_time,
          is_available: s.is_available,
        });
      }
    }

    if (slots.length > 35) {
      setValidationError('Maksimal 35 slot jadwal per sumber daya.');
      return;
    }

    setValidationError(null);
    saveMutation.mutate(slots);
  }

  return (
    <Drawer
      open={Boolean(resource)}
      onClose={() => {
        if (!saveMutation.isPending) onClose();
      }}
      size="lg"
      title={resource ? `Jadwal Ketersediaan · ${resource.name}` : 'Jadwal Ketersediaan'}
      description={
        resource
          ? `${resource.code} · ${RESOURCE_TYPE_LABELS[resource.type] ?? resource.type} — Atur jam praktik rutin 7 hari dan pengecualian tanggal khusus.`
          : undefined
      }
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            disabled={saveMutation.isPending}
            onClick={onClose}
          >
            {canManage ? 'Batal' : 'Tutup'}
          </Button>
          {canManage && (
            <Button
              type="button"
              loading={saveMutation.isPending}
              disabled={availQuery.isLoading}
              onClick={handleSave}
            >
              Simpan Jadwal
            </Button>
          )}
        </>
      }
    >
      {availQuery.isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      ) : availQuery.isError ? (
        <ErrorState error={availQuery.error} onRetry={() => void availQuery.refetch()} />
      ) : (
        <div className="space-y-6">
          {validationError && <Alert tone="danger">{validationError}</Alert>}

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-forest-700" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-ink">Jadwal Rutin Mingguan (7 Hari)</h3>
              </div>
              {canManage && (
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    iconLeft={<Sparkles className="h-3.5 w-3.5" aria-hidden="true" />}
                    onClick={() => applyWeekdayPreset(false)}
                  >
                    Sen–Jum 08–17
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    iconLeft={<Sparkles className="h-3.5 w-3.5" aria-hidden="true" />}
                    onClick={() => applyWeekdayPreset(true)}
                  >
                    Sen–Sabtu
                  </Button>
                </div>
              )}
            </div>

            <div className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">
              {WEEKDAY_OPTIONS.map((day) => {
                const slots = weekly[day.dayOfWeek] ?? [];
                const active = slots.length > 0;
                return (
                  <div
                    key={day.dayOfWeek}
                    className="flex flex-col gap-2.5 px-3.5 py-3 sm:flex-row sm:items-start sm:justify-between"
                  >
                    <div className="flex min-w-[116px] items-center gap-2 pt-1">
                      <CheckboxField
                        name={`day-${day.dayOfWeek}`}
                        label={day.label}
                        checked={active}
                        disabled={!canManage}
                        onChange={(e) => toggleDay(day.dayOfWeek, e.target.checked)}
                      />
                    </div>
                    <div className="flex-1 space-y-2">
                      {!active ? (
                        <span className="inline-block pt-1 text-xs text-ink-mute">
                          Libur / Tidak terjadwal
                        </span>
                      ) : (
                        slots.map((slot) => (
                          <div key={slot.id} className="flex flex-wrap items-center gap-2">
                            <Input
                              type="time"
                              disabled={!canManage}
                              value={slot.start_time}
                              onChange={(e) =>
                                updateWeeklySlot(day.dayOfWeek, slot.id, {
                                  start_time: e.target.value,
                                })
                              }
                              className="h-9 w-32 font-mono text-xs"
                            />
                            <span className="text-xs text-ink-mute">s/d</span>
                            <Input
                              type="time"
                              disabled={!canManage}
                              value={slot.end_time}
                              onChange={(e) =>
                                updateWeeklySlot(day.dayOfWeek, slot.id, {
                                  end_time: e.target.value,
                                })
                              }
                              className="h-9 w-32 font-mono text-xs"
                            />
                            {canManage && (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                aria-label={`Hapus sesi ${day.label}`}
                                onClick={() => removeWeeklySlot(day.dayOfWeek, slot.id)}
                              >
                                <Trash2 className="h-3.5 w-3.5 text-danger-600" />
                              </Button>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                    {canManage && active && slots.length < 3 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        iconLeft={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                        onClick={() => addWeeklySlot(day.dayOfWeek)}
                      >
                        Sesi
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-forest-700" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-ink">
                  Pengecualian Tanggal Khusus ({overrides.length})
                </h3>
              </div>
              {canManage && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  iconLeft={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={addOverride}
                >
                  Tambah Tanggal
                </Button>
              )}
            </div>

            {overrides.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line bg-paper/45 px-4 py-3 text-xs text-ink-mute">
                Belum ada pengecualian tanggal (cuti dokter, lembur hari libur, atau maintenance ruang).
              </p>
            ) : (
              <div className="space-y-2">
                {overrides.map((ov) => (
                  <div
                    key={ov.id}
                    className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-paper/35 p-3"
                  >
                    <Input
                      type="date"
                      disabled={!canManage}
                      value={ov.specific_date}
                      onChange={(e) =>
                        setOverrides((prev) =>
                          prev.map((item) =>
                            item.id === ov.id ? { ...item, specific_date: e.target.value } : item,
                          ),
                        )
                      }
                      className="h-9 w-40 font-mono text-xs"
                    />
                    <Input
                      type="time"
                      disabled={!canManage}
                      value={ov.start_time}
                      onChange={(e) =>
                        setOverrides((prev) =>
                          prev.map((item) =>
                            item.id === ov.id ? { ...item, start_time: e.target.value } : item,
                          ),
                        )
                      }
                      className="h-9 w-28 font-mono text-xs"
                    />
                    <span className="text-xs text-ink-mute">s/d</span>
                    <Input
                      type="time"
                      disabled={!canManage}
                      value={ov.end_time}
                      onChange={(e) =>
                        setOverrides((prev) =>
                          prev.map((item) =>
                            item.id === ov.id ? { ...item, end_time: e.target.value } : item,
                          ),
                        )
                      }
                      className="h-9 w-28 font-mono text-xs"
                    />
                    <div className="w-36">
                      <Select
                        disabled={!canManage}
                        value={ov.is_available ? 'AVAILABLE' : 'BLOCKED'}
                        options={[
                          { value: 'AVAILABLE', label: 'Tersedia Khusus' },
                          { value: 'BLOCKED', label: 'Tutup / Cuti' },
                        ]}
                        onChange={(e) =>
                          setOverrides((prev) =>
                            prev.map((item) =>
                              item.id === ov.id
                                ? { ...item, is_available: e.target.value === 'AVAILABLE' }
                                : item,
                            ),
                          )
                        }
                      />
                    </div>
                    <Badge tone={ov.is_available ? 'ok' : 'danger'}>
                      {ov.is_available ? 'Buka' : 'Tutup'}
                    </Badge>
                    {canManage && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        aria-label="Hapus pengecualian"
                        onClick={() =>
                          setOverrides((prev) => prev.filter((item) => item.id !== ov.id))
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5 text-danger-600" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </Drawer>
  );
}
