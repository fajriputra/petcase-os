'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarPlus, FileCheck2, HeartHandshake, Link2 } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { CalendarSyncPanel } from '@/components/shared/calendar-sync-panel';
import { Button } from '@/components/ui/button';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { Input, Select } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import { usePortalRealtime } from '@/hooks/use-portal-realtime';
import { apiRequest, describeApiError, hasBrowserSessionHint } from '@/lib/api-client';
import { buildGoogleCalendarUrl } from '@/lib/calendar-links';
import { cn } from '@/lib/cn';
import { formatDateTime, formatEnumLabel } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import { PortalChatTab } from './portal-chat-tab';
import { PortalLiveTab } from './portal-live-tab';
import { PortalMembershipCardsSection } from './portal-membership-cards-section';
import { PortalOrdersBookingsTab } from './portal-orders-bookings-tab';
import { PortalPrescriptionsSection } from './portal-prescriptions-section';
import { PortalVisitSummariesSection } from './portal-visit-summaries-section';
import { PORTAL_TABS, type PortalTabId } from './portal.constants';
import type {
  PortalDashboardPayload,
  PortalHealthPassportResponse,
  PortalMembershipCardItem,
  PortalPetSummaryItem,
} from './portal.types';

export function PortalAuthenticatedDashboard() {
  const qc = useQueryClient();
  const [hasSession, setHasSession] = useState(false);
  const [tab, setTab] = useState<PortalTabId>('overview');
  const [phoneInput, setPhoneInput] = useState('');
  const [selectedPetId, setSelectedPetId] = useState<string>('');

  useEffect(() => {
    setHasSession(hasBrowserSessionHint());
  }, []);

  const dashQuery = useQuery({
    queryKey: ['portal', 'me', 'dashboard'],
    enabled: hasSession,
    retry: false,
    queryFn: async () => (await apiRequest<PortalDashboardPayload>('/portal/me/dashboard')).data,
  });

  const isAuthenticated = hasSession && !dashQuery.isError && Boolean(dashQuery.data);
  usePortalRealtime(isAuthenticated);

  const petsQuery = useQuery({
    queryKey: ['portal', 'me', 'pets'],
    enabled: isAuthenticated && (tab === 'passport' || tab === 'overview'),
    queryFn: async () => (await apiRequest<PortalPetSummaryItem[]>('/portal/me/pets')).data,
  });

  const membershipCardsQuery = useQuery({
    queryKey: ['portal', 'me', 'membership-cards'],
    enabled: isAuthenticated && tab === 'overview',
    queryFn: async () =>
      (await apiRequest<PortalMembershipCardItem[]>('/portal/me/membership-cards')).data,
  });

  const activePetId = selectedPetId || petsQuery.data?.[0]?.id || '';

  const passportQuery = useQuery({
    queryKey: ['portal', 'me', 'passport', activePetId],
    enabled: isAuthenticated && tab === 'passport' && Boolean(activePetId),
    queryFn: async () =>
      (
        await apiRequest<PortalHealthPassportResponse>(
          `/portal/me/pets/${activePetId}/health-passport`,
        )
      ).data,
  });

  const linkPhoneMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ newly_linked_count: number }>('/portal/me/link-phone', {
        method: 'POST',
        body: { phone: phoneInput.trim() },
      }),
    onSuccess: (res) => {
      toast.success(`Nomor ditautkan! ${res.data.newly_linked_count} data klinik baru terhubung.`);
      setPhoneInput('');
      void qc.invalidateQueries({ queryKey: ['portal', 'me'] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal menautkan nomor telepon.')),
  });

  if (hasSession && dashQuery.isLoading) return <Skeleton className="h-36 w-full" />;

  if (!isAuthenticated) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-forest-700/20 bg-forest-50/55 p-6">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-forest-700 text-white">
            <HeartHandshake className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-base font-semibold text-ink">
              Masuk ke Akun Pemilik Hewan (Portal Anabul Penuh)
            </p>
            <p className="mt-0.5 text-sm text-ink-soft">
              Akses Buku Vaksin Digital, progres grooming live, foto harian pet hotel, dan chat dua
              arah / Tele-Triage dokter hewan gratis 100%.
            </p>
          </div>
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap">
          <Link
            href="/auth/login"
            className="touch-press inline-flex h-10 items-center justify-center whitespace-nowrap rounded-lg border border-line-strong bg-white px-4 text-sm font-medium text-ink hover:bg-paper-deep"
          >
            Masuk Akun
          </Link>
          <Link
            href="/auth/register?type=pet_parent"
            className="touch-press inline-flex h-10 items-center justify-center whitespace-nowrap rounded-lg bg-forest-700 px-4 text-sm font-medium text-white hover:bg-forest-800"
          >
            Daftar Akun Gratis
          </Link>
        </div>
      </div>
    );
  }

  const dash = dashQuery.data!;

  return (
    <section className="space-y-5 overflow-hidden rounded-2xl border border-forest-700/20 bg-white p-4 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <div className="min-w-0">
          <p className="font-mono text-xs uppercase tracking-[0.1em] text-forest-700">
            Portal Anabul Terautentikasi
          </p>
          <h2 className="mt-1 break-words font-display text-xl text-ink sm:text-2xl">
            Halo, {dash.profile.full_name}
          </h2>
          <p className="break-all text-xs text-ink-soft">
            {dash.profile.email} {dash.profile.phone ? `· ${dash.profile.phone}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge tone="forest">{dash.summary.pets_count} Anabul</Badge>
          <Badge tone="ok">{dash.summary.linked_clinics_count} Klinik Terhubung</Badge>
          <Badge tone="warn">{dash.summary.unread_chat_count} Chat Belum Dibaca</Badge>
        </div>
      </div>

      {/* Tab Navigasi Portal */}
      <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
        {PORTAL_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cn(
              'shrink-0 whitespace-nowrap rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors',
              tab === t.id
                ? 'border-forest-700 bg-forest-700 text-white'
                : 'border-line bg-paper/45 text-ink-soft hover:text-ink',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="space-y-4">
          <PortalMembershipCardsSection cards={membershipCardsQuery.data ?? []} />
          <div className="grid gap-4 md:grid-cols-2">
            <Panel
              title="Tautkan Nomor HP ke Klinik / Petshop"
              description="Masukkan nomor WhatsApp yang terdaftar di klinik untuk menarik data anabul & buku vaksin."
            >
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder="Contoh: 081234567890"
                />
                <Button
                  type="button"
                  loading={linkPhoneMutation.isPending}
                  disabled={!phoneInput.trim()}
                  iconLeft={<Link2 className="h-4 w-4" />}
                  onClick={() => linkPhoneMutation.mutate()}
                >
                  Tautkan
                </Button>
              </div>
            </Panel>
            <Panel title="Anabul Terdaftar">
              {(petsQuery.data ?? []).length === 0 ? (
                <p className="text-sm text-ink-soft">
                  Belum ada anabul tertaut. Gunakan formulir tautkan nomor HP di samping.
                </p>
              ) : (
                <div className="space-y-2">
                  {(petsQuery.data ?? []).map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-lg border border-line bg-paper/40 px-3 py-2 text-sm"
                    >
                      <div>
                        <p className="font-semibold text-ink">{p.name}</p>
                        <p className="text-xs text-ink-soft">
                          {p.species_name} · {p.organization_name}
                        </p>
                      </div>
                      <Badge tone="forest">{p.vaccinations_count} Vaksin</Badge>
                    </div>
                  ))}
                </div>
              )}
            </Panel>
          </div>
          <CalendarSyncPanel audience="pet_parent" returnPath="/portal" />
        </div>
      )}

      {tab === 'passport' && (
        <div className="space-y-4">
          {(petsQuery.data ?? []).length === 0 ? (
            <EmptyState
              icon={<FileCheck2 className="h-5 w-5" aria-hidden="true" />}
              title="Buku Vaksin Digital belum terisi"
              description="Tautkan nomor telepon Anda dengan klinik hewan agar kartu vaksinasi anabul muncul otomatis."
            />
          ) : (
            <>
              <div className="max-w-xs">
                <Select
                  value={activePetId}
                  placeholder="Pilih anabul…"
                  options={(petsQuery.data ?? []).map((p) => ({ value: p.id, label: p.name }))}
                  onChange={(e) => setSelectedPetId(e.target.value)}
                />
              </div>
              {passportQuery.data && (
                <div className="space-y-4">
                  <div className="grid gap-4 md:grid-cols-2">
                    <Panel
                      title={`Health Passport · ${passportQuery.data.pet.name}`}
                      description={`Kode Paspor: ${passportQuery.data.passport_code}`}
                    >
                      {passportQuery.data.vaccinations.length === 0 ? (
                        <p className="text-sm text-ink-soft">Belum ada catatan vaksinasi.</p>
                      ) : (
                        <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                          {passportQuery.data.vaccinations.map((v) => (
                            <div
                              key={v.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-paper/40 p-3 text-xs"
                            >
                              <div>
                                <p className="font-semibold text-ink">{v.vaccine_name}</p>
                                <p className="text-ink-soft">
                                  Tanggal: {formatDateTime(v.administered_at)} · Booster:{' '}
                                  {v.next_due_date ?? '—'}
                                </p>
                              </div>
                              {v.next_due_date && (
                                <a
                                  href={buildGoogleCalendarUrl({
                                    title: `Booster Vaksin ${v.vaccine_name}: ${passportQuery.data.pet.name}`,
                                    startsAt: v.next_due_date,
                                    allDay: true,
                                    details: `Pengingat jadwal booster vaksin ${v.vaccine_name} untuk anabul ${passportQuery.data.pet.name} (Pawsnora).`,
                                  })}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-md border border-forest-300 bg-white px-2.5 text-[11px] font-medium text-forest-800 hover:bg-forest-50"
                                >
                                  <CalendarPlus className="h-3 w-3" aria-hidden="true" />
                                  <span>+ Google Calendar</span>
                                </a>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </Panel>
                    <Panel title="Alergi & Riwayat Berat Badan">
                      <div className="max-h-72 space-y-2 overflow-y-auto pr-1 text-xs">
                        {passportQuery.data.allergies.map((a) => (
                          <Badge key={a.id} tone="danger">
                            Alergi: {a.allergen_name} ({formatEnumLabel(a.severity)})
                          </Badge>
                        ))}
                        {passportQuery.data.weight_history.map((w) => (
                          <div
                            key={w.id}
                            className="flex justify-between rounded-lg border border-line px-3 py-2"
                          >
                            <span>{formatDateTime(w.measured_at)}</span>
                            <span className="font-mono font-semibold">{w.weight_kg} kg</span>
                          </div>
                        ))}
                      </div>
                    </Panel>
                  </div>
                  <PortalPrescriptionsSection
                    prescriptions={passportQuery.data.prescriptions ?? []}
                  />
                  <PortalVisitSummariesSection encounters={passportQuery.data.encounters ?? []} />
                </div>
              )}
            </>
          )}
        </div>
      )}

      {tab === 'orders' && <PortalOrdersBookingsTab enabled={isAuthenticated} />}
      {tab === 'live' && <PortalLiveTab enabled={isAuthenticated} />}
      {tab === 'chat' && <PortalChatTab enabled={isAuthenticated} />}
    </section>
  );
}
