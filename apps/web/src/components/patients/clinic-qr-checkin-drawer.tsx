'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Building2,
  Camera,
  CheckCircle2,
  ClipboardList,
  PawPrint,
  QrCode,
  RotateCcw,
  ScanLine,
  ShieldCheck,
  Syringe,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { OrgServiceItem } from '@/components/scheduling/scheduling.types';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Alert } from '@/components/ui/feedback';
import { Field, Select, Textarea } from '@/components/ui/field';
import { CONTROL_BASE, CONTROL_ERR, CONTROL_OK } from '@/components/ui/field.constants';
import { Badge } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatDateTime, formatEnumLabel } from '@/lib/format';
import { resolveApiMediaUrl } from '@/lib/media-url';
import type {
  ClinicQrRegisterPayload,
  ClinicQrRegisterResult,
  ClinicQrResolveResult,
  ClinicQrResolvedPet,
} from '@/lib/portal-pets.types';
import {
  extractCheckinQrCode,
  formatDateOnlyId,
  formatPetGenderLabel,
  formatRecordKindLabel,
} from '@/lib/portal-pets.utils';
import { toast } from '@/stores/toast.store';
import {
  ClinicQrCameraScanner,
  isCameraQrScanSupported,
} from './clinic-qr-camera-scanner';

export interface ClinicQrCheckinDrawerProps {
  open: boolean;
  onClose: () => void;
  orgId: string;
  branchId: string | undefined;
  /** Centang otomatis opsi langsung masuk antrean hari ini (mis. dari halaman Antrean). */
  defaultCreateQueue?: boolean;
  onRegistered?: (result: ClinicQrRegisterResult) => void;
}

