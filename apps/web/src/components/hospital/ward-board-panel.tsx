'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BedDouble, Building2, DoorOpen, Pencil, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState, ErrorState } from '@/components/ui/feedback';
import { Panel } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatCurrencyString } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import { parseOptionalCapacity } from './hospital.schemas';
import type { HospitalBedItem, HospitalRoomItem, HospitalWardItem } from './hospital.types';
import {
  BedFormDrawer,
  RoomFormDrawer,
  WardFormDrawer,
  type CreateBedFormValues,
  type CreateRoomFormValues,
  type CreateWardFormValues,
  type UpdateBedFormValues,
  type UpdateRoomFormValues,
  type UpdateWardFormValues,
} from './ward-facility-drawers';

type DeleteTarget =
  | { kind: 'ward'; id: string; label: string }
  | { kind: 'room'; id: string; label: string }
  | { kind: 'bed'; id: string; label: string }
  | null;

export function WardBoardPanel({
  orgSlug,
  orgId,
  branchId,
  canManageFacility,
}: {
  orgSlug: string;
  orgId: string;
  branchId: string | undefined;
  canManageFacility: boolean;
}) {
  const qc = useQueryClient();
  const searchParams = useSearchParams();
  const branchCode = searchParams.get('branch');
  const branchSuffix = branchCode ? `?branch=${encodeURIComponent(branchCode)}` : '';

  // Drawer states
  const [wardDrawerOpen, setWardDrawerOpen] = useState(false);
  const [editingWard, setEditingWard] = useState<HospitalWardItem | null>(null);
  const [wardDrawerError, setWardDrawerError] = useState<string | null>(null);

  const [roomDrawerOpen, setRoomDrawerOpen] = useState(false);
  const [roomTargetWard, setRoomTargetWard] = useState<HospitalWardItem | null>(null);
  const [editingRoom, setEditingRoom] = useState<HospitalRoomItem | null>(null);
  const [roomDrawerError, setRoomDrawerError] = useState<string | null>(null);

  const [bedDrawerOpen, setBedDrawerOpen] = useState(false);
  const [bedTargetRoom, setBedTargetRoom] = useState<{
    room: HospitalRoomItem;
    wardName: string;
  } | null>(null);
  const [editingBed, setEditingBed] = useState<{
    bed: HospitalBedItem;
    roomName: string;
  } | null>(null);
  const [bedDrawerError, setBedDrawerError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget>(null);

  const wardsQuery = useQuery({
    queryKey: ['hospital-wards', orgId, branchId],
    enabled: Boolean(branchId),
    queryFn: async () =>
      (await apiRequest<HospitalWardItem[]>('/wards', { organizationId: orgId, branchId })).data,
  });

  const invalidateWards = () =>
    qc.invalidateQueries({ queryKey: ['hospital-wards', orgId, branchId] });

  // Ward mutations
  const createWardMut = useMutation({
    mutationFn: (vals: CreateWardFormValues) => {
      setWardDrawerError(null);
      return apiRequest<HospitalWardItem>('/wards', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          name: vals.name.trim(),
          is_isolation: vals.is_isolation,
          max_rooms: parseOptionalCapacity(vals.max_rooms),
        },
      });
    },
    onSuccess: async (res) => {
      const code = res.data?.code;
      toast.success(
        code
          ? `Bangsal rawat inap berhasil ditambahkan (${code}).`
          : 'Bangsal rawat inap berhasil ditambahkan.',
      );
      setWardDrawerError(null);
      setWardDrawerOpen(false);
      await invalidateWards();
    },
    onError: (err) => {
      const msg = describeApiError(err, 'Gagal menambahkan bangsal.');
      setWardDrawerError(msg);
      toast.error(msg);
    },
  });

  const updateWardMut = useMutation({
    mutationFn: ({ id, vals }: { id: string; vals: UpdateWardFormValues }) => {
      setWardDrawerError(null);
      return apiRequest(`/wards/${id}`, {
        method: 'PATCH',
        organizationId: orgId,
        branchId,
        body: {
          code: vals.code.trim(),
          name: vals.name.trim(),
          is_isolation: vals.is_isolation,
          is_active: vals.is_active,
          max_rooms: parseOptionalCapacity(vals.max_rooms),
        },
      });
    },
    onSuccess: async () => {
      toast.success('Data bangsal berhasil diperbarui.');
      setWardDrawerError(null);
      setWardDrawerOpen(false);
      setEditingWard(null);
      await invalidateWards();
    },
    onError: (err) => {
      const msg = describeApiError(err, 'Gagal memperbarui bangsal.');
      setWardDrawerError(msg);
      toast.error(msg);
    },
  });

  // Room mutations
  const createRoomMut = useMutation({
    mutationFn: ({ wardId, vals }: { wardId: string; vals: CreateRoomFormValues }) => {
      setRoomDrawerError(null);
      return apiRequest<HospitalRoomItem>(`/wards/${wardId}/rooms`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          name: vals.name.trim(),
          max_beds: parseOptionalCapacity(vals.max_beds),
        },
      });
    },
    onSuccess: async (res) => {
      const code = res.data?.code;
      toast.success(
        code ? `Ruang rawat berhasil ditambahkan (${code}).` : 'Ruang rawat berhasil ditambahkan.',
      );
      setRoomDrawerError(null);
      setRoomDrawerOpen(false);
      setRoomTargetWard(null);
      await invalidateWards();
    },
    onError: (err) => {
      const msg = describeApiError(err, 'Gagal menambahkan ruang.');
      setRoomDrawerError(msg);
      toast.error(msg);
    },
  });

  const updateRoomMut = useMutation({
    mutationFn: ({ roomId, vals }: { roomId: string; vals: UpdateRoomFormValues }) => {
      setRoomDrawerError(null);
      return apiRequest(`/rooms/${roomId}`, {
        method: 'PATCH',
        organizationId: orgId,
        branchId,
        body: {
          code: vals.code.trim(),
          name: vals.name.trim(),
          max_beds: parseOptionalCapacity(vals.max_beds),
        },
      });
    },
    onSuccess: async () => {
      toast.success('Data ruang rawat berhasil diperbarui.');
      setRoomDrawerError(null);
      setRoomDrawerOpen(false);
      setEditingRoom(null);
      await invalidateWards();
    },
    onError: (err) => {
      const msg = describeApiError(err, 'Gagal memperbarui ruang.');
      setRoomDrawerError(msg);
      toast.error(msg);
    },
  });

  // Bed mutations
  const createBedMut = useMutation({
    mutationFn: ({ roomId, vals }: { roomId: string; vals: CreateBedFormValues }) => {
      setBedDrawerError(null);
      const trimmedCode = vals.code?.trim();
      return apiRequest<HospitalBedItem>(`/rooms/${roomId}/beds`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          code: trimmedCode || undefined,
          daily_rate: vals.daily_rate?.trim() || undefined,
        },
      });
    },
    onSuccess: async (res) => {
      const code = res.data?.code;
      toast.success(
        code
          ? `Tempat tidur rawat inap berhasil ditambahkan (${code}).`
          : 'Tempat tidur rawat inap berhasil ditambahkan.',
      );
      setBedDrawerError(null);
      setBedDrawerOpen(false);
      setBedTargetRoom(null);
      await invalidateWards();
    },
    onError: (err) => {
      const msg = describeApiError(err, 'Gagal menambahkan tempat tidur.');
      setBedDrawerError(msg);
      toast.error(msg);
    },
  });

  const updateBedMut = useMutation({
    mutationFn: ({ bedId, vals }: { bedId: string; vals: UpdateBedFormValues }) => {
      setBedDrawerError(null);
      return apiRequest(`/beds/${bedId}`, {
        method: 'PATCH',
        organizationId: orgId,
        branchId,
        body: {
          code: vals.code.trim(),
          daily_rate: vals.daily_rate?.trim() || undefined,
          is_active: vals.is_active,
        },
      });
    },
    onSuccess: async () => {
      toast.success('Data tempat tidur berhasil diperbarui.');
      setBedDrawerError(null);
      setBedDrawerOpen(false);
      setEditingBed(null);
      await invalidateWards();
    },
    onError: (err) => {
      const msg = describeApiError(err, 'Gagal memperbarui tempat tidur.');
      setBedDrawerError(msg);
      toast.error(msg);
    },
  });

  // Delete mutation (ward / room / bed)
  const deleteMut = useMutation({
    mutationFn: async (target: NonNullable<DeleteTarget>) => {
      const path =
        target.kind === 'ward'
          ? `/wards/${target.id}`
          : target.kind === 'room'
            ? `/rooms/${target.id}`
            : `/beds/${target.id}`;
      await apiRequest(path, {
        method: 'DELETE',
        organizationId: orgId,
        branchId,
      });
    },
    onSuccess: async () => {
      const label = deleteTarget?.label ?? 'Item';
      toast.success(`${label} berhasil dihapus.`);
      setDeleteTarget(null);
      await invalidateWards();
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal menghapus fasilitas rawat inap.'));
      setDeleteTarget(null);
    },
  });

  // Open helpers
  const openCreateWard = () => {
    setEditingWard(null);
    setWardDrawerError(null);
    setWardDrawerOpen(true);
  };

  const openEditWard = (ward: HospitalWardItem) => {
    setEditingWard(ward);
    setWardDrawerError(null);
    setWardDrawerOpen(true);
  };

  const openCreateRoom = (ward: HospitalWardItem) => {
    setEditingRoom(null);
    setRoomTargetWard(ward);
    setRoomDrawerError(null);
    setRoomDrawerOpen(true);
  };

  const openEditRoom = (room: HospitalRoomItem) => {
    setRoomTargetWard(null);
    setEditingRoom(room);
    setRoomDrawerError(null);
    setRoomDrawerOpen(true);
  };

  const openCreateBed = (room: HospitalRoomItem, wardName: string) => {
    setEditingBed(null);
    setBedTargetRoom({ room, wardName });
    setBedDrawerError(null);
    setBedDrawerOpen(true);
  };

  const openEditBed = (bed: HospitalBedItem, roomName: string) => {
    setBedTargetRoom(null);
    setEditingBed({ bed, roomName });
    setBedDrawerError(null);
    setBedDrawerOpen(true);
  };

  const wards = wardsQuery.data ?? [];
  const totalRooms = wards.reduce((acc, w) => acc + w.rooms.length, 0);
  const allBeds = wards.flatMap((w) => w.rooms.flatMap((r) => r.beds));
  const availableBedsCount = allBeds.filter((b) => b.is_active && !b.is_occupied).length;
  const occupiedBedsCount = allBeds.filter((b) => b.is_occupied).length;

  const isWardSaving = createWardMut.isPending || updateWardMut.isPending;
  const isRoomSaving = createRoomMut.isPending || updateRoomMut.isPending;
  const isBedSaving = createBedMut.isPending || updateBedMut.isPending;

  return (
    <div className="space-y-6">
      <Panel
        title="Manajemen Bangsal, Ruang & Tempat Tidur"
        description={`${wards.length} bangsal · ${totalRooms} ruang · ${availableBedsCount} tempat tidur tersedia · ${occupiedBedsCount} terisi`}
        actions={
          canManageFacility ? (
            <Button type="button" size="sm" onClick={openCreateWard} disabled={!branchId}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Bangsal Baru
            </Button>
          ) : undefined
        }
      >
        {wardsQuery.isError ? (
          <ErrorState error={wardsQuery.error} onRetry={() => void wardsQuery.refetch()} />
        ) : !wardsQuery.isLoading && wards.length === 0 ? (
          <EmptyState
            icon={<Building2 className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada bangsal rawat inap"
            description="Buat bangsal terlebih dahulu, lalu tambahkan ruang dan tempat tidur agar pasien rawat inap dapat ditempatkan."
            action={
              canManageFacility ? (
                <Button type="button" size="sm" onClick={openCreateWard} disabled={!branchId}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Bangsal Baru
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="space-y-5">
            {wards.map((ward) => {
              const wardBedCount = ward.rooms.reduce((sum, r) => sum + r.beds.length, 0);
              const isWardAtCapacity =
                ward.max_rooms !== null && ward.rooms.length >= ward.max_rooms;
              return (
                <div
                  key={ward.id}
                  className="rounded-xl border border-line bg-paper/35 p-4 sm:p-5"
                >
                  {/* Ward Header */}
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line/70 pb-3.5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-forest-50 px-2 py-0.5 font-mono text-xs font-semibold text-forest-800">
                          {ward.code}
                        </span>
                        <h3 className="text-base font-semibold text-ink">{ward.name}</h3>
                        {ward.is_isolation && <Badge tone="warn">Isolasi</Badge>}
                        {!ward.is_active && <Badge tone="neutral">Nonaktif</Badge>}
                        <Badge tone={isWardAtCapacity ? 'warn' : 'neutral'}>
                          {ward.max_rooms !== null
                            ? `${ward.rooms.length} / ${ward.max_rooms} ruang`
                            : `${ward.rooms.length} ruang`}
                        </Badge>
                        {isWardAtCapacity && <Badge tone="danger">Penuh</Badge>}
                      </div>
                      <p className="mt-1 text-xs text-ink-soft">
                        {ward.max_rooms !== null
                          ? `${ward.rooms.length} / ${ward.max_rooms} ruang`
                          : `${ward.rooms.length} ruang`}{' '}
                        · {wardBedCount} tempat tidur
                      </p>
                    </div>

                    {canManageFacility && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          disabled={isWardAtCapacity}
                          title={
                            isWardAtCapacity
                              ? `Kapasitas ruang bangsal penuh (${ward.rooms.length}/${ward.max_rooms}). Tingkatkan batas maksimal melalui Ubah Bangsal.`
                              : undefined
                          }
                          onClick={() => openCreateRoom(ward)}
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          Tambah Ruang
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => openEditWard(ward)}
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          Ubah Bangsal
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="text-danger-600 hover:bg-danger-50 hover:text-danger-700"
                          onClick={() =>
                            setDeleteTarget({
                              kind: 'ward',
                              id: ward.id,
                              label: `Bangsal ${ward.name}`,
                            })
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Hapus
                        </Button>
                      </div>
                    )}
                  </div>

                  {/* Rooms inside Ward */}
                  {ward.rooms.length === 0 ? (
                    <div className="mt-3.5">
                      <EmptyState
                        compact
                        icon={<DoorOpen className="h-5 w-5" aria-hidden="true" />}
                        title="Belum ada ruang di bangsal ini"
                        description="Tambahkan ruang rawat terlebih dahulu agar tempat tidur atau kandang pasien dapat dibuat."
                        action={
                          canManageFacility ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              disabled={isWardAtCapacity}
                              title={
                                isWardAtCapacity
                                  ? `Kapasitas ruang bangsal penuh (${ward.rooms.length}/${ward.max_rooms}). Tingkatkan batas maksimal melalui Ubah Bangsal.`
                                  : undefined
                              }
                              onClick={() => openCreateRoom(ward)}
                            >
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                              Tambah Ruang Pertama
                            </Button>
                          ) : undefined
                        }
                      />
                    </div>
                  ) : (
                    <div className="mt-4 space-y-3.5">
                      {ward.rooms.map((room) => {
                        const isRoomAtCapacity =
                          room.max_beds !== null && room.beds.length >= room.max_beds;
                        return (
                        <div
                          key={room.id}
                          className="rounded-xl border border-line bg-white p-3.5 shadow-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <DoorOpen className="h-4 w-4 text-forest-700" aria-hidden="true" />
                              <span className="font-mono text-xs font-semibold text-ink-soft">
                                {room.code}
                              </span>
                              <h4 className="text-sm font-semibold text-ink">{room.name}</h4>
                              <Badge tone={isRoomAtCapacity ? 'warn' : 'neutral'}>
                                {room.max_beds !== null
                                  ? `${room.beds.length} / ${room.max_beds} bed`
                                  : `${room.beds.length} bed`}
                              </Badge>
                              {isRoomAtCapacity && <Badge tone="danger">Penuh</Badge>}
                            </div>

                            {canManageFacility && (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="secondary"
                                  disabled={isRoomAtCapacity}
                                  title={
                                    isRoomAtCapacity
                                      ? `Kapasitas tempat tidur ruang penuh (${room.beds.length}/${room.max_beds}). Tingkatkan batas maksimal melalui Ubah.`
                                      : undefined
                                  }
                                  onClick={() => openCreateBed(room, ward.name)}
                                >
                                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                  Tambah Tempat Tidur
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => openEditRoom(room)}
                                >
                                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                  Ubah
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  className="text-danger-600 hover:bg-danger-50 hover:text-danger-700"
                                  onClick={() =>
                                    setDeleteTarget({
                                      kind: 'room',
                                      id: room.id,
                                      label: `Ruang ${room.name}`,
                                    })
                                  }
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  Hapus
                                </Button>
                              </div>
                            )}
                          </div>

                          {/* Beds grid inside Room */}
                          {room.beds.length === 0 ? (
                            <p className="mt-2.5 text-xs text-ink-mute">
                              Belum ada tempat tidur / kandang pada ruang ini.
                            </p>
                          ) : (
                            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                              {room.beds.map((bed) => (
                                <div
                                  key={bed.id}
                                  className="flex flex-col justify-between rounded-lg border border-line bg-paper/30 p-3 text-xs"
                                >
                                  <div>
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="flex items-center gap-1.5 font-mono font-semibold text-ink">
                                        <BedDouble
                                          className="h-3.5 w-3.5 text-forest-700"
                                          aria-hidden="true"
                                        />
                                        {bed.code}
                                      </span>
                                      <Badge
                                        tone={
                                          bed.is_occupied
                                            ? 'ochre'
                                            : bed.is_active
                                              ? 'ok'
                                              : 'neutral'
                                        }
                                      >
                                        {bed.is_occupied
                                          ? 'Terisi'
                                          : bed.is_active
                                            ? 'Tersedia'
                                            : 'Nonaktif'}
                                      </Badge>
                                    </div>
                                    {bed.daily_rate && Number(bed.daily_rate) > 0 && (
                                      <p className="mt-1 font-mono text-[11px] text-ink-soft">
                                        Tarif: {formatCurrencyString(bed.daily_rate)}/hari
                                      </p>
                                    )}
                                    {bed.active_pet_name && (
                                      <p className="mt-1.5 font-medium text-ink">
                                        Pasien:{' '}
                                        {bed.active_admission_id ? (
                                          <Link
                                            href={`/org/${orgSlug}/hospital/admissions/${bed.active_admission_id}${branchSuffix}`}
                                            className="text-forest-700 underline underline-offset-2 hover:text-forest-800"
                                          >
                                            {bed.active_pet_name}
                                          </Link>
                                        ) : (
                                          bed.active_pet_name
                                        )}
                                      </p>
                                    )}
                                  </div>

                                  {canManageFacility && (
                                    <div className="mt-2.5 flex items-center justify-end gap-1 border-t border-line/60 pt-2">
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="ghost"
                                        className="h-7 px-2 text-xs"
                                        onClick={() => openEditBed(bed, room.name)}
                                      >
                                        <Pencil className="h-3 w-3" aria-hidden="true" />
                                        Ubah
                                      </Button>
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="ghost"
                                        disabled={bed.is_occupied}
                                        className="h-7 px-2 text-xs text-danger-600 hover:bg-danger-50 hover:text-danger-700"
                                        onClick={() =>
                                          setDeleteTarget({
                                            kind: 'bed',
                                            id: bed.id,
                                            label: `Tempat tidur ${bed.code}`,
                                          })
                                        }
                                      >
                                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                                        Hapus
                                      </Button>
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Panel>

      <WardFormDrawer
        open={wardDrawerOpen}
        editingWard={editingWard}
        error={wardDrawerError}
        isSaving={isWardSaving}
        disabled={!branchId}
        onClose={() => {
          setWardDrawerOpen(false);
          setEditingWard(null);
          setWardDrawerError(null);
        }}
        onCreate={(vals) => createWardMut.mutate(vals)}
        onUpdate={(id, vals) => updateWardMut.mutate({ id, vals })}
      />

      <RoomFormDrawer
        open={roomDrawerOpen}
        targetWard={roomTargetWard}
        editingRoom={editingRoom}
        error={roomDrawerError}
        isSaving={isRoomSaving}
        onClose={() => {
          setRoomDrawerOpen(false);
          setRoomTargetWard(null);
          setEditingRoom(null);
          setRoomDrawerError(null);
        }}
        onCreate={(wardId, vals) => createRoomMut.mutate({ wardId, vals })}
        onUpdate={(roomId, vals) => updateRoomMut.mutate({ roomId, vals })}
      />

      <BedFormDrawer
        open={bedDrawerOpen}
        targetRoom={bedTargetRoom}
        editingBed={editingBed}
        error={bedDrawerError}
        isSaving={isBedSaving}
        onClose={() => {
          setBedDrawerOpen(false);
          setBedTargetRoom(null);
          setEditingBed(null);
          setBedDrawerError(null);
        }}
        onCreate={(roomId, vals) => createBedMut.mutate({ roomId, vals })}
        onUpdate={(bedId, vals) => updateBedMut.mutate({ bedId, vals })}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Hapus ${deleteTarget?.label ?? 'item'}?`}
        description="Fasilitas yang sedang memiliki pasien rawat inap aktif tidak dapat dihapus. Tindakan ini akan menonaktifkan/menghapus fasilitas dari papan bangsal."
        confirmLabel="Ya, Hapus"
        tone="danger"
        loading={deleteMut.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteMut.mutate(deleteTarget);
        }}
      />
    </div>
  );
}
