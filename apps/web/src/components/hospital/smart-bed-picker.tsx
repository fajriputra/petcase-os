'use client';

import { AlertTriangle, BedDouble } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Alert } from '@/components/ui/feedback';
import { Field, Select } from '@/components/ui/field';
import type { SelectOption } from '@/components/ui/select.types';
import { formatCurrencyString } from '@/lib/format';
import type { HospitalWardItem } from './hospital.types';

export interface SmartBedPickerProps {
  orgSlug?: string;
  branchSuffix?: string;
  wards: HospitalWardItem[];
  loading?: boolean;
  isError?: boolean;
  selectedBedId: string;
  onSelectBedId: (bedId: string) => void;
  mode: 'admission-create' | 'bed-transfer';
  idPrefix?: string;
  resetKey?: number;
}

function WardsMenuLink({ href }: { href: string | null }) {
  if (!href) {
    return <strong>Bangsal &amp; Ruang</strong>;
  }
  return (
    <Link
      href={href}
      className="font-semibold text-amber-950 underline underline-offset-2 hover:text-forest-800"
    >
      Bangsal &amp; Ruang
    </Link>
  );
}

export function SmartBedPicker({
  orgSlug,
  branchSuffix = '',
  wards,
  loading = false,
  isError = false,
  selectedBedId,
  onSelectBedId,
  mode,
  idPrefix = 'smart-bed',
  resetKey = 0,
}: SmartBedPickerProps) {
  const [selectedWardId, setSelectedWardId] = useState('');
  const [selectedRoomId, setSelectedRoomId] = useState('');

  useEffect(() => {
    setSelectedWardId('');
    setSelectedRoomId('');
  }, [resetKey]);

  const activeWardEntries = useMemo(
    () =>
      wards
        .filter((w) => w.is_active)
        .map((ward) => {
          const rooms = ward.rooms
            .filter((r) => r.is_active)
            .map((room) => {
              const activeBeds = room.beds.filter((b) => b.is_active);
              const availableBeds = activeBeds.filter((b) => !b.is_occupied);
              return {
                room,
                totalActive: activeBeds.length,
                availableBeds,
                availableCount: availableBeds.length,
              };
            });
          const totalActive = rooms.reduce((sum, r) => sum + r.totalActive, 0);
          const availableCount = rooms.reduce((sum, r) => sum + r.availableCount, 0);
          return { ward, rooms, totalActive, availableCount };
        }),
    [wards],
  );

  const branchTotalActive = useMemo(
    () => activeWardEntries.reduce((sum, w) => sum + w.totalActive, 0),
    [activeWardEntries],
  );
  const branchTotalAvailable = useMemo(
    () => activeWardEntries.reduce((sum, w) => sum + w.availableCount, 0),
    [activeWardEntries],
  );

  const selectedWardEntry = useMemo(
    () => activeWardEntries.find((w) => w.ward.id === selectedWardId) ?? null,
    [activeWardEntries, selectedWardId],
  );

  const selectedRoomEntry = useMemo(
    () => selectedWardEntry?.rooms.find((r) => r.room.id === selectedRoomId) ?? null,
    [selectedWardEntry, selectedRoomId],
  );

  // Pastikan bed terpilih selalu valid & masih tersedia (tidak terisi)
  useEffect(() => {
    if (loading || isError || !selectedBedId) return;
    const stillAvailable = activeWardEntries.some((w) =>
      w.rooms.some((r) => r.availableBeds.some((b) => b.id === selectedBedId)),
    );
    if (!stillAvailable) {
      onSelectBedId('');
    }
  }, [loading, isError, selectedBedId, activeWardEntries, onSelectBedId]);

  const isBranchEmpty = !loading && !isError && branchTotalActive === 0;
  const isBranchFull = !loading && !isError && branchTotalActive > 0 && branchTotalAvailable === 0;
  const isBranchUnavailable = isError || isBranchEmpty || isBranchFull;

  const isSelectedWardEmpty = Boolean(selectedWardEntry && selectedWardEntry.totalActive === 0);
  const isSelectedWardFull = Boolean(
    selectedWardEntry &&
      selectedWardEntry.totalActive > 0 &&
      selectedWardEntry.availableCount === 0,
  );
  const isSelectedRoomEmpty = Boolean(selectedRoomEntry && selectedRoomEntry.totalActive === 0);
  const isSelectedRoomFull = Boolean(
    selectedRoomEntry &&
      selectedRoomEntry.totalActive > 0 &&
      selectedRoomEntry.availableCount === 0,
  );

  const wardOptions = useMemo<SelectOption[]>(() => {
    if (isBranchUnavailable) return [];
    return activeWardEntries.map((w) => {
      if (w.totalActive === 0) {
        return {
          value: w.ward.id,
          label: `${w.ward.name} (Belum ada ruang/bed)`,
        };
      }
      if (w.availableCount === 0) {
        return {
          value: w.ward.id,
          label: `${w.ward.name} (Penuh · 0/${w.totalActive})`,
        };
      }
      return {
        value: w.ward.id,
        label: `${w.ward.name} (${w.availableCount}/${w.totalActive} tersedia)`,
      };
    });
  }, [activeWardEntries, isBranchUnavailable]);

  const roomOptions = useMemo<SelectOption[]>(() => {
    if (isBranchUnavailable || !selectedWardEntry || isSelectedWardEmpty || isSelectedWardFull) {
      return [];
    }
    return selectedWardEntry.rooms.map((r) => {
      if (r.totalActive === 0) {
        return {
          value: r.room.id,
          label: `${r.room.name} (Belum ada tempat tidur)`,
        };
      }
      if (r.availableCount === 0) {
        return {
          value: r.room.id,
          label: `${r.room.name} (Penuh · 0/${r.totalActive})`,
        };
      }
      return {
        value: r.room.id,
        label: `${r.room.name} (${r.availableCount}/${r.totalActive} tersedia)`,
      };
    });
  }, [isBranchUnavailable, selectedWardEntry, isSelectedWardEmpty, isSelectedWardFull]);

  const bedOptions = useMemo<SelectOption[]>(() => {
    if (
      isBranchUnavailable ||
      !selectedRoomEntry ||
      isSelectedWardEmpty ||
      isSelectedWardFull ||
      isSelectedRoomEmpty ||
      isSelectedRoomFull
    ) {
      return [];
    }
    return selectedRoomEntry.availableBeds.map((b) => ({
      value: b.id,
      label:
        b.daily_rate && Number(b.daily_rate) > 0
          ? `${b.code} · ${formatCurrencyString(b.daily_rate)}/hari`
          : b.code,
    }));
  }, [
    isBranchUnavailable,
    selectedRoomEntry,
    isSelectedWardEmpty,
    isSelectedWardFull,
    isSelectedRoomEmpty,
    isSelectedRoomFull,
  ]);

  const wardsHref = orgSlug ? `/org/${orgSlug}/hospital/wards${branchSuffix}` : null;

  const handleWardChange = (nextWardId: string) => {
    setSelectedWardId(nextWardId);
    onSelectBedId('');
    const nextWard = activeWardEntries.find((w) => w.ward.id === nextWardId);
    if (nextWard && nextWard.availableCount > 0 && nextWard.rooms.length === 1) {
      setSelectedRoomId(nextWard.rooms[0]!.room.id);
    } else {
      setSelectedRoomId('');
    }
  };

  const handleRoomChange = (nextRoomId: string) => {
    setSelectedRoomId(nextRoomId);
    onSelectBedId('');
  };

  const emptyTargetLabel =
    isSelectedRoomEmpty && selectedRoomEntry
      ? `Ruang ${selectedRoomEntry.room.name}`
      : selectedWardEntry
        ? `Bangsal ${selectedWardEntry.ward.name}`
        : 'Bangsal/Ruang ini';

  const fullTargetLabel =
    isSelectedRoomFull && selectedRoomEntry
      ? `Ruang ${selectedRoomEntry.room.name}`
      : selectedWardEntry
        ? `Bangsal ${selectedWardEntry.ward.name}`
        : 'bangsal / ruang terpilih';

  const fullTargetTotal =
    isSelectedRoomFull && selectedRoomEntry
      ? selectedRoomEntry.totalActive
      : selectedWardEntry
        ? selectedWardEntry.totalActive
        : 0;

  return (
    <div className="space-y-3 rounded-xl border border-line bg-paper/35 p-3.5 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
          <BedDouble className="h-4 w-4 text-forest-700" aria-hidden="true" />
          <span>
            {mode === 'admission-create'
              ? 'Penempatan Tempat Tidur (Opsional)'
              : 'Pilih Bangsal, Ruang & Tempat Tidur Tujuan'}
          </span>
        </div>
        {!loading && !isError && (
          <span className="text-[11px] font-medium text-ink-soft">
            {branchTotalActive === 0
              ? 'Belum ada tempat tidur aktif'
              : `${branchTotalAvailable}/${branchTotalActive} tempat tidur tersedia`}
          </span>
        )}
      </div>

      {isError ? (
        <Alert tone="danger">
          Gagal memuat daftar bangsal dan tempat tidur. Coba muat ulang atau periksa izin akses.
        </Alert>
      ) : isBranchEmpty ? (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-lg border border-amber-300/80 bg-amber-50/95 px-3.5 py-3 text-sm leading-relaxed text-amber-900"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
          <p>
            Cabang ini belum memiliki ruang atau tempat tidur rawat inap aktif. Tambahkan terlebih
            dahulu di menu <WardsMenuLink href={wardsHref} />
            {mode === 'admission-create'
              ? ', atau lanjutkan pendaftaran tanpa tempat tidur (daftar tunggu).'
              : ' sebelum menempatkan atau memindahkan pasien.'}
          </p>
        </div>
      ) : isBranchFull ? (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-lg border border-amber-300/80 bg-amber-50/95 px-3.5 py-3 text-sm leading-relaxed text-amber-900"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
          <p>
            Seluruh tempat tidur rawat inap pada cabang ini sedang terisi penuh (0/
            {branchTotalActive}). Tambahkan tempat tidur baru di menu{' '}
            <WardsMenuLink href={wardsHref} />
            {mode === 'admission-create'
              ? ', atau lanjutkan pendaftaran tanpa tempat tidur (daftar tunggu).'
              : ' sebelum menempatkan atau memindahkan pasien.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <Field label="1. Pilih Bangsal" htmlFor={`${idPrefix}-ward`}>
            <Select
              id={`${idPrefix}-ward`}
              value={selectedWardId}
              loading={loading}
              placeholder={
                mode === 'admission-create'
                  ? 'Tanpa tempat tidur dulu (daftar tunggu)'
                  : 'Pilih bangsal tujuan…'
              }
              options={wardOptions}
              onChange={(e) => handleWardChange(e.target.value)}
            />
          </Field>

          {selectedWardEntry && !isSelectedWardEmpty && !isSelectedWardFull && (
            <Field label="2. Pilih Ruang" htmlFor={`${idPrefix}-room`}>
              <Select
                id={`${idPrefix}-room`}
                value={selectedRoomId}
                placeholder="Pilih ruang rawat…"
                options={roomOptions}
                onChange={(e) => handleRoomChange(e.target.value)}
              />
            </Field>
          )}

          {(isSelectedWardEmpty || isSelectedRoomEmpty) && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-lg border border-amber-300/80 bg-amber-50/95 px-3.5 py-3 text-sm leading-relaxed text-amber-900"
            >
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
                aria-hidden="true"
              />
              <p>
                <strong>{emptyTargetLabel}</strong> belum memiliki{' '}
                {isSelectedRoomEmpty ? 'tempat tidur' : 'ruang atau tempat tidur'}. Tambahkan
                terlebih dahulu di menu <WardsMenuLink href={wardsHref} />.
              </p>
            </div>
          )}

          {(isSelectedWardFull || isSelectedRoomFull) && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-lg border border-amber-300/80 bg-amber-50/95 px-3.5 py-3 text-sm leading-relaxed text-amber-900"
            >
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
                aria-hidden="true"
              />
              <p>
                Semua tempat tidur di <strong>{fullTargetLabel}</strong> sedang terisi penuh (0/
                {fullTargetTotal}). Silakan pilih bangsal atau ruang lain yang masih tersedia, atau
                tambahkan tempat tidur baru di menu <WardsMenuLink href={wardsHref} />.
              </p>
            </div>
          )}

          <Field
            label="3. Pilih Tempat Tidur Tersedia"
            htmlFor={`${idPrefix}-bed`}
            required={mode === 'bed-transfer'}
          >
            <Select
              id={`${idPrefix}-bed`}
              value={selectedBedId}
              disabled={
                loading ||
                !selectedWardEntry ||
                !selectedRoomEntry ||
                isSelectedWardEmpty ||
                isSelectedWardFull ||
                isSelectedRoomEmpty ||
                isSelectedRoomFull ||
                bedOptions.length === 0
              }
              placeholder={
                !selectedWardEntry
                  ? 'Pilih bangsal terlebih dahulu…'
                  : isSelectedWardEmpty || isSelectedRoomEmpty
                    ? 'Belum ada tempat tidur di lokasi ini'
                    : isSelectedWardFull || isSelectedRoomFull
                      ? 'Semua tempat tidur sedang terisi penuh'
                      : !selectedRoomEntry
                        ? 'Pilih ruang terlebih dahulu…'
                        : 'Pilih tempat tidur kosong…'
              }
              options={bedOptions}
              onChange={(e) => onSelectBedId(e.target.value)}
            />
          </Field>
        </div>
      )}
    </div>
  );
}
