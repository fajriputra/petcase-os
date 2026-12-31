'use client';

import {
  AlertTriangle,
  Building2,
  CalendarPlus,
  ExternalLink,
  FileCheck2,
  PawPrint,
  Pencil,
  Plus,
  QrCode,
  Scale,
  Syringe,
  Trash2,
  Unlink,
} from 'lucide-react';
import { useState } from 'react';
import { PortalPrescriptionsSection } from '@/components/public/portal-prescriptions-section';
import { PortalVisitSummariesSection } from '@/components/public/portal-visit-summaries-section';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { Select } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import {
  useDeletePersonalPet,
  useDeletePersonalVaccineLog,
  useDeletePersonalWeightLog,
  useUnlinkClinicPet,
} from '@/hooks/use-portal-personal-pets';
import { buildGoogleCalendarUrl } from '@/lib/calendar-links';
import { cn } from '@/lib/cn';
import { formatDateTime, formatEnumLabel } from '@/lib/format';
import { resolveApiMediaUrl } from '@/lib/media-url';
import type {
  LinkedClinicPetRef,
  PetMergeSuggestion,
  PortalUnifiedPetItem,
  UnifiedPassportVaccinationItem,
  UnifiedPassportWeightItem,
  UnifiedPetPassport,
} from '@/lib/portal-pets.types';
import {
  formatDateOnlyId,
  formatPetGenderLabel,
  formatPortalPetSourceMeta,
  formatRecordKindLabel,
  getPassportSourceMeta,
  resolvePetSource,
} from '@/lib/portal-pets.utils';
import { PortalMergeSuggestionsBanner } from './portal-merge-suggestions-banner';
import { PortalSelfVaccineDrawer, PortalSelfWeightDrawer } from './portal-self-log-drawers';

export interface PortalUnifiedPetsCardsListProps {
  pets: readonly PortalUnifiedPetItem[];
  onOpenPassport: (petId: string) => void;
  onEditPersonalPet: (pet: PortalUnifiedPetItem) => void;
  onCreatePersonalPet: () => void;
  onOpenCheckinQr: (userPetId?: string | null) => void;
}

