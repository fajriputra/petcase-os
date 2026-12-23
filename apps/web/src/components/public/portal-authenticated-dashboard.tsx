'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Camera,
  FileCheck2,
  HeartHandshake,
  ImagePlus,
  Link2,
  MessageSquare,
  Scissors,
  Send,
} from 'lucide-react';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { Input, Select } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import { usePortalRealtime } from '@/hooks/use-portal-realtime';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatDateTime, formatEnumLabel } from '@/lib/format';
import { readFileAsDataUrl, resolveApiMediaUrl } from '@/lib/media-url';
import { toast } from '@/stores/toast.store';
import { PORTAL_TABS, type PortalTabId } from './portal.constants';
import type { PortalHealthPassportResponse, PortalMembershipCardItem } from './portal.types';
import { PortalMembershipCardsSection } from './portal-membership-cards-section';
import { PortalOrdersBookingsTab } from './portal-orders-bookings-tab';
import { PortalPrescriptionsSection } from './portal-prescriptions-section';
import { PortalVisitSummariesSection } from './portal-visit-summaries-section';
import type { PublicDirectoryBranch } from './public.types';

export function PortalAuthenticatedDashboard() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<PortalTabId>('overview');
  const [phoneInput, setPhoneInput] = useState('');
  const [selectedPetId, setSelectedPetId] = useState<string>('');
  const [selectedThreadId, setSelectedThreadId] = useState<string>('');
  const [replyBody, setReplyBody] = useState('');
  const [chatUploading, setChatUploading] = useState(false);
  const chatPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const [newChatBranch, setNewChatBranch] = useState('');
  const [newChatType, setNewChatType] = useState('GENERAL');
  const [newChatSubject, setNewChatSubject] = useState('');
  const [newChatMessage, setNewChatMessage] = useState('');

  const dashQuery = useQuery({
    queryKey: ['portal', 'me', 'dashboard'],
    retry: false,
    queryFn: async () =>
      (
        await apiRequest<{
          profile: { full_name: string; email: string; phone: string | null };
          summary: {
            linked_clinics_count: number;
            pets_count: number;
            upcoming_bookings_count: number;
            recent_orders_count: number;
            unread_chat_count: number;
          };
        }>('/portal/me/dashboard')
      ).data,
  });

  const isAuthenticated = !dashQuery.isError && Boolean(dashQuery.data);
  usePortalRealtime(isAuthenticated);

  const petsQuery = useQuery({
    queryKey: ['portal', 'me', 'pets'],
    enabled: isAuthenticated && (tab === 'passport' || tab === 'overview'),
    queryFn: async () =>
      (
        await apiRequest<
          Array<{
            id: string;
            name: string;
            species_name: string;
            breed_name: string | null;
            organization_name: string;
            latest_weight_kg: string | null;
            vaccinations_count: number;
          }>
        >('/portal/me/pets')
      ).data,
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

  const groomingQuery = useQuery({
    queryKey: ['portal', 'me', 'grooming-live'],
    enabled: isAuthenticated && tab === 'live',
    queryFn: async () =>
      (
        await apiRequest<
          Array<{
            id: string;
            pet_name: string;
            service_name: string;
            branch_name: string;
            status: string;
            scheduled_starts_at: string;
            checklist_progress: {
              progress_percent: number;
              completed_items: number;
              total_items: number;
            };
          }>
        >('/portal/me/grooming-live')
      ).data,
  });

  const boardingQuery = useQuery({
    queryKey: ['portal', 'me', 'boarding-photos'],
    enabled: isAuthenticated && tab === 'live',
    queryFn: async () =>
      (
        await apiRequest<
          Array<{
            reservation_id: string;
            pet_name: string;
            branch_name: string;
            status: string;
            daily_logs: Array<{
              id: string;
              log_date: string;
              appetite_notes: string | null;
              activity_notes: string | null;
            }>;
            photos: Array<{ id: string; caption: string | null; original_filename: string }>;
          }>
        >('/portal/me/boarding-photos')
      ).data,
  });

  const threadsQuery = useQuery({
    queryKey: ['portal', 'chat', 'threads'],
    enabled: isAuthenticated && tab === 'chat',
    queryFn: async () =>
      (
        await apiRequest<
          Array<{
            id: string;
            subject: string;
            thread_type: string;
            status: string;
            branch_name: string | null;
            last_message_preview: string | null;
            last_message_at: string;
          }>
        >('/portal/chat/threads')
      ).data,
  });

  const activeThreadId = selectedThreadId || threadsQuery.data?.[0]?.id || '';

  const messagesQuery = useQuery({
    queryKey: ['portal', 'chat', 'messages', activeThreadId],
    enabled: isAuthenticated && tab === 'chat' && Boolean(activeThreadId),
    queryFn: async () =>
      (
        await apiRequest<{
          messages: Array<{
            id: string;
            sender_role: string;
            sender_name: string;
            body: string;
            attachment_url?: string | null;
            created_at: string;
          }>;
        }>(`/portal/chat/threads/${activeThreadId}/messages`)
      ).data,
  });

  const branchesQuery = useQuery({
    queryKey: ['public', 'discover', 'chat-targets'],
    enabled: isAuthenticated && tab === 'chat',
    queryFn: async () => (await apiRequest<PublicDirectoryBranch[]>('/public/discover')).data,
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

  const createThreadMutation = useMutation({
    mutationFn: () => {
      const [orgSlug, branchCode] = newChatBranch.split('::');
      return apiRequest<{ thread: { id: string } }>('/portal/chat/threads', {
        method: 'POST',
        body: {
          org_slug: orgSlug,
          branch_code: branchCode,
          thread_type: newChatType,
          subject: newChatSubject.trim(),
          initial_message: newChatMessage.trim(),
        },
      });
    },
    onSuccess: (res) => {
      toast.success('Percakapan dengan cabang dimulai.');
      setSelectedThreadId(res.data.thread.id);
      setNewChatSubject('');
      setNewChatMessage('');
      void qc.invalidateQueries({ queryKey: ['portal', 'chat'] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal memulai chat.')),
  });

  const sendMsgMutation = useMutation({
    mutationFn: (payload: { body: string; attachment_url?: string }) =>
      apiRequest(`/portal/chat/threads/${activeThreadId}/messages`, {
        method: 'POST',
        body: payload,
      }),
    onSuccess: () => {
      setReplyBody('');
      void qc.invalidateQueries({ queryKey: ['portal', 'chat'] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal mengirim pesan.')),
  });

  async function handlePortalPhotoSelect(file: File | undefined) {
    if (!file || !activeThreadId) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Ukuran foto maksimal 5 MB.');
      return;
    }
    try {
      setChatUploading(true);
      const dataUrl = await readFileAsDataUrl(file);
      const up = await apiRequest<{ attachment_url: string }>(
        `/portal/chat/threads/${activeThreadId}/photo`,
        {
          method: 'POST',
          body: {
            filename: file.name,
            mime_type: file.type || 'image/jpeg',
            data_url: dataUrl,
          },
        },
      );
      await sendMsgMutation.mutateAsync({
        body: replyBody.trim() || 'Mengirim lampiran foto',
        attachment_url: up.data.attachment_url,
      });
      toast.success('Foto berhasil dikirim.');
    } catch (e) {
      toast.error(describeApiError(e, 'Gagal mengunggah foto chat.'));
    } finally {
      setChatUploading(false);
      if (chatPhotoInputRef.current) {
        chatPhotoInputRef.current.value = '';
      }
    }
  }

  if (dashQuery.isLoading) return <Skeleton className="h-36 w-full" />;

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
        <div className="flex flex-wrap gap-2">
          <Link
            href="/auth/login"
            className="inline-flex h-10 items-center rounded-lg border border-line-strong bg-white px-4 text-sm font-medium text-ink hover:bg-paper-deep"
          >
            Masuk Akun
          </Link>
          <Link
            href="/auth/register?type=pet_parent"
            className="inline-flex h-10 items-center rounded-lg bg-forest-700 px-4 text-sm font-medium text-white hover:bg-forest-800"
          >
            Daftar Pemilik Hewan Gratis
          </Link>
        </div>
      </div>
    );
  }

  const dash = dashQuery.data!;
  const branchOptions = (branchesQuery.data ?? []).map((b) => ({
    value: `${b.org_slug}::${b.branch_code}`,
    label: `${b.org_name} — ${b.branch_name}`,
  }));

  return (
    <section className="space-y-5 rounded-2xl border border-forest-700/20 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.1em] text-forest-700">
            Portal Anabul Terautentikasi
          </p>
          <h2 className="mt-1 font-display text-2xl text-ink">Halo, {dash.profile.full_name}</h2>
          <p className="text-xs text-ink-soft">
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
              <div className="flex gap-2">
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
                        <div className="space-y-2">
                          {passportQuery.data.vaccinations.map((v) => (
                            <div
                              key={v.id}
                              className="rounded-lg border border-line bg-paper/40 p-3 text-xs"
                            >
                              <p className="font-semibold text-ink">{v.vaccine_name}</p>
                              <p className="text-ink-soft">
                                Tanggal: {formatDateTime(v.administered_at)} · Booster:{' '}
                                {v.next_due_date ?? '—'}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </Panel>
                    <Panel title="Alergi & Riwayat Berat Badan">
                      <div className="space-y-2 text-xs">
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

      {tab === 'live' && (
        <div className="grid gap-4 md:grid-cols-2">
          <Panel title="Progres Grooming Live">
            {(groomingQuery.data ?? []).length === 0 ? (
              <EmptyState
                icon={<Scissors className="h-5 w-5" aria-hidden="true" />}
                title="Belum ada sesi grooming aktif"
                description="Status pengerjaan salon grooming anabul akan tampil real-time di sini."
              />
            ) : (
              <div className="space-y-2.5">
                {(groomingQuery.data ?? []).map((g) => (
                  <div key={g.id} className="rounded-xl border border-line bg-paper/40 p-3.5">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold text-ink">
                        {g.pet_name} · {g.service_name}
                      </p>
                      <Badge tone="forest">{formatEnumLabel(g.status)}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-ink-soft">
                      {g.branch_name} · Progres {g.checklist_progress.progress_percent}%
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Panel>
          <Panel title="Laporan & Foto Harian Pet Hotel">
            {(boardingQuery.data ?? []).length === 0 ? (
              <EmptyState
                icon={<Camera className="h-5 w-5" aria-hidden="true" />}
                title="Belum ada log harian pet hotel"
                description="Laporan makan, mood, dan foto harian saat anabul menginap akan tampil di sini."
              />
            ) : (
              <div className="space-y-2.5">
                {(boardingQuery.data ?? []).map((b) => (
                  <div
                    key={b.reservation_id}
                    className="rounded-xl border border-line bg-paper/40 p-3.5 text-xs"
                  >
                    <p className="text-sm font-semibold text-ink">
                      {b.pet_name} · {b.branch_name}
                    </p>
                    <p className="mt-1 text-ink-soft">
                      {b.daily_logs.length} log harian · {b.photos.length} foto terlampir
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      )}

      {tab === 'chat' && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.25fr)]">
          <div className="space-y-3">
            <div className="space-y-2 rounded-xl border border-line bg-paper/35 p-4">
              <p className="text-xs font-semibold uppercase text-ink-mute">
                Mulai Chat / Tele-Triage Baru
              </p>
              <Select
                value={newChatBranch}
                placeholder="Pilih cabang tujuan…"
                options={branchOptions}
                onChange={(e) => setNewChatBranch(e.target.value)}
              />
              <Select
                value={newChatType}
                placeholder="Pilih jenis percakapan…"
                options={[
                  { value: 'GENERAL', label: 'Tanya Cabang / Grooming' },
                  { value: 'TELE_TRIAGE', label: 'Tele-Triage Dokter Hewan' },
                ]}
                onChange={(e) => setNewChatType(e.target.value)}
              />
              <Input
                value={newChatSubject}
                onChange={(e) => setNewChatSubject(e.target.value)}
                placeholder="Topik pesan (mis. Konsultasi muntah ringan)"
              />
              <Input
                value={newChatMessage}
                onChange={(e) => setNewChatMessage(e.target.value)}
                placeholder="Tuliskan pesan pertama Anda…"
              />
              <Button
                type="button"
                size="sm"
                loading={createThreadMutation.isPending}
                disabled={!newChatBranch || !newChatSubject.trim() || !newChatMessage.trim()}
                onClick={() => createThreadMutation.mutate()}
              >
                Mulai Percakapan
              </Button>
            </div>

            <div className="space-y-1.5">
              {(threadsQuery.data ?? []).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedThreadId(t.id)}
                  className={cn(
                    'w-full rounded-xl border p-3 text-left text-xs transition-colors',
                    t.id === activeThreadId
                      ? 'border-forest-700 bg-forest-50/70'
                      : 'border-line bg-white hover:bg-paper/45',
                  )}
                >
                  <p className="font-semibold text-ink">{t.subject}</p>
                  <p className="mt-0.5 text-ink-mute">
                    {t.branch_name ?? 'Cabang'} · {t.thread_type}
                  </p>
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-line bg-paper/30 p-4">
            {!activeThreadId ? (
              <EmptyState
                icon={<MessageSquare className="h-5 w-5" aria-hidden="true" />}
                title="Pilih atau mulai percakapan"
                description="Chat dengan resepsionis atau dokter hewan cabang tampil di panel ini."
              />
            ) : (
              <>
                <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                  {(messagesQuery.data?.messages ?? []).map((m) => {
                    const imgSrc = resolveApiMediaUrl(m.attachment_url);
                    return (
                      <div
                        key={m.id}
                        className={cn(
                          'rounded-xl px-3.5 py-2.5 text-xs',
                          m.sender_role === 'CUSTOMER'
                            ? 'ml-8 bg-forest-700 text-white'
                            : 'mr-8 border border-line bg-white text-ink',
                        )}
                      >
                        <p className="font-semibold opacity-80">{m.sender_name}</p>
                        {imgSrc && (
                          <a
                            href={imgSrc}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-1.5 block"
                          >
                            <img
                              src={imgSrc}
                              alt="Lampiran foto chat"
                              className="max-h-48 rounded-lg border border-black/10 object-cover"
                            />
                          </a>
                        )}
                        <p className="mt-1">{m.body}</p>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-3 flex items-center gap-2 border-t border-line pt-3">
                  <input
                    ref={chatPhotoInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => void handlePortalPhotoSelect(e.target.files?.[0])}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    loading={chatUploading}
                    iconLeft={<ImagePlus className="h-3.5 w-3.5" />}
                    onClick={() => chatPhotoInputRef.current?.click()}
                  >
                    Foto
                  </Button>
                  <Input
                    value={replyBody}
                    onChange={(e) => setReplyBody(e.target.value)}
                    placeholder="Ketik balasan Anda…"
                  />
                  <Button
                    type="button"
                    size="sm"
                    loading={sendMsgMutation.isPending}
                    disabled={!replyBody.trim()}
                    iconLeft={<Send className="h-3.5 w-3.5" />}
                    onClick={() => sendMsgMutation.mutate({ body: replyBody.trim() })}
                  >
                    Kirim
                  </Button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
