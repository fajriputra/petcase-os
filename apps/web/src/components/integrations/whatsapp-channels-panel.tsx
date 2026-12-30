'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Clock,
  MessageSquare,
  Pencil,
  Plug,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { Alert, EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Input } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { QrCodeImage } from '@/components/ui/qr-code-image';
import { TabBar } from '@/components/ui/tab-bar';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { toast } from '@/stores/toast.store';
import type {
  WhatsappChannelItem,
  WhatsappChannelsPanelProps,
  WhatsappQrPairing,
} from './integrations.types';
import { WhatsappAntiblockDrawer } from './whatsapp-antiblock-drawer';
import { WhatsappChannelCreateForm } from './whatsapp-channel-create-form';
import { WhatsappDeliveriesTab } from './whatsapp-deliveries-tab';
import { WhatsappTemplatesTab } from './whatsapp-templates-tab';
import { WhatsappTestDrawer } from './whatsapp-test-drawer';

const WA_HUB_TABS = [
  { id: 'channels', label: 'Kanal & Koneksi' },
  { id: 'templates', label: 'Templat Pesan' },
  { id: 'deliveries', label: 'Log Pengiriman WA' },
] as const;

type WaHubTabId = (typeof WA_HUB_TABS)[number]['id'];

export function WhatsappChannelsPanel({ orgId, orgSlug }: WhatsappChannelsPanelProps) {
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState<WaHubTabId>('channels');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<WhatsappChannelItem | null>(null);
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 350);
  const pagination = useServerPagination(10, debouncedSearch.trim());

  const [qrChannel, setQrChannel] = useState<WhatsappChannelItem | null>(null);
  const [qrSecondsLeft, setQrSecondsLeft] = useState(90);
  const [guardChannel, setGuardChannel] = useState<WhatsappChannelItem | null>(null);
  const [testChannel, setTestChannel] = useState<WhatsappChannelItem | null>(null);
  const [pendingToggle, setPendingToggle] = useState<WhatsappChannelItem | null>(null);
  const [pendingDelete, setPendingDelete] = useState<WhatsappChannelItem | null>(null);

  const waQuery = useQuery({
    queryKey: [
      'whatsapp-channels',
      orgId,
      debouncedSearch.trim(),
      pagination.page,
      pagination.pageSize,
    ],
    enabled: activeTab === 'channels',
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      const res = await apiRequest<WhatsappChannelItem[]>(
        `/integrations/whatsapp?${qs.toString()}`,
        { organizationId: orgId },
      );
      return { items: extractList<WhatsappChannelItem>(res.data), meta: res.meta };
    },
    retry: false,
  });

  const qrQuery = useQuery({
    queryKey: ['whatsapp-qr', orgId, qrChannel?.id ?? ''],
    enabled: Boolean(qrChannel),
    queryFn: async () =>
      (
        await apiRequest<WhatsappQrPairing>(`/integrations/whatsapp/${qrChannel!.id}/qr`, {
          organizationId: orgId,
        })
      ).data,
    retry: false,
  });

  useEffect(() => {
    if (!qrChannel || !qrQuery.data?.expires_at) return;
    const computeRemaining = () =>
      Math.max(0, Math.ceil((new Date(qrQuery.data!.expires_at).getTime() - Date.now()) / 1000));
    setQrSecondsLeft(computeRemaining());
    const timer = setInterval(() => {
      setQrSecondsLeft(computeRemaining());
    }, 1000);
    return () => clearInterval(timer);
  }, [qrChannel, qrQuery.data?.expires_at]);

  const confirmQrMut = useMutation({
    mutationFn: (channelId: string) =>
      apiRequest(`/integrations/whatsapp/${channelId}/qr/confirm`, {
        method: 'POST',
        organizationId: orgId,
      }),
    onSuccess: () => {
      toast.success('Nomor WhatsApp berhasil tertaut dan aktif.');
      setQrChannel(null);
      void qc.invalidateQueries({ queryKey: ['whatsapp-channels', orgId] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal mengonfirmasi koneksi QR.')),
  });

  const toggleMut = useMutation({
    mutationFn: (ch: WhatsappChannelItem) =>
      apiRequest(`/integrations/whatsapp/${ch.id}`, {
        method: 'PATCH',
        organizationId: orgId,
        body: { is_active: !ch.is_active },
      }),
    onSuccess: (_res, ch) => {
      setPendingToggle(null);
      toast.success(ch.is_active ? 'Kanal WhatsApp dinonaktifkan.' : 'Kanal WhatsApp diaktifkan.');
      void qc.invalidateQueries({ queryKey: ['whatsapp-channels', orgId] });
    },
    onError: (e) => {
      setPendingToggle(null);
      toast.error(describeApiError(e, 'Gagal memperbarui status kanal WhatsApp.'));
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/integrations/whatsapp/${id}`, {
        method: 'DELETE',
        organizationId: orgId,
      }),
    onSuccess: () => {
      setPendingDelete(null);
      toast.success('Kanal WhatsApp berhasil dihapus.');
      void qc.invalidateQueries({ queryKey: ['whatsapp-channels', orgId] });
    },
    onError: (e) => {
      setPendingDelete(null);
      toast.error(describeApiError(e, 'Gagal menghapus kanal WhatsApp.'));
    },
  });

  const items = waQuery.data?.items ?? [];
  const meta = pagination.resolveMeta(waQuery.data?.meta, items.length);

  return (
    <div className="space-y-5">
      <TabBar tabs={WA_HUB_TABS} activeTab={activeTab} onChange={setActiveTab} />

      {activeTab === 'templates' && <WhatsappTemplatesTab orgId={orgId} />}
      {activeTab === 'deliveries' && <WhatsappDeliveriesTab orgId={orgId} />}

      {activeTab === 'channels' && (
        <Panel
          title={`Nomor WhatsApp Bisnis (${meta.totalItems})`}
          description="Hubungkan nomor WhatsApp bisnis melalui Meta Cloud API atau Scan QR, lengkap dengan uji kirim dan proteksi anti-blokir."
          actions={
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              <div className="relative w-full sm:w-56">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
                  aria-hidden="true"
                />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nomor atau ID pengirim…"
                  className="h-9 pl-9"
                />
              </div>
              <Button
                type="button"
                size="sm"
                iconLeft={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={() => {
                  setEditing(null);
                  setDrawerOpen(true);
                }}
              >
                Kanal WhatsApp
              </Button>
            </div>
          }
        >
          {waQuery.isError ? (
            <ErrorState error={waQuery.error} onRetry={() => void waQuery.refetch()} />
          ) : waQuery.isLoading && items.length === 0 ? (
            <Skeleton className="h-36 w-full" />
          ) : items.length === 0 ? (
            <EmptyState
              compact
              icon={<Plug className="h-5 w-5" aria-hidden="true" />}
              title="Belum ada nomor WhatsApp terhubung"
              description="Tambahkan nomor WhatsApp bisnis agar pengingat pelanggan dan kampanye dapat dikirim otomatis."
              action={
                <Button
                  type="button"
                  size="sm"
                  iconLeft={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => {
                    setEditing(null);
                    setDrawerOpen(true);
                  }}
                >
                  Hubungkan Kanal Pertama
                </Button>
              }
            />
          ) : (
            <div className="space-y-3">
              <div className="space-y-2.5">
                {items.map((ch) => (
                  <div
                    key={ch.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-white p-3.5 transition-colors hover:border-line-strong"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-forest-50 text-forest-700">
                        <MessageSquare className="h-4 w-4" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold text-ink">{ch.phone_number_display}</p>
                          <Badge tone={ch.connection_status === 'CONNECTED' ? 'ok' : 'warn'}>
                            {ch.connection_status === 'CONNECTED'
                              ? 'Terhubung'
                              : ch.connection_status === 'ERROR'
                                ? 'Gangguan'
                                : 'Belum Terhubung'}
                          </Badge>
                          {!ch.is_active && <Badge tone="neutral">Nonaktif</Badge>}
                        </div>
                        <p className="mt-0.5 text-xs text-ink-soft">
                          {ch.adapter_type === 'WHATSAPP_CLOUD_OFFICIAL'
                            ? 'WhatsApp Cloud Resmi'
                            : 'Gateway Scan QR / Kustom'}{' '}
                          · <span className="font-mono">{ch.sender_identifier}</span>
                          {ch.branch_name ? ` · Cabang ${ch.branch_name}` : ' · Semua Cabang'}
                          {ch.credential_label ? ` · Kunci: ${ch.credential_label}` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        iconLeft={<Send className="h-3.5 w-3.5" aria-hidden="true" />}
                        onClick={() => setTestChannel(ch)}
                      >
                        Uji Kirim
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        iconLeft={<QrCode className="h-3.5 w-3.5" aria-hidden="true" />}
                        onClick={() => setQrChannel(ch)}
                      >
                        Scan QR
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        iconLeft={<ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />}
                        onClick={() => setGuardChannel(ch)}
                      >
                        Anti-Blokir
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        iconLeft={<Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
                        onClick={() => {
                          setEditing(ch);
                          setDrawerOpen(true);
                        }}
                      >
                        Ubah
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          if (ch.is_active) {
                            setPendingToggle(ch);
                          } else {
                            toggleMut.mutate(ch);
                          }
                        }}
                      >
                        {ch.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-danger-600 hover:bg-danger-50 hover:text-danger-600"
                        iconLeft={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                        onClick={() => setPendingDelete(ch)}
                      >
                        Hapus
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="overflow-hidden rounded-xl border border-line bg-white">
                <TablePagination
                  {...meta}
                  pageSizeOptions={[10, 25, 50]}
                  onPageChange={pagination.setPage}
                  onPageSizeChange={pagination.setPageSize}
                />
              </div>
            </div>
          )}
        </Panel>
      )}

      <Drawer
        open={drawerOpen}
        onClose={() => {
          if (!formSubmitting) {
            setDrawerOpen(false);
            setEditing(null);
          }
        }}
        size="md"
        title={editing ? 'Ubah Kanal WhatsApp Bisnis' : 'Hubungkan Kanal WhatsApp Bisnis'}
        description={
          editing
            ? 'Perbarui cakupan cabang, kunci integrasi, nomor tampilan, atau status koneksi.'
            : 'Daftarkan nomor WhatsApp bisnis untuk pengingat janji temu dan notifikasi pelanggan.'
        }
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              disabled={formSubmitting}
              onClick={() => {
                setDrawerOpen(false);
                setEditing(null);
              }}
            >
              Batal
            </Button>
            <Button type="submit" form="whatsapp-channel-create-form" loading={formSubmitting}>
              {editing ? 'Simpan Perubahan' : 'Simpan Kanal'}
            </Button>
          </>
        }
      >
        <WhatsappChannelCreateForm
          key={editing?.id ?? 'create'}
          orgId={orgId}
          orgSlug={orgSlug}
          initialData={editing}
          embedded
          formId="whatsapp-channel-create-form"
          hideFooter
          onSubmittingChange={setFormSubmitting}
          onSuccess={() => {
            setDrawerOpen(false);
            setEditing(null);
          }}
          onCancel={() => {
            setDrawerOpen(false);
            setEditing(null);
          }}
        />
      </Drawer>

      <Drawer
        open={Boolean(qrChannel)}
        onClose={() => {
          if (!confirmQrMut.isPending) setQrChannel(null);
        }}
        size="md"
        title={`Tautkan Perangkat via Scan QR${qrQuery.data ? ` (${qrQuery.data.mode})` : ''}`}
        description={qrChannel ? `Nomor: ${qrChannel.phone_number_display}` : undefined}
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              disabled={confirmQrMut.isPending}
              onClick={() => setQrChannel(null)}
            >
              Tutup
            </Button>
            <Button
              type="button"
              variant="secondary"
              loading={qrQuery.isFetching}
              iconLeft={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => void qrQuery.refetch()}
            >
              Muat Ulang QR
            </Button>
            {qrChannel && qrQuery.data && (
              <Button
                type="button"
                loading={confirmQrMut.isPending}
                disabled={qrSecondsLeft === 0}
                iconLeft={<CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={() => confirmQrMut.mutate(qrChannel.id)}
              >
                Konfirmasi Terpindai
              </Button>
            )}
          </>
        }
      >
        {qrQuery.isLoading ? (
          <div className="space-y-4">
            <Skeleton className="mx-auto h-52 w-52 rounded-xl" />
            <Skeleton className="h-20 w-full" />
          </div>
        ) : qrQuery.isError ? (
          <ErrorState error={qrQuery.error} onRetry={() => void qrQuery.refetch()} />
        ) : qrQuery.data ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-xl border border-line bg-paper/55 px-3.5 py-2.5 text-xs">
              <span className="font-mono text-ink-soft">Sesi: {qrQuery.data.session_name}</span>
              <Badge tone={qrSecondsLeft > 20 ? 'ok' : qrSecondsLeft > 0 ? 'warn' : 'danger'}>
                <Clock className="mr-1 h-3 w-3" aria-hidden="true" />
                {qrSecondsLeft > 0 ? `Berlaku ${qrSecondsLeft} dtk` : 'QR Kedaluwarsa'}
              </Badge>
            </div>

            {qrSecondsLeft === 0 && (
              <Alert tone="warn">
                Kode QR sudah kedaluwarsa. Klik <strong>Muat Ulang QR</strong> di bawah untuk
                membuat kode baru.
              </Alert>
            )}

            <div className="flex justify-center rounded-2xl border border-line bg-white p-4">
              {qrQuery.data.qr_image_data_url ? (
                <img
                  src={qrQuery.data.qr_image_data_url}
                  alt="QR Tautkan WhatsApp"
                  className="h-52 w-52 max-w-full rounded-xl border border-line bg-white p-2"
                />
              ) : (
                <QrCodeImage
                  value={qrQuery.data.qr_code_text ?? qrQuery.data.session_name}
                  size={208}
                  alt="QR Tautkan WhatsApp"
                />
              )}
            </div>

            <ol className="list-decimal space-y-1.5 rounded-xl border border-line bg-paper/40 py-3 pl-8 pr-4 text-xs leading-relaxed text-ink-soft">
              {qrQuery.data.instructions.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </div>
        ) : null}
      </Drawer>

      <WhatsappTestDrawer
        orgId={orgId}
        channel={testChannel}
        onClose={() => setTestChannel(null)}
      />

      <WhatsappAntiblockDrawer
        orgId={orgId}
        channel={guardChannel}
        onClose={() => setGuardChannel(null)}
      />

      <ConfirmDialog
        open={Boolean(pendingToggle)}
        tone="danger"
        title="Nonaktifkan kanal WhatsApp ini?"
        description={`Kanal "${pendingToggle?.phone_number_display ?? ''}" tidak akan mengirim notifikasi otomatis maupun pesan uji hingga diaktifkan kembali.`}
        confirmLabel="Ya, nonaktifkan"
        loading={toggleMut.isPending}
        onCancel={() => setPendingToggle(null)}
        onConfirm={() => pendingToggle && toggleMut.mutate(pendingToggle)}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        tone="danger"
        title="Hapus kanal WhatsApp ini?"
        description={`Kanal "${pendingDelete?.phone_number_display ?? ''}" (${pendingDelete?.sender_identifier ?? ''}) beserta pengaturan anti-blokirnya akan dihapus permanen.`}
        confirmLabel="Ya, hapus kanal"
        loading={deleteMut.isPending}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => pendingDelete && deleteMut.mutate(pendingDelete.id)}
      />
    </div>
  );
}
