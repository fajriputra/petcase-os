'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BedDouble,
  Building2,
  Home,
  Layers,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/feedback';
import { Input } from '@/components/ui/field';
import { Panel } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatEnumLabel, formatMoney } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import { BoardingRoomDrawer } from './boarding-room-drawer';
import { BoardingZoneDrawer } from './boarding-zone-drawer';
import type { BoardingRoomItem, BoardingZoneItem } from './pet-services.types';

function RoomCard({
  room,
  canManage,
  onEdit,
  onDelete,
}: {
  room: BoardingRoomItem;
  canManage: boolean;
  onEdit: (room: BoardingRoomItem) => void;
  onDelete: (room: BoardingRoomItem) => void;
}) {
  const occupiedPet = room.occupied_by_pet_name ?? room.active_pet_name;

  return (
    <div className="flex flex-col justify-between rounded-xl border border-line bg-white p-4 transition-colors hover:border-line-strong">
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <Home className="h-4 w-4 shrink-0 text-forest-700" aria-hidden="true" />
            <span className="truncate font-mono text-xs font-semibold text-ink">{room.code}</span>
          </div>
          {!room.is_active ? (
            <Badge tone="neutral">Nonaktif</Badge>
          ) : room.is_occupied ? (
            <Badge tone="ochre">Terisi</Badge>
          ) : (
            <Badge tone="ok">Tersedia</Badge>
          )}
        </div>

        <p className="mt-1.5 text-sm font-semibold text-ink">{room.name}</p>
        <p className="mt-0.5 text-xs text-ink-soft">
          {formatEnumLabel(room.room_tier)} · {formatMoney(room.daily_rate, room.currency_code)}
          /malam
        </p>

        {occupiedPet && (
          <p className="mt-2.5 rounded-lg bg-ochre-50/75 px-2.5 py-1.5 text-xs text-ink ring-1 ring-ochre-200/80">
            Terisi: <span className="font-semibold">{occupiedPet}</span>
          </p>
        )}
      </div>

      {canManage && (
        <div className="mt-3 flex items-center justify-end gap-1 border-t border-line/70 pt-2.5">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            iconLeft={<Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => onEdit(room)}
          >
            Ubah
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="text-danger-700 hover:bg-danger-50 hover:text-danger-800"
            disabled={Boolean(room.is_occupied)}
            title={
              room.is_occupied
                ? 'Kamar sedang terisi dan tidak dapat dihapus'
                : 'Hapus unit kamar'
            }
            iconLeft={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => onDelete(room)}
          >
            Hapus
          </Button>
        </div>
      )}
    </div>
  );
}

