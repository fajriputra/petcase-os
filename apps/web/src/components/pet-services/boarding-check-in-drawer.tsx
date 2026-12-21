'use client';

import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Alert } from '@/components/ui/feedback';
import { Field, Select } from '@/components/ui/field';
import { apiRequest } from '@/lib/api-client';
import type { BoardingReservationItem, BoardingRoomItem } from './pet-services.types';

export function BoardingCheckInDrawer({
  target,
  rooms,
  orgId,
  branchId,
  onClose,
  onCheckedIn,
}: {
  target: BoardingReservationItem | null;
  rooms: BoardingRoomItem[];
  orgId: string;
  branchId: string | undefined;
  onClose: () => void;
  onCheckedIn: () => Promise<void>;
}) {
  const [selectedRoomId, setSelectedRoomId] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const checkInMut = useMutation({
    mutationFn: async (input: { id: string; version: number; roomId: string }) => {
      await apiRequest(`/boarding-reservations/${input.id}/check-in`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: { version: input.version, boarding_facility_room_id: input.roomId },
      });
    },
    onSuccess: async () => {
      setSelectedRoomId('');
      setErrorMsg(null);
      onClose();
      await onCheckedIn();
    },
    onError: (e: Error) => setErrorMsg(e.message),
  });

  const roomOptions = rooms
    .filter((r) => r.is_active && !r.is_occupied)
    .map((r) => ({ value: r.id, label: `${r.code} — ${r.name}` }));

  return (
    <Drawer
      open={Boolean(target)}
      onClose={onClose}
      title={`Check-In: ${target?.pet_name ?? ''}`}
      description="Pilih kamar kosong yang akan ditempati selama penitipan."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Batal
          </Button>
          <Button
            disabled={!selectedRoomId}
            loading={checkInMut.isPending}
            loadingText="Memproses…"
            onClick={() => {
              if (target && selectedRoomId) {
                checkInMut.mutate({
                  id: target.id,
                  version: target.version,
                  roomId: selectedRoomId,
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
        {errorMsg && <Alert tone="danger">{errorMsg}</Alert>}
        <Field label="Pilih Kamar Penitipan" required>
          <Select
            value={selectedRoomId}
            placeholder="Pilih kamar tersedia"
            options={roomOptions}
            onChange={(e) => setSelectedRoomId(e.target.value)}
          />
        </Field>
      </div>
    </Drawer>
  );
}