export function ClinicQrCheckinDrawer({
  open,
  onClose,
  orgId,
  branchId,
  defaultCreateQueue = false,
  onRegistered,
}: ClinicQrCheckinDrawerProps) {
  const qc = useQueryClient();
  const codeInputRef = useRef<HTMLInputElement | null>(null);
  const lastAutoResolvedRef = useRef<string>('');

  const [rawCodeInput, setRawCodeInput] = useState('');
  const [resolved, setResolved] = useState<ClinicQrResolveResult | null>(null);
  const [selectedUserPetIds, setSelectedUserPetIds] = useState<string[]>([]);
  const [createQueueTicket, setCreateQueueTicket] = useState(defaultCreateQueue);
  const [serviceId, setServiceId] = useState('');
  const [queueNotes, setQueueNotes] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraSupported, setCameraSupported] = useState(false);
  const [resolveError, setResolveError] = useState<string | null>(null);

  useEffect(() => {
    setCameraSupported(isCameraQrScanSupported());
  }, []);

  useEffect(() => {
    if (!open) return;
    setRawCodeInput('');
    setResolved(null);
    setSelectedUserPetIds([]);
    setCreateQueueTicket(defaultCreateQueue);
    setServiceId('');
    setQueueNotes('');
    setCameraOpen(false);
    setResolveError(null);
    lastAutoResolvedRef.current = '';
    window.setTimeout(() => {
      codeInputRef.current?.focus();
    }, 80);
  }, [open, defaultCreateQueue]);

  const servicesQuery = useQuery<OrgServiceItem[]>({
    queryKey: ['catalogs', orgId, 'services-for-qr-checkin'],
    enabled: open && Boolean(orgId),
    staleTime: 5 * 60_000,
    queryFn: async () =>
      (await apiRequest<OrgServiceItem[]>('/catalogs/services', { organizationId: orgId })).data,
  });

  const serviceOptions = useMemo(() => {
    const activeServices = (servicesQuery.data ?? []).filter((s) => s.is_active);
    return [
      { value: '', label: 'Layanan Umum / Walk-In' },
      ...activeServices.map((svc) => ({
        value: svc.id,
        label: svc.name,
      })),
    ];
  }, [servicesQuery.data]);

  const resolveMutation = useMutation({
    mutationFn: async (tokenCode: string) =>
      (
        await apiRequest<ClinicQrResolveResult>('/patients/checkin-qr/resolve', {
          method: 'POST',
          organizationId: orgId,
          branchId,
          body: { token_code: tokenCode },
        })
      ).data,
    onSuccess: (data) => {
      setResolveError(null);
      setResolved(data);
      setCameraOpen(false);
      setSelectedUserPetIds(data.pets.map((p) => p.user_pet_id));
      toast.success(`QR ${data.token_code} terverifikasi untuk ${data.owner.full_name}.`);
    },
    onError: (err) => {
      const msg = describeApiError(
        err,
        'Kode QR tidak valid atau sudah kedaluwarsa. Minta pemilik membuat ulang kode QR.',
      );
      setResolveError(msg);
      toast.error(msg);
    },
  });

  const registerMutation = useMutation({
    mutationFn: async (payload: ClinicQrRegisterPayload) =>
      (
        await apiRequest<ClinicQrRegisterResult>('/patients/checkin-qr/register', {
          method: 'POST',
          organizationId: orgId,
          branchId,
          body: payload,
        })
      ).data,
    onSuccess: (data) => {
      const petCount = data.pets?.length ?? 0;
      const ticketNote = data.queue_ticket?.ticket_number
        ? ` & masuk antrean ${data.queue_ticket.ticket_number}`
        : '';
      toast.success(
        `Check-in berhasil! Pelanggan ${data.customer_code} (${petCount} anabul)${ticketNote}.`,
      );
      void qc.invalidateQueries({ queryKey: ['customers', orgId] });
      void qc.invalidateQueries({ queryKey: ['pets', orgId] });
      void qc.invalidateQueries({ queryKey: ['queues', orgId] });
      if (branchId) {
        void qc.invalidateQueries({ queryKey: ['queues', orgId, branchId] });
      }
      onRegistered?.(data);
      onClose();
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal mendaftarkan pasien dari kode QR.'));
    },
  });

  const resolveMutateRef = useRef(resolveMutation.mutate);
  resolveMutateRef.current = resolveMutation.mutate;

  const triggerResolve = useCallback(
    (inputText: string) => {
      if (!branchId) {
        setResolveError('Pilih cabang aktif terlebih dahulu sebelum memindai QR.');
        return;
      }
      const extracted = extractCheckinQrCode(inputText);
      if (!extracted) {
        setResolveError('Format kode tidak dikenali. Pastikan kode berawalan PCO-CHK-…');
        return;
      }
      setResolveError(null);
      setRawCodeInput(extracted);
      lastAutoResolvedRef.current = extracted;
      resolveMutateRef.current(extracted);
    },
    [branchId],
  );

  function handleCodeInputChange(nextRaw: string) {
    setRawCodeInput(nextRaw);
    if (resolveError) setResolveError(null);

    // Auto-resolve mulus untuk paste URL/payload atau pemindaian USB QR Scanner
    const extracted = extractCheckinQrCode(nextRaw);
    if (
      extracted &&
      extracted.length >= 12 &&
      extracted !== lastAutoResolvedRef.current &&
      !resolveMutation.isPending &&
      Boolean(branchId) &&
      (nextRaw.includes('://') || nextRaw.includes('{') || nextRaw.trim().length >= 14)
    ) {
      lastAutoResolvedRef.current = extracted;
      resolveMutation.mutate(extracted);
    }
  }

  function togglePetSelection(userPetId: string) {
    setSelectedUserPetIds((prev) =>
      prev.includes(userPetId) ? prev.filter((id) => id !== userPetId) : [...prev, userPetId],
    );
  }

  function handleResetScan() {
    setResolved(null);
    setRawCodeInput('');
    setSelectedUserPetIds([]);
    setResolveError(null);
    lastAutoResolvedRef.current = '';
    window.setTimeout(() => {
      codeInputRef.current?.focus();
    }, 50);
  }

  function handleSubmitRegister() {
    if (!resolved || !branchId || registerMutation.isPending) return;
    if (resolved.pets.length > 0 && selectedUserPetIds.length === 0) {
      toast.error('Pilih minimal satu anabul untuk didaftarkan atau di-check-in.');
      return;
    }

    registerMutation.mutate({
      token_code: resolved.token_code,
      selected_user_pet_ids: selectedUserPetIds,
      create_queue_ticket: createQueueTicket,
      service_id: createQueueTicket && serviceId ? serviceId : null,
      queue_notes: createQueueTicket && queueNotes.trim() ? queueNotes.trim() : null,
    });
  }

  const isBusy = resolveMutation.isPending || registerMutation.isPending;

  return (
    <Drawer
      open={open}
      onClose={() => !isBusy && onClose()}
      size="md"
      title="Pindai QR Pawrent"
      description="Pindai atau masukkan kode QR Check-In 10 menit dari pemilik hewan untuk pendaftaran instan & antrean cabang."
      footer={
        <>
          {resolved ? (
            <Button
              type="button"
              variant="secondary"
              disabled={isBusy}
              iconLeft={<RotateCcw className="h-4 w-4" aria-hidden="true" />}
              onClick={handleResetScan}
            >
              Scan Kode Lain
            </Button>
          ) : (
            <Button type="button" variant="secondary" disabled={isBusy} onClick={onClose}>
              Batal
            </Button>
          )}
          <Button
            type="button"
            variant="primary"
            disabled={!resolved || !branchId || (resolved.pets.length > 0 && selectedUserPetIds.length === 0)}
            loading={registerMutation.isPending}
            loadingText="Mendaftarkan…"
            iconLeft={<CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
            onClick={handleSubmitRegister}
          >
            Daftarkan &amp; Check-In
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {!branchId && (
          <Alert tone="warn">
            Pilih cabang aktif pada bilah atas terlebih dahulu agar data check-in dan antrean
            tercatat pada cabang yang tepat.
          </Alert>
        )}

        {/* Area Input Scanner USB / Manual / Kamera */}
        <section className="space-y-3 rounded-2xl border border-line bg-paper/45 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-forest-800">
              <ScanLine className="h-4 w-4" aria-hidden="true" />
              <span>Input Scanner USB / Kode QR</span>
            </span>
            {cameraSupported && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={!branchId || isBusy}
                iconLeft={<Camera className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={() => setCameraOpen((v) => !v)}
              >
                {cameraOpen ? 'Tutup Kamera' : 'Pindai Kamera'}
              </Button>
            )}
          </div>

          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              triggerResolve(rawCodeInput);
            }}
            className="flex flex-col gap-2 sm:flex-row"
          >
            <input
              ref={codeInputRef}
              type="text"
              value={rawCodeInput}
              disabled={!branchId || registerMutation.isPending}
              aria-invalid={resolveError ? true : undefined}
              onChange={(e) => handleCodeInputChange(e.target.value)}
              placeholder="Scan QR USB atau ketik PCO-CHK-…"
              className={cn(
                CONTROL_BASE,
                resolveError ? CONTROL_ERR : CONTROL_OK,
                'font-mono uppercase tracking-wider placeholder:normal-case placeholder:tracking-normal',
              )}
              aria-label="Kode QR Check-In Pawrent"
            />
            <Button
              type="submit"
              variant="secondary"
              loading={resolveMutation.isPending}
              disabled={!branchId || !rawCodeInput.trim() || registerMutation.isPending}
              iconLeft={<QrCode className="h-4 w-4" aria-hidden="true" />}
              className="shrink-0"
            >
              Cek Kode QR
            </Button>
          </form>

          <p className="text-[11px] leading-relaxed text-ink-soft">
            Kompatibel langsung dengan USB Barcode/QR Scanner (fokus otomatis di kolom atas —
            scanner akan menekan Enter dan membaca data pemilik secara instan).
          </p>

          {resolveError && <Alert tone="danger">{resolveError}</Alert>}

          <ClinicQrCameraScanner
            active={cameraOpen}
            onDetected={(code) => {
              setCameraOpen(false);
              triggerResolve(code);
            }}
            onClose={() => setCameraOpen(false)}
          />
        </section>

        {/* Hasil Resolve: Profil Pemilik + Daftar Anabul + Ringkasan Opt-In UU PDP */}
        {resolved && (
          <div className="space-y-4">
            {/* Kartu Pemilik Hewan */}
            <section className="rounded-2xl border border-forest-200 bg-forest-50/45 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-forest-700 text-white">
                    {resolved.existing_customer ? (
                      <UserCheck className="h-5 w-5" aria-hidden="true" />
                    ) : (
                      <UserPlus className="h-5 w-5" aria-hidden="true" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink">{resolved.owner.full_name}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-ink-soft">
                      {resolved.owner.phone && <span className="font-mono">{resolved.owner.phone}</span>}
                      {resolved.owner.phone_verified && (
                        <Badge tone="ok">HP Terverifikasi</Badge>
                      )}
                      {resolved.owner.email && <span className="break-all">{resolved.owner.email}</span>}
                      {resolved.owner.email_verified && (
                        <Badge tone="ok">Email Terverifikasi</Badge>
                      )}
                    </div>
                  </div>
                </div>

                {resolved.existing_customer ? (
                  <Badge tone="ok">
                    Pelanggan Terdaftar · {resolved.existing_customer.code}
                  </Badge>
                ) : (
                  <Badge tone="forest">Pelanggan Baru</Badge>
                )}
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-forest-200/70 pt-2.5 text-[11px] text-ink-soft">
                <span>
                  Kode: <strong className="font-mono text-ink">{resolved.token_code}</strong>
                </span>
                <span>Berlaku hingga {formatDateTime(resolved.expires_at)}</span>
              </div>
            </section>

            {/* Kartu Anabul yang Bisa Dipilih */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-ink">
                  Pilih Anabul untuk Check-In ({selectedUserPetIds.length}/{resolved.pets.length})
                </h3>
                {resolved.share_cross_clinic_summary && (
                  <Badge tone="forest">
                    <ShieldCheck className="mr-1 h-3 w-3" aria-hidden="true" />
                    Berbagi Ringkasan Opt-In Aktif
                  </Badge>
                )}
              </div>

              {resolved.pets.length === 0 ? (
                <div className="rounded-xl border border-dashed border-line bg-paper/45 p-4 text-center text-xs text-ink-soft">
                  Pemilik belum menambahkan profil anabul pribadi. Klik{' '}
                  <strong>Daftarkan &amp; Check-In</strong> untuk mendaftarkan profil pelanggan
                  saja terlebih dahulu.
                </div>
              ) : (
                <div className="space-y-3">
                  {resolved.pets.map((pet) => (
                    <ResolvedPetCheckinCard
                      key={pet.user_pet_id}
                      pet={pet}
                      selected={selectedUserPetIds.includes(pet.user_pet_id)}
                      shareCrossClinicSummary={resolved.share_cross_clinic_summary}
                      onToggle={() => togglePetSelection(pet.user_pet_id)}
                    />
                  ))}
                </div>
              )}
            </section>

            {/* Opsi Langsung Masuk Antrean Cabang Hari Ini */}
            <section className="space-y-3 rounded-2xl border border-line bg-paper/40 p-4">
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={createQueueTicket}
                  onChange={(e) => setCreateQueueTicket(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded accent-forest-700"
                />
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-ink">
                    <ClipboardList className="h-4 w-4 text-forest-700" aria-hidden="true" />
                    <span>Langsung masukkan ke Antrean Cabang hari ini</span>
                  </p>
                  <p className="mt-0.5 text-xs text-ink-soft">
                    Otomatis menerbitkan nomor tiket antrean walk-in di cabang aktif setelah
                    pendaftaran selesai.
                  </p>
                </div>
              </label>

              {createQueueTicket && (
                <div className="space-y-3 border-t border-line pt-3">
                  <Field label="Pilih layanan antrean (opsional)" htmlFor="qr-checkin-service">
                    <Select
                      id="qr-checkin-service"
                      value={serviceId}
                      options={serviceOptions}
                      onChange={(e) => setServiceId(e.target.value)}
                    />
                  </Field>

                  <Field label="Catatan antrean / keluhan awal (opsional)" htmlFor="qr-checkin-notes">
                    <Textarea
                      id="qr-checkin-notes"
                      rows={2}
                      maxLength={250}
                      placeholder="Contoh: Vaksin tahunan / muntah ringan sejak pagi"
                      value={queueNotes}
                      onChange={(e) => setQueueNotes(e.target.value)}
                    />
                  </Field>
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </Drawer>
  );
}

function ResolvedPetCheckinCard({
  pet,
  selected,
  shareCrossClinicSummary,
  onToggle,
}: {
  pet: ClinicQrResolvedPet;
  selected: boolean;
  shareCrossClinicSummary: boolean;
  onToggle: () => void;
}) {
  const isAlreadyRegistered = Boolean(pet.already_registered || pet.existing_clinic_pet_id);
  const photoSrc = resolveApiMediaUrl(pet.photo_url);
  const crossAllergies = pet.cross_clinic_summary?.allergies ?? [];
  const crossVaccines = pet.cross_clinic_summary?.vaccinations ?? [];

  return (
    <div
      className={cn(
        'space-y-3 rounded-2xl border p-3.5 transition-all',
        selected
          ? 'border-forest-700 bg-white ring-2 ring-forest-700/15'
          : 'border-line bg-paper/30 opacity-80',
      )}
    >
      <label className="flex cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          checked={selected}
          onChange={onToggle}
          className="mt-1 h-4 w-4 shrink-0 rounded accent-forest-700"
        />

        <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line bg-paper">
          {photoSrc ? (
            <img src={photoSrc} alt={pet.name} className="h-full w-full object-cover" />
          ) : (
            <PawPrint className="h-5 w-5 text-forest-700/65" aria-hidden="true" />
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <p className="text-sm font-semibold text-ink">{pet.name}</p>
            <Badge tone={isAlreadyRegistered ? 'ok' : 'warn'}>
              {isAlreadyRegistered ? 'Sudah Terdaftar' : 'Pasien Baru'}
            </Badge>
          </div>
          <p className="text-xs text-ink-soft">
            {pet.species_label}
            {pet.breed_name ? ` · ${pet.breed_name}` : ''}
            {pet.gender ? ` · ${formatPetGenderLabel(pet.gender)}` : ''}
            {pet.latest_weight_kg ? ` · ${Number(pet.latest_weight_kg).toFixed(2)} kg` : ''}
          </p>
          {pet.microchip_no && (
            <p className="font-mono text-[11px] text-ink-mute">Microchip: {pet.microchip_no}</p>
          )}
        </div>
      </label>

      {/* Catatan Alergi & Temperamen dari Profil Pribadi */}
      {(pet.allergies_note || pet.temperament_note) && (
        <div className="space-y-1.5 pl-7 text-xs">
          {pet.allergies_note && (
            <div className="flex items-start gap-1.5 rounded-lg border border-danger-200 bg-danger-50/70 px-2.5 py-1.5 text-danger-600">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                <strong>Catatan Alergi Pemilik:</strong> {pet.allergies_note}
              </span>
            </div>
          )}
          {pet.temperament_note && (
            <p className="rounded-lg border border-line bg-paper/60 px-2.5 py-1.5 text-ink-soft">
              <strong className="text-ink">Temperamen:</strong> {pet.temperament_note}
            </p>
          )}
        </div>
      )}

      {/* Catatan Vaksin Mandiri dari Profil Pribadi */}
      {pet.self_vaccines && pet.self_vaccines.length > 0 && (
        <div className="space-y-1.5 pl-7">
          <p className="flex items-center gap-1 text-[11px] font-semibold text-amber-800">
            <Syringe className="h-3 w-3" aria-hidden="true" />
            <span>Catatan Vaksin / Perawatan Mandiri Pemilik</span>
          </p>
          <div className="space-y-1">
            {pet.self_vaccines.slice(0, 4).map((v, idx) => (
              <div
                key={v.id ?? `${v.vaccine_name}-${idx}`}
                className="flex flex-wrap items-center justify-between gap-1.5 rounded-lg border border-amber-200/80 bg-amber-50/60 px-2.5 py-1.5 text-[11px]"
              >
                <span className="font-medium text-ink">
                  {v.vaccine_name}
                  {v.record_kind ? ` (${formatRecordKindLabel(v.record_kind)})` : ''}
                </span>
                <span className="text-ink-soft">
                  {formatDateOnlyId(v.administered_at)}
                  {v.clinic_or_vet_note ? ` · ${v.clinic_or_vet_note}` : ''}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Panel Read-Only Opt-In Lintas Klinik (UU PDP) */}
      {shareCrossClinicSummary && (
        <div className="ml-7 space-y-2 rounded-xl border border-forest-300 bg-forest-50/70 p-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <p className="flex items-center gap-1.5 font-semibold text-forest-950">
              <ShieldCheck className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
              <span>Ringkasan Alergi &amp; Vaksin Lintas Klinik (Opt-In Pemilik)</span>
            </p>
            <Badge tone="forest">Hanya Baca</Badge>
          </div>

          {crossAllergies.length === 0 && crossVaccines.length === 0 ? (
            <p className="text-[11px] text-ink-soft">
              Belum ada catatan alergi atau vaksinasi terverifikasi dari klinik lain untuk anabul
              ini.
            </p>
          ) : (
            <div className="space-y-2">
              {crossAllergies.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {crossAllergies.map((a, idx) => (
                    <Badge key={`${a.allergen_name}-${idx}`} tone="danger">
                      Alergi: {a.allergen_name}
                      {a.severity ? ` (${formatEnumLabel(a.severity)})` : ''}
                      {a.clinic_name ? ` · ${a.clinic_name}` : ''}
                    </Badge>
                  ))}
                </div>
              )}

              {crossVaccines.length > 0 && (
                <div className="space-y-1">
                  {crossVaccines.slice(0, 5).map((v, idx) => (
                    <div
                      key={`${v.vaccine_name}-${v.administered_at}-${idx}`}
                      className="flex flex-wrap items-center justify-between gap-1.5 rounded-lg border border-forest-200 bg-white px-2.5 py-1.5 text-[11px]"
                    >
                      <span className="font-semibold text-ink">{v.vaccine_name}</span>
                      <span className="inline-flex items-center gap-1 text-ink-soft">
                        {formatDateOnlyId(v.administered_at)}
                        {v.clinic_name && (
                          <>
                            <span>·</span>
                            <Building2 className="h-3 w-3 text-forest-700" aria-hidden="true" />
                            <span>{v.clinic_name}</span>
                          </>
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <p className="text-[10.5px] leading-relaxed text-forest-800/90">
            Sesuai UU PDP, hanya ringkasan alergi &amp; vaksinasi ini yang dibagikan atas
            persetujuan pemilik. Catatan SOAP, diagnosis, resep, dan tagihan klinik lain tidak
            ditampilkan.
          </p>
        </div>
      )}
    </div>
  );
}