export function BoardingRoomsPanel({
  orgId,
  branchId,
  canManage,
}: {
  orgId: string;
  branchId: string | undefined;
  canManage: boolean;
}) {
  const qc = useQueryClient();
  const [searchText, setSearchText] = useState('');
  const [zoneDrawerOpen, setZoneDrawerOpen] = useState(false);
  const [editingZone, setEditingZone] = useState<BoardingZoneItem | null>(null);
  const [deletingZone, setDeletingZone] = useState<BoardingZoneItem | null>(null);

  const [roomDrawerOpen, setRoomDrawerOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState<BoardingRoomItem | null>(null);
  const [defaultZoneForRoom, setDefaultZoneForRoom] = useState<string | null>(null);
  const [deletingRoom, setDeletingRoom] = useState<BoardingRoomItem | null>(null);

  const zonesQuery = useQuery({
    queryKey: ['boarding-zones', orgId, branchId],
    enabled: Boolean(branchId),
    queryFn: async () =>
      (await apiRequest<BoardingZoneItem[]>('/boarding-zones', { organizationId: orgId, branchId }))
        .data,
  });

  const roomsQuery = useQuery({
    queryKey: ['boarding-rooms', orgId, branchId],
    enabled: Boolean(branchId),
    queryFn: async () =>
      (await apiRequest<BoardingRoomItem[]>('/boarding-rooms', { organizationId: orgId, branchId }))
        .data,
  });

  const invalidateAll = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['boarding-zones', orgId, branchId] }),
      qc.invalidateQueries({ queryKey: ['boarding-rooms', orgId, branchId] }),
    ]);
  };

  const deleteZoneMut = useMutation({
    mutationFn: async (zoneId: string) => {
      await apiRequest(`/boarding-zones/${zoneId}`, {
        method: 'DELETE',
        organizationId: orgId,
        branchId,
      });
    },
    onSuccess: async () => {
      toast.success('Zona penitipan berhasil dihapus.');
      setDeletingZone(null);
      await invalidateAll();
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal menghapus zona penitipan.'));
    },
  });

  const deleteRoomMut = useMutation({
    mutationFn: async (roomId: string) => {
      await apiRequest(`/boarding-rooms/${roomId}`, {
        method: 'DELETE',
        organizationId: orgId,
        branchId,
      });
    },
    onSuccess: async () => {
      toast.success('Unit kamar penitipan berhasil dihapus.');
      setDeletingRoom(null);
      await invalidateAll();
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal menghapus unit kamar penitipan.'));
    },
  });

  const zones = useMemo(() => zonesQuery.data ?? [], [zonesQuery.data]);
  const rooms = useMemo(() => roomsQuery.data ?? [], [roomsQuery.data]);

  const stats = useMemo(() => {
    const activeRooms = rooms.filter((r) => r.is_active);
    const occupiedRooms = rooms.filter((r) => r.is_occupied);
    const availableRooms = activeRooms.filter((r) => !r.is_occupied);
    return {
      totalZones: zones.length,
      totalRooms: rooms.length,
      availableRooms: availableRooms.length,
      occupiedRooms: occupiedRooms.length,
    };
  }, [zones, rooms]);

  const { filteredZones, roomsByZone, unzonedRooms } = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    const byZone = new Map<string, BoardingRoomItem[]>();
    const unzoned: BoardingRoomItem[] = [];

    for (const room of rooms) {
      const matchesRoom =
        !q ||
        room.name.toLowerCase().includes(q) ||
        room.code.toLowerCase().includes(q) ||
        room.room_tier.toLowerCase().includes(q) ||
        (room.zone_name?.toLowerCase().includes(q) ?? false) ||
        (room.active_pet_name?.toLowerCase().includes(q) ?? false);

      if (!room.zone_id) {
        if (matchesRoom) unzoned.push(room);
        continue;
      }

      if (matchesRoom) {
        const list = byZone.get(room.zone_id) ?? [];
        list.push(room);
        byZone.set(room.zone_id, list);
      }
    }

    const visibleZones = zones.filter((z) => {
      if (!q) return true;
      const zoneMatches =
        z.name.toLowerCase().includes(q) ||
        z.code.toLowerCase().includes(q) ||
        (z.description?.toLowerCase().includes(q) ?? false);
      const hasMatchingRooms = (byZone.get(z.id)?.length ?? 0) > 0;
      return zoneMatches || hasMatchingRooms;
    });

    return { filteredZones: visibleZones, roomsByZone: byZone, unzonedRooms: unzoned };
  }, [zones, rooms, searchText]);

  const isLoading = (zonesQuery.isLoading || roomsQuery.isLoading) && zones.length === 0 && rooms.length === 0;

  return (
    <div className="space-y-6">
      <Panel
        title="Kamar & Zona Penitipan"
        description="Kelola struktur 2 jenjang Zona / Ruang Penitipan beserta unit kamar dan ketersediaannya pada cabang aktif."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-56">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-mute"
                aria-hidden="true"
              />
              <Input
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Cari zona atau kamar…"
                className="h-9 pl-8 text-xs"
                aria-label="Cari zona atau unit kamar penitipan"
              />
            </div>
            {canManage && (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  iconLeft={<Building2 className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => {
                    setEditingZone(null);
                    setZoneDrawerOpen(true);
                  }}
                >
                  Tambah Zona / Ruang
                </Button>
                <Button
                  type="button"
                  size="sm"
                  iconLeft={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => {
                    setEditingRoom(null);
                    setDefaultZoneForRoom(null);
                    setRoomDrawerOpen(true);
                  }}
                >
                  Tambah Unit Kamar
                </Button>
              </>
            )}
          </div>
        }
      >
        <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-line bg-paper/40 px-3.5 py-2.5">
            <p className="text-[11px] font-medium uppercase tracking-wide text-ink-mute">
              Zona / Ruang
            </p>
            <p className="mt-0.5 font-display text-xl font-semibold text-ink">{stats.totalZones}</p>
          </div>
          <div className="rounded-xl border border-line bg-paper/40 px-3.5 py-2.5">
            <p className="text-[11px] font-medium uppercase tracking-wide text-ink-mute">
              Total Unit Kamar
            </p>
            <p className="mt-0.5 font-display text-xl font-semibold text-ink">{stats.totalRooms}</p>
          </div>
          <div className="rounded-xl border border-line bg-paper/40 px-3.5 py-2.5">
            <p className="text-[11px] font-medium uppercase tracking-wide text-ink-mute">
              Kamar Tersedia
            </p>
            <p className="mt-0.5 font-display text-xl font-semibold text-forest-700">
              {stats.availableRooms}
            </p>
          </div>
          <div className="rounded-xl border border-line bg-paper/40 px-3.5 py-2.5">
            <p className="text-[11px] font-medium uppercase tracking-wide text-ink-mute">
              Sedang Terisi
            </p>
            <p className="mt-0.5 font-display text-xl font-semibold text-ochre-700">
              {stats.occupiedRooms}
            </p>
          </div>
        </div>

        {isLoading ? (
          <div className="rounded-xl border border-line bg-paper/30 p-8 text-center text-sm text-ink-mute">
            Memuat daftar zona dan unit kamar penitipan…
          </div>
        ) : filteredZones.length === 0 && unzonedRooms.length === 0 ? (
          <EmptyState
            compact
            icon={<BedDouble className="h-5 w-5" aria-hidden="true" />}
            title={
              searchText.trim()
                ? 'Zona atau kamar tidak ditemukan'
                : 'Belum ada zona atau kamar penitipan'
            }
            description={
              searchText.trim()
                ? 'Coba kata kunci pencarian lain untuk menemukan zona atau kamar.'
                : 'Mulai dengan membuat Zona / Ruang Penitipan terlebih dahulu, lalu tambahkan unit kamar di dalamnya.'
            }
          />
        ) : (
          <div className="space-y-5">
            {filteredZones.map((zone) => {
              const zoneRooms = roomsByZone.get(zone.id) ?? [];
              const isFull = zone.max_rooms !== null && zone.room_count >= zone.max_rooms;

              return (
                <section
                  key={zone.id}
                  className="rounded-2xl border border-line bg-paper/35 p-4 sm:p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line/80 pb-3.5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Building2 className="h-4 w-4 shrink-0 text-forest-700" aria-hidden="true" />
                        <h3 className="text-base font-semibold text-ink">{zone.name}</h3>
                        <span className="rounded-md bg-white px-2 py-0.5 font-mono text-[11px] font-medium text-ink-soft ring-1 ring-line">
                          {zone.code}
                        </span>
                        {!zone.is_active && <Badge tone="neutral">Nonaktif</Badge>}
                        {zone.max_rooms !== null ? (
                          <Badge tone={isFull ? 'danger' : 'forest'}>
                            {zone.room_count} / {zone.max_rooms} kamar
                          </Badge>
                        ) : (
                          <Badge tone="neutral">{zone.room_count} kamar</Badge>
                        )}
                        {isFull && <Badge tone="danger">Penuh</Badge>}
                        <Badge tone={zone.available_room_count > 0 ? 'ok' : 'warn'}>
                          {zone.available_room_count} tersedia
                        </Badge>
                      </div>
                      {zone.description && (
                        <p className="mt-1 text-xs text-ink-soft">{zone.description}</p>
                      )}
                    </div>

                    {canManage && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          disabled={!zone.is_active || isFull}
                          title={
                            !zone.is_active
                              ? 'Aktifkan zona terlebih dahulu untuk menambah kamar'
                              : isFull
                                ? 'Kapasitas kamar pada zona ini sudah penuh'
                                : 'Tambahkan unit kamar baru di zona ini'
                          }
                          iconLeft={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                          onClick={() => {
                            setEditingRoom(null);
                            setDefaultZoneForRoom(zone.id);
                            setRoomDrawerOpen(true);
                          }}
                        >
                          Tambah Kamar di Zona Ini
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          iconLeft={<Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
                          onClick={() => {
                            setEditingZone(zone);
                            setZoneDrawerOpen(true);
                          }}
                        >
                          Ubah Zona
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="text-danger-700 hover:bg-danger-50 hover:text-danger-800"
                          iconLeft={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                          onClick={() => setDeletingZone(zone)}
                        >
                          Hapus
                        </Button>
                      </div>
                    )}
                  </div>

                  {zoneRooms.length === 0 ? (
                    <div className="mt-3.5 rounded-xl border border-dashed border-line-strong/70 bg-white/60 px-4 py-5 text-center text-xs text-ink-mute">
                      Belum ada unit kamar di zona ini.
                    </div>
                  ) : (
                    <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                      {zoneRooms.map((room) => (
                        <RoomCard
                          key={room.id}
                          room={room}
                          canManage={canManage}
                          onEdit={(r) => {
                            setEditingRoom(r);
                            setDefaultZoneForRoom(r.zone_id);
                            setRoomDrawerOpen(true);
                          }}
                          onDelete={setDeletingRoom}
                        />
                      ))}
                    </div>
                  )}
                </section>
              );
            })}

            {unzonedRooms.length > 0 && (
              <section className="rounded-2xl border border-line bg-paper/35 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/80 pb-3.5">
                  <div>
                    <div className="flex items-center gap-2">
                      <Layers className="h-4 w-4 text-ink-soft" aria-hidden="true" />
                      <h3 className="text-base font-semibold text-ink">Kamar Tanpa Zona</h3>
                      <Badge tone="neutral">{unzonedRooms.length} kamar</Badge>
                    </div>
                    <p className="mt-1 text-xs text-ink-soft">
                      Unit kamar mandiri yang belum dikelompokkan ke zona tertentu. Anda dapat
                      memindahkannya kapan saja lewat tombol Ubah.
                    </p>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {unzonedRooms.map((room) => (
                    <RoomCard
                      key={room.id}
                      room={room}
                      canManage={canManage}
                      onEdit={(r) => {
                        setEditingRoom(r);
                        setDefaultZoneForRoom(r.zone_id);
                        setRoomDrawerOpen(true);
                      }}
                      onDelete={setDeletingRoom}
                    />
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </Panel>

      <BoardingZoneDrawer
        open={zoneDrawerOpen}
        zone={editingZone}
        orgId={orgId}
        branchId={branchId}
        onClose={() => {
          setZoneDrawerOpen(false);
          setEditingZone(null);
        }}
      />

      <BoardingRoomDrawer
        open={roomDrawerOpen}
        room={editingRoom}
        defaultZoneId={defaultZoneForRoom}
        zones={zones}
        orgId={orgId}
        branchId={branchId}
        onClose={() => {
          setRoomDrawerOpen(false);
          setEditingRoom(null);
          setDefaultZoneForRoom(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingZone)}
        tone="danger"
        title="Hapus zona penitipan ini?"
        description={
          <>
            Zona <strong>{deletingZone?.name}</strong> ({deletingZone?.code}) akan dihapus dari
            cabang ini. Penghapusan hanya diizinkan bila sudah tidak ada unit kamar aktif di dalam
            zona ini.
          </>
        }
        confirmLabel="Ya, hapus zona"
        loading={deleteZoneMut.isPending}
        onCancel={() => {
          if (!deleteZoneMut.isPending) setDeletingZone(null);
        }}
        onConfirm={() => {
          if (deletingZone) deleteZoneMut.mutate(deletingZone.id);
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingRoom)}
        tone="danger"
        title="Hapus unit kamar penitipan ini?"
        description={
          <>
            Unit kamar <strong>{deletingRoom?.name}</strong> ({deletingRoom?.code}) akan dihapus.
            Kamar yang memiliki riwayat menginap akan diarsipkan secara aman (soft-delete).
          </>
        }
        confirmLabel="Ya, hapus kamar"
        loading={deleteRoomMut.isPending}
        onCancel={() => {
          if (!deleteRoomMut.isPending) setDeletingRoom(null);
        }}
        onConfirm={() => {
          if (deletingRoom) deleteRoomMut.mutate(deletingRoom.id);
        }}
      />
    </div>
  );
}