export function PortalUnifiedPetsCardsList({
  pets,
  onOpenPassport,
  onEditPersonalPet,
  onCreatePersonalPet,
  onOpenCheckinQr,
}: PortalUnifiedPetsCardsListProps) {
  const [deleteTarget, setDeleteTarget] = useState<PortalUnifiedPetItem | null>(null);
  const deletePetMutation = useDeletePersonalPet();

  if (pets.length === 0) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-ink-soft">
          Belum ada profil anabul. Buat profil pribadi sekarang untuk mencatat berat &amp; vaksin
          mandiri, atau tautkan nomor HP dengan klinik hewan.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            iconLeft={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={onCreatePersonalPet}
          >
            Tambah Anabul
          </Button>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            iconLeft={<QrCode className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => onOpenCheckinQr(null)}
          >
            QR Check-In Klinik
          </Button>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="space-y-2.5">
        {pets.map((pet) => {
          const source = resolvePetSource(pet);
          const sourceMeta = formatPortalPetSourceMeta(source);
          const photoSrc = resolveApiMediaUrl(pet.photo_url);
          const speciesText = pet.species_label ?? pet.species_name;
          const clinicsCount = pet.linked_clinics?.length ?? 0;

          return (
            <div
              key={pet.id}
              className="flex flex-col gap-3 rounded-xl border border-line bg-paper/40 p-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line bg-white">
                  {photoSrc ? (
                    <img
                      src={photoSrc}
                      alt={pet.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <PawPrint className="h-5 w-5 text-forest-700/70" aria-hidden="true" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="truncate text-sm font-semibold text-ink">{pet.name}</p>
                    <Badge tone={sourceMeta.tone}>{sourceMeta.label}</Badge>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-ink-soft">
                    {speciesText}
                    {pet.breed_name ? ` · ${pet.breed_name}` : ''}
                    {clinicsCount > 1
                      ? ` · ${clinicsCount} klinik terhubung`
                      : pet.organization_name
                        ? ` · ${pet.organization_name}`
                        : ''}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-1.5">
                <Badge tone="forest">{pet.vaccinations_count} Vaksin</Badge>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => onOpenPassport(pet.id)}
                >
                  Paspor
                </Button>
                {pet.user_pet_id && (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      aria-label={`Ubah profil ${pet.name}`}
                      onClick={() => onEditPersonalPet(pet)}
                    >
                      <Pencil className="h-3.5 w-3.5 text-ink-soft" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      aria-label={`Hapus profil ${pet.name}`}
                      onClick={() => setDeleteTarget(pet)}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-danger-600" aria-hidden="true" />
                    </Button>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget?.user_pet_id) {
            deletePetMutation.mutate(deleteTarget.user_pet_id, {
              onSuccess: () => setDeleteTarget(null),
            });
          }
        }}
        loading={deletePetMutation.isPending}
        tone="danger"
        title="Hapus profil pribadi anabul?"
        description={
          deleteTarget
            ? `Profil pribadi "${deleteTarget.name}" beserta catatan berat dan vaksin mandirinya akan dihapus. Rekam medis resmi yang tersimpan di klinik tidak terpengaruh.`
            : null
        }
        confirmLabel="Ya, hapus profil"
      />
    </>
  );
}

export interface PortalPassportTabContentProps {
  pets: readonly PortalUnifiedPetItem[];
  activePet: PortalUnifiedPetItem | null;
  activePetId: string;
  onSelectPetId: (id: string) => void;
  passport: UnifiedPetPassport | undefined;
  passportLoading: boolean;
  mergeSuggestions: readonly PetMergeSuggestion[];
  onCreatePersonalPet: () => void;
  onEditPersonalPet: (pet: PortalUnifiedPetItem) => void;
  onOpenCheckinQr: (userPetId?: string | null) => void;
}

export function PortalPassportTabContent({
  pets,
  activePet,
  activePetId,
  onSelectPetId,
  passport,
  passportLoading,
  mergeSuggestions,
  onCreatePersonalPet,
  onEditPersonalPet,
  onOpenCheckinQr,
}: PortalPassportTabContentProps) {
  const [weightDrawerOpen, setWeightDrawerOpen] = useState(false);
  const [vaccineDrawerOpen, setVaccineDrawerOpen] = useState(false);
  const [pendingDeletePet, setPendingDeletePet] = useState<PortalUnifiedPetItem | null>(null);
  const [pendingDeleteWeight, setPendingDeleteWeight] =
    useState<UnifiedPassportWeightItem | null>(null);
  const [pendingDeleteVaccine, setPendingDeleteVaccine] =
    useState<UnifiedPassportVaccinationItem | null>(null);
  const [pendingUnlinkClinic, setPendingUnlinkClinic] = useState<LinkedClinicPetRef | null>(null);

  const deletePetMutation = useDeletePersonalPet();
  const deleteWeightMutation = useDeletePersonalWeightLog();
  const deleteVaccineMutation = useDeletePersonalVaccineLog();
  const unlinkClinicMutation = useUnlinkClinicPet();

  const activeUserPetId = activePet?.user_pet_id ?? passport?.pet.user_pet_id ?? null;
  const activePetName = passport?.pet.name ?? activePet?.name ?? 'Anabul';
  const activePetSource = activePet ? resolvePetSource(activePet) : 'CLINIC_LINKED';
  const activePetSourceMeta = formatPortalPetSourceMeta(activePetSource);
  const activePhotoSrc = resolveApiMediaUrl(passport?.pet.photo_url ?? activePet?.photo_url);
  const linkedClinics = passport?.linked_clinics ?? activePet?.linked_clinics ?? [];

  return (
    <div className="space-y-4">
      {/* Action Bar: selalu tersedia bahkan saat 0 anabul */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-line bg-paper/45 p-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-ink">
            Health Passport &amp; Profil Anabul Terpadu
          </p>
          <p className="text-[11px] text-ink-soft">
            Kelola profil anabul mandiri, catat berat/vaksin pribadi, atau tunjukkan QR saat tiba di
            klinik.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            iconLeft={<QrCode className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => onOpenCheckinQr(activeUserPetId)}
          >
            QR Check-In Klinik
          </Button>
          <Button
            type="button"
            size="sm"
            iconLeft={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={onCreatePersonalPet}
          >
            Tambah Anabul
          </Button>
        </div>
      </div>

      <PortalMergeSuggestionsBanner suggestions={mergeSuggestions} />

      {pets.length === 0 ? (
        <EmptyState
          framed
          icon={<FileCheck2 className="h-5 w-5" aria-hidden="true" />}
          title="Buku Vaksin Digital belum terisi"
          description="Tambahkan profil anabul pribadi Anda sekarang untuk mulai mencatat berat & vaksin mandiri, atau tautkan nomor telepon Anda dengan klinik hewan agar kartu vaksinasi muncul otomatis."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button
                type="button"
                size="sm"
                iconLeft={<Plus className="h-4 w-4" aria-hidden="true" />}
                onClick={onCreatePersonalPet}
              >
                Tambah Anabul Pertama
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                iconLeft={<QrCode className="h-4 w-4" aria-hidden="true" />}
                onClick={() => onOpenCheckinQr(null)}
              >
                Tunjukkan QR Check-In
              </Button>
            </div>
          }
        />
      ) : (
        <>
          {/* Pemilih Anabul (Select + Quick Pet Cards) */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="w-full max-w-xs">
              <Select
                value={activePetId}
                placeholder="Pilih anabul…"
                options={pets.map((p) => ({
                  value: p.id,
                  label: `${p.name} (${p.species_label ?? p.species_name})`,
                }))}
                onChange={(e) => onSelectPetId(e.target.value)}
              />
            </div>

            {activePet && (
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={activePetSourceMeta.tone}>{activePetSourceMeta.label}</Badge>
                {activeUserPetId && (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      iconLeft={<Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
                      onClick={() => onEditPersonalPet(activePet)}
                    >
                      Ubah Profil
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      iconLeft={<Trash2 className="h-3.5 w-3.5 text-danger-600" aria-hidden="true" />}
                      onClick={() => setPendingDeletePet(activePet)}
                    >
                      Hapus
                    </Button>
                  </>
                )}
              </div>
            )}
          </div>

          {pets.length > 1 && (
            <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
              {pets.map((pet) => {
                const isSelected = pet.id === activePetId;
                const sMeta = formatPortalPetSourceMeta(resolvePetSource(pet));
                return (
                  <button
                    key={pet.id}
                    type="button"
                    onClick={() => onSelectPetId(pet.id)}
                    className={cn(
                      'inline-flex shrink-0 items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs transition-all',
                      isSelected
                        ? 'border-forest-700 bg-forest-50/80 text-forest-950 ring-1 ring-forest-700/20'
                        : 'border-line bg-white text-ink-soft hover:border-forest-400 hover:text-ink',
                    )}
                  >
                    <PawPrint className="h-3.5 w-3.5 shrink-0 text-forest-700" aria-hidden="true" />
                    <span className="font-semibold text-ink">{pet.name}</span>
                    <span className="text-[10.5px] text-ink-mute">{sMeta.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {passportLoading && !passport ? (
            <div className="grid gap-4 md:grid-cols-2">
              <Skeleton className="h-60 w-full rounded-xl" />
              <Skeleton className="h-60 w-full rounded-xl" />
            </div>
          ) : passport ? (
            <div className="space-y-4">
              {/* Header Ringkasan Profil Anabul & Klinik Terhubung */}
              <div className="flex flex-col gap-4 rounded-xl border border-line bg-paper/45 p-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex min-w-0 items-start gap-3.5">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-line bg-white shadow-2xs">
                    {activePhotoSrc ? (
                      <img
                        src={activePhotoSrc}
                        alt={activePetName}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <PawPrint className="h-6 w-6 text-forest-700/65" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-lg font-medium text-ink">
                        {activePetName}
                      </h3>
                      <Badge tone={activePetSourceMeta.tone}>{activePetSourceMeta.label}</Badge>
                    </div>
                    <p className="text-xs text-ink-soft">
                      {passport.pet.species_label ??
                        passport.pet.species_name ??
                        activePet?.species_name}
                      {passport.pet.breed_name ? ` · ${passport.pet.breed_name}` : ''}
                      {passport.pet.gender ? ` · ${formatPetGenderLabel(passport.pet.gender)}` : ''}
                      {passport.pet.microchip_no
                        ? ` · Microchip: ${passport.pet.microchip_no}`
                        : ''}
                    </p>
                    {passport.pet.temperament_note && (
                      <p className="text-xs text-ink-soft">
                        <strong className="text-ink">Temperamen:</strong>{' '}
                        {passport.pet.temperament_note}
                      </p>
                    )}
                    {linkedClinics.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {linkedClinics.map((clinic) => (
                          <span
                            key={`${clinic.organization_id}-${clinic.pet_id}`}
                            className="inline-flex items-center gap-1 rounded-full border border-forest-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-forest-900"
                          >
                            <Building2 className="h-3 w-3 text-forest-700" aria-hidden="true" />
                            <span>{clinic.organization_name}</span>
                            {activeUserPetId && (
                              <button
                                type="button"
                                aria-label={`Lepas tautan dari ${clinic.organization_name}`}
                                onClick={() => setPendingUnlinkClinic(clinic)}
                                className="ml-0.5 rounded-full p-0.5 text-ink-mute hover:bg-danger-50 hover:text-danger-600"
                              >
                                <Unlink className="h-3 w-3" aria-hidden="true" />
                              </button>
                            )}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                {/* Panel Vaksinasi & Perawatan */}
                <Panel
                  title={`Health Passport · ${passport.pet.name}`}
                  description={
                    passport.passport_code
                      ? `Kode Paspor: ${passport.passport_code}`
                      : 'Riwayat vaksinasi klinik & catatan perawatan mandiri terpadu.'
                  }
                  actions={
                    activeUserPetId ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        iconLeft={<Syringe className="h-3.5 w-3.5" aria-hidden="true" />}
                        onClick={() => setVaccineDrawerOpen(true)}
                      >
                        + Catat Vaksin Mandiri
                      </Button>
                    ) : undefined
                  }
                >
                  {passport.vaccinations.length === 0 ? (
                    <div className="space-y-2 text-sm text-ink-soft">
                      <p>Belum ada catatan vaksinasi atau perawatan rutin.</p>
                      {activeUserPetId && (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          iconLeft={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                          onClick={() => setVaccineDrawerOpen(true)}
                        >
                          Catat Vaksin Mandiri
                        </Button>
                      )}
                    </div>
                  ) : (
                    <div className="max-h-96 space-y-2.5 overflow-y-auto pr-1">
                      {passport.vaccinations.map((v) => {
                        const sourceMeta = getPassportSourceMeta(v.source);
                        const clinicLabel =
                          v.clinic_name ?? v.branch_name ?? v.clinic_or_vet_note ?? null;
                        const bookPhotoHref = resolveApiMediaUrl(v.book_photo_url);

                        return (
                          <div
                            key={v.id}
                            className="space-y-2 rounded-xl border border-line bg-paper/40 p-3 text-xs"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <p className="font-semibold text-ink">{v.vaccine_name}</p>
                                  {v.record_kind && (
                                    <Badge tone="neutral">
                                      {formatRecordKindLabel(v.record_kind)}
                                    </Badge>
                                  )}
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <Badge tone={sourceMeta.tone}>{sourceMeta.label}</Badge>
                                  {clinicLabel && (
                                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-soft">
                                      <Building2 className="h-3 w-3 text-forest-700" aria-hidden="true" />
                                      {clinicLabel}
                                    </span>
                                  )}
                                </div>
                              </div>

                              {sourceMeta.isSelfRecorded && activeUserPetId && (
                                <button
                                  type="button"
                                  aria-label={`Hapus catatan mandiri ${v.vaccine_name}`}
                                  onClick={() => setPendingDeleteVaccine(v)}
                                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-transparent text-ink-mute hover:border-danger-200 hover:bg-danger-50 hover:text-danger-600"
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              )}
                            </div>

                            <p className="text-ink-soft">
                              Tanggal: {formatDateOnlyId(v.administered_at)} · Booster:{' '}
                              {v.next_due_date ? formatDateOnlyId(v.next_due_date) : '—'}
                              {v.batch_number ? ` · Batch: ${v.batch_number}` : ''}
                            </p>

                            {v.notes && (
                              <p className="leading-relaxed text-ink-soft">Catatan: {v.notes}</p>
                            )}

                            <div className="flex flex-wrap items-center gap-2 pt-0.5">
                              {v.next_due_date && (
                                <a
                                  href={buildGoogleCalendarUrl({
                                    title: `Booster ${formatRecordKindLabel(v.record_kind)} ${v.vaccine_name}: ${passport.pet.name}`,
                                    startsAt: v.next_due_date,
                                    allDay: true,
                                    details: `Pengingat jadwal booster ${v.vaccine_name} untuk anabul ${passport.pet.name} (Pawsnora).`,
                                  })}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-md border border-forest-300 bg-white px-2.5 text-[11px] font-medium text-forest-800 hover:bg-forest-50"
                                >
                                  <CalendarPlus className="h-3 w-3" aria-hidden="true" />
                                  <span>+ Google Calendar</span>
                                </a>
                              )}

                              {bookPhotoHref && (
                                <a
                                  href={bookPhotoHref}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-md border border-line bg-white px-2.5 text-[11px] font-medium text-ink-soft hover:bg-paper-deep hover:text-ink"
                                >
                                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                                  <span>Lihat Foto Buku Vaksin</span>
                                </a>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </Panel>

                {/* Panel Alergi & Riwayat Berat Badan */}
                <Panel
                  title="Alergi & Riwayat Berat Badan"
                  actions={
                    activeUserPetId ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        iconLeft={<Scale className="h-3.5 w-3.5" aria-hidden="true" />}
                        onClick={() => setWeightDrawerOpen(true)}
                      >
                        + Catat Berat Mandiri
                      </Button>
                    ) : undefined
                  }
                >
                  <div className="max-h-96 space-y-3 overflow-y-auto pr-1 text-xs">
                    {/* Daftar Alergi Klinis & Catatan Alergi Pribadi */}
                    {(passport.allergies.length > 0 || passport.pet.allergies_note) && (
                      <div className="space-y-2 rounded-xl border border-danger-200/80 bg-danger-50/40 p-3">
                        <p className="flex items-center gap-1.5 font-semibold text-danger-600">
                          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Catatan &amp; Peringatan Alergi</span>
                        </p>
                        {passport.allergies.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {passport.allergies.map((a) => (
                              <Badge key={a.id} tone="danger">
                                Alergi: {a.allergen_name} ({formatEnumLabel(a.severity)})
                                {a.clinic_name ? ` · ${a.clinic_name}` : ''}
                              </Badge>
                            ))}
                          </div>
                        )}
                        {passport.pet.allergies_note && (
                          <p className="leading-relaxed text-ink">
                            <span className="font-semibold">Catatan Mandiri:</span>{' '}
                            {passport.pet.allergies_note}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Riwayat Berat Badan */}
                    {passport.weight_history.length === 0 ? (
                      <p className="text-sm text-ink-soft">Belum ada riwayat penimbangan.</p>
                    ) : (
                      <div className="space-y-2">
                        {passport.weight_history.map((w) => {
                          const sourceMeta = getPassportSourceMeta(w.source);
                          return (
                            <div
                              key={w.id}
                              className="flex items-start justify-between gap-2 rounded-xl border border-line bg-white px-3 py-2.5"
                            >
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-medium text-ink">
                                    {formatDateTime(w.measured_at)}
                                  </span>
                                  <Badge tone={sourceMeta.tone}>{sourceMeta.shortLabel}</Badge>
                                </div>
                                {w.clinic_name && (
                                  <p className="text-[11px] text-ink-soft">
                                    Klinik: {w.clinic_name}
                                  </p>
                                )}
                                {w.note && <p className="text-[11px] text-ink-soft">{w.note}</p>}
                              </div>

                              <div className="flex shrink-0 items-center gap-2">
                                <span className="font-mono text-sm font-semibold text-forest-800">
                                  {Number(w.weight_kg).toFixed(2)} kg
                                </span>
                                {sourceMeta.isSelfRecorded && activeUserPetId && (
                                  <button
                                    type="button"
                                    aria-label="Hapus catatan berat mandiri"
                                    onClick={() => setPendingDeleteWeight(w)}
                                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-transparent text-ink-mute hover:border-danger-200 hover:bg-danger-50 hover:text-danger-600"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </Panel>
              </div>

              <PortalPrescriptionsSection prescriptions={passport.prescriptions ?? []} />
              <PortalVisitSummariesSection encounters={passport.encounters ?? []} />
            </div>
          ) : null}
        </>
      )}

      {/* Self-Log Drawers */}
      {activeUserPetId && (
        <>
          <PortalSelfWeightDrawer
            open={weightDrawerOpen}
            onClose={() => setWeightDrawerOpen(false)}
            userPetId={activeUserPetId}
            petName={activePetName}
          />
          <PortalSelfVaccineDrawer
            open={vaccineDrawerOpen}
            onClose={() => setVaccineDrawerOpen(false)}
            userPetId={activeUserPetId}
            petName={activePetName}
          />
        </>
      )}

      {/* ConfirmDialog Hapus Profil Anabul Pribadi */}
      <ConfirmDialog
        open={Boolean(pendingDeletePet)}
        onCancel={() => setPendingDeletePet(null)}
        onConfirm={() => {
          if (pendingDeletePet?.user_pet_id) {
            deletePetMutation.mutate(pendingDeletePet.user_pet_id, {
              onSuccess: () => {
                setPendingDeletePet(null);
                onSelectPetId('');
              },
            });
          }
        }}
        loading={deletePetMutation.isPending}
        tone="danger"
        title="Hapus profil pribadi anabul?"
        description={
          pendingDeletePet
            ? `Profil pribadi "${pendingDeletePet.name}" beserta catatan berat dan vaksin mandirinya akan dihapus permanen. Rekam medis resmi milik klinik tetap tersimpan aman.`
            : null
        }
        confirmLabel="Ya, hapus profil"
      />

      {/* ConfirmDialog Hapus Berat Mandiri */}
      <ConfirmDialog
        open={Boolean(pendingDeleteWeight)}
        onCancel={() => setPendingDeleteWeight(null)}
        onConfirm={() => {
          if (pendingDeleteWeight && activeUserPetId) {
            deleteWeightMutation.mutate(
              { userPetId: activeUserPetId, logId: pendingDeleteWeight.id },
              { onSuccess: () => setPendingDeleteWeight(null) },
            );
          }
        }}
        loading={deleteWeightMutation.isPending}
        tone="danger"
        title="Hapus catatan berat mandiri?"
        description={
          pendingDeleteWeight
            ? `Catatan berat ${Number(pendingDeleteWeight.weight_kg).toFixed(2)} kg pada ${formatDateTime(pendingDeleteWeight.measured_at)} akan dihapus dari buku kesehatan pribadi.`
            : null
        }
        confirmLabel="Ya, hapus catatan"
      />

      {/* ConfirmDialog Hapus Vaksin Mandiri */}
      <ConfirmDialog
        open={Boolean(pendingDeleteVaccine)}
        onCancel={() => setPendingDeleteVaccine(null)}
        onConfirm={() => {
          if (pendingDeleteVaccine && activeUserPetId) {
            deleteVaccineMutation.mutate(
              { userPetId: activeUserPetId, logId: pendingDeleteVaccine.id },
              { onSuccess: () => setPendingDeleteVaccine(null) },
            );
          }
        }}
        loading={deleteVaccineMutation.isPending}
        tone="danger"
        title="Hapus catatan vaksin mandiri?"
        description={
          pendingDeleteVaccine
            ? `Catatan mandiri "${pendingDeleteVaccine.vaccine_name}" akan dihapus dari Health Passport pribadi Anda.`
            : null
        }
        confirmLabel="Ya, hapus catatan"
      />

      {/* ConfirmDialog Lepas Tautan Klinik */}
      <ConfirmDialog
        open={Boolean(pendingUnlinkClinic)}
        onCancel={() => setPendingUnlinkClinic(null)}
        onConfirm={() => {
          if (pendingUnlinkClinic && activeUserPetId) {
            unlinkClinicMutation.mutate(
              { userPetId: activeUserPetId, clinicPetId: pendingUnlinkClinic.pet_id },
              { onSuccess: () => setPendingUnlinkClinic(null) },
            );
          }
        }}
        loading={unlinkClinicMutation.isPending}
        tone="danger"
        title="Lepas tautan profil klinik?"
        description={
          pendingUnlinkClinic
            ? `Profil pribadi "${activePetName}" tidak lagi digabungkan dengan catatan pasien di ${pendingUnlinkClinic.organization_name}. Data di klinik tidak akan dihapus.`
            : null
        }
        confirmLabel="Ya, lepas tautan"
      />
    </div>
  );
}
