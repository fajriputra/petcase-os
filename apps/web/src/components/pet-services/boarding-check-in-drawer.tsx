'use client';

import { useMutation } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Alert } from '@/components/ui/feedback';
import { Field, Select, Textarea } from '@/components/ui/field';
import type { SelectOption } from '@/components/ui/select.types';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatEnumLabel, formatMoney } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import { UNZONED_BUCKET_ID } from './boarding.utils';
import type {
  BoardingReservationItem,
  BoardingRoomItem,
  BoardingZoneItem,
} from './pet-services.types';

export function BoardingCheckInDrawer({
  target,
  zones,
  rooms,
  orgId,
  branchId,
  onClose,
  onCheckedIn,
}: {
  target: BoardingReservationItem | null;
  zones: BoardingZoneItem[];
  rooms: BoardingRoomItem[];
  orgId: string;
  branchId: string | undefined;
  onClose: () => void;
  onCheckedIn: () => Promise<void>;
}) {
  const [selectedZoneId, setSelectedZoneId] = useState('');
  const [selectedRoomId, setSelectedRoomId] = useState('');
  const [assessment, setAssessment] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeZones = useMemo(() => zones.filter((z) => z.is_active), [zones]);

  const unzonedActiveRooms = useMemo(
    () => rooms.filter((r) => r.zone_id === null && r.is_active),
    [rooms],
  );

  const unzonedAvailableRooms = useMemo(
    () => unzonedActiveRooms.filter((r) => !r.is_occupied),
    [unzonedActiveRooms],
  );

  const zoneOptions = useMemo<SelectOption[]>(() => {
    const opts: SelectOption[] = activeZones.map((zone) => {
      const zoneRooms = rooms.filter((r) => r.zone_id === zone.id && r.is_active);
      const availRooms = zoneRooms.filter((r) => !r.is_occupied);

      if (zoneRooms.length === 0) {
        return {
          value: zone.id,
          label: `${zone.name} (Belum ada kamar)`,
          disabled: true,
        };
      }
      if (availRooms.length === 0) {
        return {
          value: zone.id,
          label: `${zone.name} (Penuh · 0/${zoneRooms.length})`,
          disabled: true,
        };
      }
      return {
        value: zone.id,
        label: `${zone.name} (${availRooms.length}/${zoneRooms.length} tersedia)`,
      };
    });

    if (unzonedActiveRooms.length > 0) {
      if (unzonedAvailableRooms.length === 0) {
        opts.push({
          value: UNZONED_BUCKET_ID,
          label: `Kamar Tanpa Zona (Penuh · 0/${unzonedActiveRooms.length})`,
          disabled: true,
        });
      } else {
        opts.push({
          value: UNZONED_BUCKET_ID,
          label: `Kamar Tanpa Zona (${unzonedAvailableRooms.length}/${unzonedActiveRooms.length} tersedia)`,
        });
      }
    }

    return opts;
  }, [activeZones, rooms, unzonedActiveRooms, unzonedAvailableRooms]);

  useEffect(() => {
    if (!target) {
      setSelectedZoneId('');
      setSelectedRoomId('');
      setAssessment('');
      setErrorMsg(null);
      return;
    }
    const firstSelectable = zoneOptions.find((z) => !z.disabled);
    setSelectedZoneId((prev) => {
      if (prev && zoneOptions.some((z) => z.value === prev && !z.disabled)) return prev;
      return firstSelectable?.value ?? '';
    });
  }, [target, zoneOptions]);

  const roomOptions = useMemo<SelectOption[]>(() => {
    if (!selectedZoneId) return [];
    const matchingRooms = rooms.filter((r) => {
      if (!r.is_active || r.is_occupied) return false;
      if (selectedZoneId === UNZONED_BUCKET_ID) return r.zone_id === null;
      return r.zone_id === selectedZoneId;
    });
    return matchingRooms.map((r) => ({
      value: r.id,
      label: `${r.code} — ${r.name} · ${formatEnumLabel(r.room_tier)} (${formatMoney(r.daily_rate, r.currency_code)}/malam)`,
    }));
  }, [rooms, selectedZoneId]);

  const checkInMut = useMutation({
    mutationFn: async (input: {
      id: string;
      version: number;
      roomId: string;
      assessmentNote: string;
    }) => {
      await apiRequest(`/boarding-reservations/${input.id}/check-in`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          version: input.version,
          boarding_facility_room_id: input.roomId,
          check_in_assessment: input.assessmentNote.trim() || undefined,
        },
      });
    },
    onSuccess: async () => {
      toast.success(`Check-in untuk ${target?.pet_name ?? 'hewan'} berhasil dicatat.`);
      setSelectedZoneId('');
      setSelectedRoomId('');
      setAssessment('');
      setErrorMsg(null);
      onClose();
      await onCheckedIn();
    },
    onError: (err) => setErrorMsg(describeApiError(err, 'Gagal melakukan check-in penitipan.')),
  });

  const handleClose = () => {
    if (checkInMut.isPending) return;
    setErrorMsg(null);
    onClose();
  };

  const hasAnyAvailableZone = zoneOptions.some((z) => !z.disabled);
  const depositPending =
    Boolean(target?.deposit?.require_deposit) && target?.deposit?.deposit_status !== 'PAID';

  return (
    <Drawer
      open={Boolean(target)}
      onClose={handleClose}
      size="md"
      title={`Check-In Penitipan: ${target?.pet_name ?? ''}`}
      description="Pilih Zona / Ruang Penitipan terlebih dahulu, lalu tentukan unit kamar kosong yang akan ditempati."
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            disabled={checkInMut.isPending}
            onClick={handleClose}
          >
            Batal
          </Button>
          <Button
            type="button"
            disabled={!selectedRoomId || depositPending}
            loading={checkInMut.isPending}
            loadingText="Memproses…"
            onClick={() => {
              if (target && selectedRoomId) {
                setErrorMsg(null);
                checkInMut.mutate({
                  id: target.id,
                  version: target.version,
                  roomId: selectedRoomId,
                  assessmentNote: assessment,
                });
              }
            }}
          >
            Konfirmasi Check-In
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {target && (
          <div className="rounded-xl border border-line bg-paper/45 p-3.5 text-xs">
            <p className="font-semibold text-ink">
              {target.pet_name} · <span className="font-normal text-ink-soft">{target.customer_name}</span>
            </p>
            <p className="mt-1 text-ink-soft">
              Rencana: {new Date(target.planned_check_in).toLocaleDateString('id-ID')} –{' '}
              {new Date(target.planned_check_out).toLocaleDateString('id-ID')}
            </p>
          </div>
        )}

        {depositPending && (
          <Alert tone="warn">
            Reservasi ini mewajibkan pembayaran DP sebesar{' '}
            <strong>{formatMoney(target?.deposit?.deposit_amount ?? '0')}</strong> sebelum
            check-in. Konfirmasi DP terlebih dahulu pada daftar reservasi.
          </Alert>
        )}

        {!hasAnyAvailableZone && (
          <Alert tone="warn">
            Saat ini tidak ada kamar penitipan yang kosong di cabang ini. Pastikan zona & unit kamar
            tersedia pada menu <strong>Kamar &amp; Zona Penitipan</strong>.
          </Alert>
        )}

        {errorMsg && <Alert tone="danger">{errorMsg}</Alert>}

        <Field
          label="1. Pilih Zona / Ruang Penitipan"
          hint="Zona yang penuh atau belum memiliki unit kamar ditandai otomatis."
          required
        >
          <Select
            value={selectedZoneId}
            placeholder="Pilih zona / ruang penitipan…"
            options={zoneOptions}
            onChange={(e) => {
              setSelectedZoneId(e.target.value);
              setSelectedRoomId('');
            }}
          />
        </Field>

        <Field
          label="2. Pilih Unit Kamar"
          hint={
            selectedZoneId
              ? 'Hanya menampilkan unit kamar aktif yang sedang kosong pada zona terpilih.'
              : 'Pilih zona terlebih dahulu untuk melihat daftar kamar.'
          }
          required
        >
          <Select
            value={selectedRoomId}
            disabled={!selectedZoneId || roomOptions.length === 0}
            placeholder={
              !selectedZoneId
                ? 'Pilih zona terlebih dahulu…'
                : roomOptions.length === 0
                  ? 'Tidak ada kamar tersedia pada zona ini'
                  : 'Pilih unit kamar tersedia…'
            }
            options={roomOptions}
            onChange={(e) => setSelectedRoomId(e.target.value)}
          />
        </Field>

        <Field label="Catatan Kondisi Awal Check-In (Opsional)">
          <Textarea
            rows={3}
            value={assessment}
            onChange={(e) => setAssessment(e.target.value)}
            placeholder="Contoh: Hewan aktif, nafsu makan normal, membawa kalung & mainan"
          />
        </Field>
      </div>
    </Drawer>
  );
}
