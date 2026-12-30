'use client';

import { Sparkles } from 'lucide-react';
import type { z } from 'zod';
import { Button } from '@/components/ui/button';
import { CheckboxField } from '@/components/ui/checkbox-field';
import { Drawer } from '@/components/ui/drawer';
import { Alert } from '@/components/ui/feedback';
import { Field, Input } from '@/components/ui/field';
import { useZodForm } from '@/lib/forms/use-zod-form';
import {
  createBedSchema,
  createRoomSchema,
  createWardSchema,
  updateBedSchema,
  updateRoomSchema,
  updateWardSchema,
} from './hospital.schemas';
import type { HospitalBedItem, HospitalRoomItem, HospitalWardItem } from './hospital.types';

export type CreateWardFormValues = z.output<typeof createWardSchema>;
export type UpdateWardFormValues = z.output<typeof updateWardSchema>;
export type CreateRoomFormValues = z.output<typeof createRoomSchema>;
export type UpdateRoomFormValues = z.output<typeof updateRoomSchema>;
export type CreateBedFormValues = z.output<typeof createBedSchema>;
export type UpdateBedFormValues = z.output<typeof updateBedSchema>;

function AutoCodeInfoHint({ text }: { text: string }) {
  return (
    <div className="flex items-start gap-2.5 rounded-lg border border-forest-200/80 bg-forest-50/50 px-3.5 py-2.5 text-xs leading-relaxed text-forest-800">
      <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-forest-700" aria-hidden="true" />
      <span>{text}</span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Ward Drawer
// ---------------------------------------------------------------------------

function CreateWardFormBody({
  error,
  onSubmit,
}: {
  error: string | null;
  onSubmit: (vals: CreateWardFormValues) => void;
}) {
  const form = useZodForm(createWardSchema, {
    name: '',
    is_isolation: false,
    max_rooms: '',
  });

  return (
    <form
      id="hospital-ward-drawer-form"
      noValidate
      className="space-y-4"
      onSubmit={form.handleSubmit(onSubmit)}
    >
      {error && <Alert tone="danger">{error}</Alert>}
      <AutoCodeInfoHint text="Kode bangsal dibuat otomatis oleh sistem (mis. BGS-ISOLASI-01)" />
      <Field label="Nama bangsal" htmlFor="create-ward-name" required error={form.errors.name}>
        <Input
          id="create-ward-name"
          value={form.values.name}
          invalid={Boolean(form.errors.name)}
          onChange={(e) => form.setValue('name', e.target.value)}
          placeholder="Bangsal ICU Hewan"
        />
      </Field>
      <Field
        label="Maksimal Ruang (Opsional)"
        htmlFor="create-ward-max-rooms"
        hint="Kosongkan bila tanpa batas"
        error={form.errors.max_rooms}
      >
        <Input
          id="create-ward-max-rooms"
          type="number"
          min={1}
          max={500}
          step={1}
          inputMode="numeric"
          value={form.values.max_rooms}
          invalid={Boolean(form.errors.max_rooms)}
          onChange={(e) => form.setValue('max_rooms', e.target.value)}
          placeholder="Contoh: 5"
        />
      </Field>
      <div className="rounded-lg border border-line bg-paper/40 px-3.5 py-3">
        <CheckboxField
          name="create_ward_is_isolation"
          label="Bangsal isolasi penyakit menular"
          checked={form.values.is_isolation}
          onChange={(e) => form.setValue('is_isolation', e.target.checked)}
        />
      </div>
    </form>
  );
}

function EditWardFormBody({
  ward,
  error,
  onSubmit,
}: {
  ward: HospitalWardItem;
  error: string | null;
  onSubmit: (vals: UpdateWardFormValues) => void;
}) {
  const form = useZodForm(updateWardSchema, {
    code: ward.code,
    name: ward.name,
    is_isolation: ward.is_isolation,
    is_active: ward.is_active,
    max_rooms: ward.max_rooms != null ? String(ward.max_rooms) : '',
  });

  return (
    <form
      id="hospital-ward-drawer-form"
      noValidate
      className="space-y-4"
      onSubmit={form.handleSubmit(onSubmit)}
    >
      {error && <Alert tone="danger">{error}</Alert>}
      <Field label="Kode bangsal" htmlFor="edit-ward-code" required error={form.errors.code}>
        <Input
          id="edit-ward-code"
          value={form.values.code}
          invalid={Boolean(form.errors.code)}
          onChange={(e) => form.setValue('code', e.target.value)}
          placeholder="BGS-ISOLASI-01"
        />
      </Field>
      <Field label="Nama bangsal" htmlFor="edit-ward-name" required error={form.errors.name}>
        <Input
          id="edit-ward-name"
          value={form.values.name}
          invalid={Boolean(form.errors.name)}
          onChange={(e) => form.setValue('name', e.target.value)}
          placeholder="Bangsal ICU Hewan"
        />
      </Field>
      <Field
        label="Maksimal Ruang (Opsional)"
        htmlFor="edit-ward-max-rooms"
        hint={
          ward.rooms.length > 0
            ? `Kosongkan bila tanpa batas. Saat ini terisi ${ward.rooms.length} ruang aktif.`
            : 'Kosongkan bila tanpa batas'
        }
        error={form.errors.max_rooms}
      >
        <Input
          id="edit-ward-max-rooms"
          type="number"
          min={Math.max(1, ward.rooms.length)}
          max={500}
          step={1}
          inputMode="numeric"
          value={form.values.max_rooms}
          invalid={Boolean(form.errors.max_rooms)}
          onChange={(e) => form.setValue('max_rooms', e.target.value)}
          placeholder="Tanpa batas"
        />
      </Field>
      <div className="space-y-3 rounded-lg border border-line bg-paper/40 px-3.5 py-3">
        <CheckboxField
          name="edit_ward_is_isolation"
          label="Bangsal isolasi penyakit menular"
          checked={form.values.is_isolation}
          onChange={(e) => form.setValue('is_isolation', e.target.checked)}
        />
        <CheckboxField
          name="edit_ward_is_active"
          label="Bangsal aktif menerima pasien"
          checked={form.values.is_active}
          onChange={(e) => form.setValue('is_active', e.target.checked)}
        />
      </div>
    </form>
  );
}

export function WardFormDrawer({
  open,
  editingWard,
  error,
  isSaving,
  disabled,
  onClose,
  onCreate,
  onUpdate,
}: {
  open: boolean;
  editingWard: HospitalWardItem | null;
  error: string | null;
  isSaving: boolean;
  disabled: boolean;
  onClose: () => void;
  onCreate: (vals: CreateWardFormValues) => void;
  onUpdate: (id: string, vals: UpdateWardFormValues) => void;
}) {
  return (
    <Drawer
      open={open}
      onClose={() => {
        if (!isSaving) onClose();
      }}
      title={editingWard ? `Ubah Bangsal — ${editingWard.name}` : 'Tambah Bangsal Rawat Inap'}
      description="Bangsal digunakan untuk mengelompokkan ruang dan tempat tidur rawat inap cabang."
      size="md"
      footer={
        <>
          <Button type="button" variant="ghost" disabled={isSaving} onClick={onClose}>
            Batal
          </Button>
          <Button
            type="submit"
            form="hospital-ward-drawer-form"
            loading={isSaving}
            disabled={disabled}
          >
            {editingWard ? 'Simpan Perubahan' : 'Simpan Bangsal'}
          </Button>
        </>
      }
    >
      {open ? (
        editingWard ? (
          <EditWardFormBody
            key={editingWard.id}
            ward={editingWard}
            error={error}
            onSubmit={(vals) => onUpdate(editingWard.id, vals)}
          />
        ) : (
          <CreateWardFormBody key="create-ward" error={error} onSubmit={onCreate} />
        )
      ) : null}
    </Drawer>
  );
}

// ---------------------------------------------------------------------------
// Room Drawer
// ---------------------------------------------------------------------------

function CreateRoomFormBody({
  error,
  onSubmit,
}: {
  error: string | null;
  onSubmit: (vals: CreateRoomFormValues) => void;
}) {
  const form = useZodForm(createRoomSchema, { name: '', max_beds: '' });

  return (
    <form
      id="hospital-room-drawer-form"
      noValidate
      className="space-y-4"
      onSubmit={form.handleSubmit(onSubmit)}
    >
      {error && <Alert tone="danger">{error}</Alert>}
      <AutoCodeInfoHint text="Kode ruang digabung otomatis dari kode bangsal + nama ruang" />
      <Field label="Nama ruang" htmlFor="create-room-name" required error={form.errors.name}>
        <Input
          id="create-room-name"
          value={form.values.name}
          invalid={Boolean(form.errors.name)}
          onChange={(e) => form.setValue('name', e.target.value)}
          placeholder="Contoh: Ruang Rawat Kucing A"
        />
      </Field>
      <Field
        label="Maksimal Tempat Tidur (Opsional)"
        htmlFor="create-room-max-beds"
        hint="Kosongkan bila tanpa batas"
        error={form.errors.max_beds}
      >
        <Input
          id="create-room-max-beds"
          type="number"
          min={1}
          max={500}
          step={1}
          inputMode="numeric"
          value={form.values.max_beds}
          invalid={Boolean(form.errors.max_beds)}
          onChange={(e) => form.setValue('max_beds', e.target.value)}
          placeholder="Contoh: 6"
        />
      </Field>
    </form>
  );
}

function EditRoomFormBody({
  room,
  error,
  onSubmit,
}: {
  room: HospitalRoomItem;
  error: string | null;
  onSubmit: (vals: UpdateRoomFormValues) => void;
}) {
  const form = useZodForm(updateRoomSchema, {
    code: room.code,
    name: room.name,
    max_beds: room.max_beds != null ? String(room.max_beds) : '',
  });

  return (
    <form
      id="hospital-room-drawer-form"
      noValidate
      className="space-y-4"
      onSubmit={form.handleSubmit(onSubmit)}
    >
      {error && <Alert tone="danger">{error}</Alert>}
      <Field label="Kode ruang" htmlFor="edit-room-code" required error={form.errors.code}>
        <Input
          id="edit-room-code"
          value={form.values.code}
          invalid={Boolean(form.errors.code)}
          onChange={(e) => form.setValue('code', e.target.value)}
          placeholder="Contoh: BGS-ISOLASI-01-VIP"
        />
      </Field>
      <Field label="Nama ruang" htmlFor="edit-room-name" required error={form.errors.name}>
        <Input
          id="edit-room-name"
          value={form.values.name}
          invalid={Boolean(form.errors.name)}
          onChange={(e) => form.setValue('name', e.target.value)}
          placeholder="Contoh: Ruang Rawat Kucing A"
        />
      </Field>
      <Field
        label="Maksimal Tempat Tidur (Opsional)"
        htmlFor="edit-room-max-beds"
        hint={
          room.beds.length > 0
            ? `Kosongkan bila tanpa batas. Saat ini terisi ${room.beds.length} tempat tidur aktif.`
            : 'Kosongkan bila tanpa batas'
        }
        error={form.errors.max_beds}
      >
        <Input
          id="edit-room-max-beds"
          type="number"
          min={Math.max(1, room.beds.length)}
          max={500}
          step={1}
          inputMode="numeric"
          value={form.values.max_beds}
          invalid={Boolean(form.errors.max_beds)}
          onChange={(e) => form.setValue('max_beds', e.target.value)}
          placeholder="Tanpa batas"
        />
      </Field>
    </form>
  );
}

export function RoomFormDrawer({
  open,
  targetWard,
  editingRoom,
  error,
  isSaving,
  onClose,
  onCreate,
  onUpdate,
}: {
  open: boolean;
  targetWard: HospitalWardItem | null;
  editingRoom: HospitalRoomItem | null;
  error: string | null;
  isSaving: boolean;
  onClose: () => void;
  onCreate: (wardId: string, vals: CreateRoomFormValues) => void;
  onUpdate: (roomId: string, vals: UpdateRoomFormValues) => void;
}) {
  return (
    <Drawer
      open={open}
      onClose={() => {
        if (!isSaving) onClose();
      }}
      title={editingRoom ? `Ubah Ruang — ${editingRoom.name}` : 'Tambah Ruang Rawat Inap'}
      description={
        targetWard
          ? `Menambahkan ruang baru di bangsal ${targetWard.name} (${targetWard.code}).`
          : 'Perbarui kode atau nama ruang rawat inap.'
      }
      size="md"
      footer={
        <>
          <Button type="button" variant="ghost" disabled={isSaving} onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" form="hospital-room-drawer-form" loading={isSaving}>
            {editingRoom ? 'Simpan Perubahan' : 'Simpan Ruang'}
          </Button>
        </>
      }
    >
      {open ? (
        editingRoom ? (
          <EditRoomFormBody
            key={editingRoom.id}
            room={editingRoom}
            error={error}
            onSubmit={(vals) => onUpdate(editingRoom.id, vals)}
          />
        ) : targetWard ? (
          <CreateRoomFormBody
            key={`create-room-${targetWard.id}`}
            error={error}
            onSubmit={(vals) => onCreate(targetWard.id, vals)}
          />
        ) : null
      ) : null}
    </Drawer>
  );
}

// ---------------------------------------------------------------------------
// Bed Drawer
// ---------------------------------------------------------------------------

function CreateBedFormBody({
  error,
  onSubmit,
}: {
  error: string | null;
  onSubmit: (vals: CreateBedFormValues) => void;
}) {
  const form = useZodForm(createBedSchema, {
    code: '',
    daily_rate: '',
  });

  return (
    <form
      id="hospital-bed-drawer-form"
      noValidate
      className="space-y-4"
      onSubmit={form.handleSubmit(onSubmit)}
    >
      {error && <Alert tone="danger">{error}</Alert>}
      <Field
        label="Kode / Label tempat tidur (Opsional)"
        htmlFor="create-bed-code"
        hint="Kosongkan agar dibuat otomatis dari kode ruang, atau ketik label kandang/bed khusus."
        error={form.errors.code}
      >
        <Input
          id="create-bed-code"
          placeholder="Otomatis jika dikosongkan, mis. ...-B01"
          invalid={Boolean(form.errors.code)}
          value={form.values.code ?? ''}
          onChange={(e) => form.setValue('code', e.target.value)}
        />
      </Field>
      <Field
        label="Tarif harian (Rp, opsional)"
        htmlFor="create-bed-rate"
        error={form.errors.daily_rate}
      >
        <Input
          id="create-bed-rate"
          inputMode="decimal"
          placeholder="Contoh: 150000"
          invalid={Boolean(form.errors.daily_rate)}
          value={form.values.daily_rate ?? ''}
          onChange={(e) => form.setValue('daily_rate', e.target.value)}
        />
      </Field>
    </form>
  );
}

function EditBedFormBody({
  bed,
  error,
  onSubmit,
}: {
  bed: HospitalBedItem;
  error: string | null;
  onSubmit: (vals: UpdateBedFormValues) => void;
}) {
  const form = useZodForm(updateBedSchema, {
    code: bed.code,
    daily_rate: bed.daily_rate ? String(Number(bed.daily_rate)) : '',
    is_active: bed.is_active,
  });

  return (
    <form
      id="hospital-bed-drawer-form"
      noValidate
      className="space-y-4"
      onSubmit={form.handleSubmit(onSubmit)}
    >
      {error && <Alert tone="danger">{error}</Alert>}
      <Field
        label="Kode / Label tempat tidur"
        htmlFor="edit-bed-code"
        required
        error={form.errors.code}
      >
        <Input
          id="edit-bed-code"
          placeholder="Contoh: BGS-ISO-01-VIP-B01"
          invalid={Boolean(form.errors.code)}
          value={form.values.code}
          onChange={(e) => form.setValue('code', e.target.value)}
        />
      </Field>
      <Field
        label="Tarif harian (Rp, opsional)"
        htmlFor="edit-bed-rate"
        error={form.errors.daily_rate}
      >
        <Input
          id="edit-bed-rate"
          inputMode="decimal"
          placeholder="Contoh: 150000"
          invalid={Boolean(form.errors.daily_rate)}
          value={form.values.daily_rate ?? ''}
          onChange={(e) => form.setValue('daily_rate', e.target.value)}
        />
      </Field>
      <div className="rounded-lg border border-line bg-paper/40 px-3.5 py-3">
        <CheckboxField
          name="edit_bed_is_active"
          label="Tempat tidur aktif / siap pakai"
          description={
            bed.is_occupied
              ? 'Tidak dapat dinonaktifkan saat sedang ditempati pasien.'
              : undefined
          }
          disabled={bed.is_occupied}
          checked={form.values.is_active}
          onChange={(e) => form.setValue('is_active', e.target.checked)}
        />
      </div>
    </form>
  );
}

export function BedFormDrawer({
  open,
  targetRoom,
  editingBed,
  error,
  isSaving,
  onClose,
  onCreate,
  onUpdate,
}: {
  open: boolean;
  targetRoom: { room: HospitalRoomItem; wardName: string } | null;
  editingBed: { bed: HospitalBedItem; roomName: string } | null;
  error: string | null;
  isSaving: boolean;
  onClose: () => void;
  onCreate: (roomId: string, vals: CreateBedFormValues) => void;
  onUpdate: (bedId: string, vals: UpdateBedFormValues) => void;
}) {
  return (
    <Drawer
      open={open}
      onClose={() => {
        if (!isSaving) onClose();
      }}
      title={
        editingBed
          ? `Ubah Tempat Tidur — ${editingBed.bed.code}`
          : 'Tambah Tempat Tidur / Kandang Rawat'
      }
      description={
        targetRoom
          ? `${targetRoom.wardName} · Ruang ${targetRoom.room.name} (${targetRoom.room.code})`
          : editingBed
            ? `Ruang ${editingBed.roomName}`
            : undefined
      }
      size="md"
      footer={
        <>
          <Button type="button" variant="ghost" disabled={isSaving} onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" form="hospital-bed-drawer-form" loading={isSaving}>
            {editingBed ? 'Simpan Perubahan' : 'Simpan Tempat Tidur'}
          </Button>
        </>
      }
    >
      {open ? (
        editingBed ? (
          <EditBedFormBody
            key={editingBed.bed.id}
            bed={editingBed.bed}
            error={error}
            onSubmit={(vals) => onUpdate(editingBed.bed.id, vals)}
          />
        ) : targetRoom ? (
          <CreateBedFormBody
            key={`create-bed-${targetRoom.room.id}`}
            error={error}
            onSubmit={(vals) => onCreate(targetRoom.room.id, vals)}
          />
        ) : null
      ) : null}
    </Drawer>
  );
}
